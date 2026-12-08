import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { jsPDF } from "jspdf";
import { getSupabaseAdminClient } from "@/lib/db/supabase";
import {
  ALLOWED_SERVABLE_MIME_TYPES,
  DocumentUploaderRole,
  extensionForMimeType,
  isSafeArtifactId,
  normalizeServableMimeType,
  sanitizeDisplayFilename,
  UploadedDocumentMeta,
} from "./types";

export const DEAL_DOCUMENTS_BUCKET = "deal-documents";
const MAX_LOCAL_CACHE_ITEMS = 80;
const MAX_LOCAL_CACHE_BYTES = 48 * 1024 * 1024; // 48 MB in-memory cap
const MAX_STORED_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per document

interface CachedBinaryDoc {
  meta: UploadedDocumentMeta;
  buffer: Buffer;
}

interface DocumentStorageRuntime {
  byScopeAndArtifact: Map<string, CachedBinaryDoc>;
  metaByScope: Map<string, UploadedDocumentMeta[]>;
  totalCachedBytes: number;
  bucketEnsuredKey: string | null;
}

const globalForDocStore = globalThis as typeof globalThis & {
  __gaadiClearDocumentStorageV1?: DocumentStorageRuntime;
};

const runtime: DocumentStorageRuntime =
  globalForDocStore.__gaadiClearDocumentStorageV1 ??
  (globalForDocStore.__gaadiClearDocumentStorageV1 = {
    byScopeAndArtifact: new Map<string, CachedBinaryDoc>(),
    metaByScope: new Map<string, UploadedDocumentMeta[]>(),
    totalCachedBytes: 0,
    bucketEnsuredKey: null,
  });

function getLocalDocsBaseDir(): string {
  return path.resolve(
    process.env.GAADICLEAR_DOCS_DIR || path.join(os.tmpdir(), "gaadiclear-docs")
  );
}

function hashScope(scope: string): string {
  return crypto.createHash("sha256").update(scope).digest("hex").slice(0, 24);
}

function cacheKey(scope: string, artifactId: string): string {
  return `${scope}::${artifactId}`;
}

function sanitizeCaseDir(caseId: string): string {
  const cleaned = caseId.trim().replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
  return cleaned || "deal";
}

function resolveConfinedLocalPaths(
  scope: string,
  artifactId: string
): { dir: string; binPath: string; metaPath: string } | null {
  if (!isSafeArtifactId(artifactId)) return null;
  const baseDir = getLocalDocsBaseDir();
  const scopeDir = path.resolve(baseDir, hashScope(scope));
  if (!scopeDir.startsWith(baseDir + path.sep)) return null;

  const binPath = path.resolve(scopeDir, `${artifactId}.bin`);
  const metaPath = path.resolve(scopeDir, `${artifactId}.meta.json`);
  if (
    !binPath.startsWith(scopeDir + path.sep) ||
    !metaPath.startsWith(scopeDir + path.sep)
  ) {
    return null;
  }
  return { dir: scopeDir, binPath, metaPath };
}

function putInMemoryCache(scope: string, meta: UploadedDocumentMeta, buffer: Buffer): void {
  const key = cacheKey(scope, meta.artifactId);
  const existing = runtime.byScopeAndArtifact.get(key);
  if (existing) {
    runtime.totalCachedBytes -= existing.buffer.byteLength;
    runtime.byScopeAndArtifact.delete(key);
  }
  runtime.byScopeAndArtifact.set(key, { meta, buffer });
  runtime.totalCachedBytes += buffer.byteLength;

  while (
    runtime.byScopeAndArtifact.size > MAX_LOCAL_CACHE_ITEMS ||
    runtime.totalCachedBytes > MAX_LOCAL_CACHE_BYTES
  ) {
    const oldestKey = runtime.byScopeAndArtifact.keys().next().value;
    if (!oldestKey || oldestKey === key) break;
    const removed = runtime.byScopeAndArtifact.get(oldestKey);
    runtime.byScopeAndArtifact.delete(oldestKey);
    if (removed) {
      runtime.totalCachedBytes -= removed.buffer.byteLength;
    }
  }

  const prevList = (runtime.metaByScope.get(scope) ?? []).filter(
    (item) => item.artifactId !== meta.artifactId
  );
  runtime.metaByScope.set(scope, [...prevList, meta].slice(-30));
}

async function ensurePrivateSupabaseBucket(): Promise<boolean> {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return false;
  const envKey = `${process.env.NEXT_PUBLIC_SUPABASE_URL || ""}::${DEAL_DOCUMENTS_BUCKET}`;
  if (runtime.bucketEnsuredKey === envKey) return true;

  try {
    const { data: existing } = await supabase.storage.getBucket(DEAL_DOCUMENTS_BUCKET);
    if (existing) {
      runtime.bucketEnsuredKey = envKey;
      return true;
    }
    const { error } = await supabase.storage.createBucket(DEAL_DOCUMENTS_BUCKET, {
      public: false,
      fileSizeLimit: MAX_STORED_FILE_BYTES,
    });
    if (!error || /already\s+exists/i.test(error.message || "")) {
      runtime.bucketEnsuredKey = envKey;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getStoredDocumentsMetaForScope(scope: string): UploadedDocumentMeta[] {
  return [...(runtime.metaByScope.get(scope) ?? [])];
}

/**
 * Persists an uploaded file binary for a verified artifact.
 * Uses private Supabase Storage for custom deals when configured, and always writes a
 * confined local temp + memory cache copy so previews and downloads stay resilient.
 */
export async function storeUploadedDocument(params: {
  scope: string;
  caseId: string;
  isCustomDeal: boolean;
  artifactId: string;
  filename: string;
  mimeType: string;
  buffer: Buffer;
  uploadedByRole: DocumentUploaderRole;
}): Promise<UploadedDocumentMeta | null> {
  if (!isSafeArtifactId(params.artifactId)) return null;
  if (!params.buffer || params.buffer.byteLength === 0 || params.buffer.byteLength > MAX_STORED_FILE_BYTES) {
    return null;
  }

  const safeFilename = sanitizeDisplayFilename(params.filename);
  const safeMime = normalizeServableMimeType(params.mimeType, safeFilename);
  if (!ALLOWED_SERVABLE_MIME_TYPES.has(safeMime)) return null;

  const uploadedAt = new Date().toISOString();
  const ext = extensionForMimeType(safeMime);
  const storageKey = `${sanitizeCaseDir(params.caseId)}/${params.artifactId}${ext}`;

  let storageBackend: "supabase" | "local" = "local";

  if (params.isCustomDeal) {
    const supabase = getSupabaseAdminClient();
    if (supabase && (await ensurePrivateSupabaseBucket())) {
      try {
        const { error } = await supabase.storage
          .from(DEAL_DOCUMENTS_BUCKET)
          .upload(storageKey, params.buffer, {
            contentType: safeMime,
            upsert: true,
          });
        if (!error) {
          storageBackend = "supabase";
        }
      } catch {
        // Fall through to local confined storage seamlessly
      }
    }
  }

  const meta: UploadedDocumentMeta = {
    artifactId: params.artifactId,
    filename: safeFilename,
    mimeType: safeMime,
    sizeBytes: params.buffer.byteLength,
    uploadedByRole: params.uploadedByRole,
    uploadedAt,
    storageBackend,
    ...(storageBackend === "supabase" ? { storageKey } : {}),
  };

  // Always cache locally in memory + confined tmpdir for fast preview & offline fallback
  putInMemoryCache(params.scope, meta, params.buffer);
  const localPaths = resolveConfinedLocalPaths(params.scope, params.artifactId);
  if (localPaths) {
    try {
      fs.mkdirSync(localPaths.dir, { recursive: true });
      fs.writeFileSync(localPaths.binPath, params.buffer);
      fs.writeFileSync(localPaths.metaPath, JSON.stringify(meta), "utf-8");
    } catch {
      // Non-fatal if filesystem is read-only; in-memory cache + Supabase remain active
    }
  }

  return meta;
}

/**
 * Loads the raw bytes and validated metadata for an uploaded document.
 * Checks memory cache -> confined local temp dir -> private Supabase Storage bucket.
 */
export async function readStoredDocument(params: {
  scope: string;
  caseId: string;
  artifactId: string;
  metaHint?: UploadedDocumentMeta | null;
}): Promise<{ buffer: Buffer; meta: UploadedDocumentMeta } | null> {
  if (!isSafeArtifactId(params.artifactId)) return null;

  const key = cacheKey(params.scope, params.artifactId);
  const mem = runtime.byScopeAndArtifact.get(key);
  if (mem) {
    return { buffer: mem.buffer, meta: params.metaHint ?? mem.meta };
  }

  const localPaths = resolveConfinedLocalPaths(params.scope, params.artifactId);
  if (localPaths) {
    try {
      if (fs.existsSync(localPaths.binPath)) {
        const buffer = fs.readFileSync(localPaths.binPath);
        let diskMeta: UploadedDocumentMeta | null = params.metaHint ?? null;
        if (!diskMeta && fs.existsSync(localPaths.metaPath)) {
          const parsed = JSON.parse(fs.readFileSync(localPaths.metaPath, "utf-8")) as UploadedDocumentMeta;
          if (parsed && parsed.artifactId === params.artifactId) {
            diskMeta = parsed;
          }
        }
        if (diskMeta && buffer.byteLength > 0) {
          putInMemoryCache(params.scope, diskMeta, buffer);
          return { buffer, meta: diskMeta };
        }
      }
    } catch {
      // Fall through to Supabase Storage
    }
  }

  const supabase = getSupabaseAdminClient();
  const hint = params.metaHint;
  if (supabase && hint) {
    const ext = extensionForMimeType(hint.mimeType);
    const keyToRead = hint.storageKey || `${sanitizeCaseDir(params.caseId)}/${params.artifactId}${ext}`;
    try {
      const { data, error } = await supabase.storage
        .from(DEAL_DOCUMENTS_BUCKET)
        .download(keyToRead);
      if (!error && data) {
        const arrayBuf = await data.arrayBuffer();
        const buffer = Buffer.from(arrayBuf);
        if (buffer.byteLength > 0) {
          putInMemoryCache(params.scope, hint, buffer);
          return { buffer, meta: hint };
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

export function clearStoredDocumentsForScope(scope: string): void {
  const prefix = `${scope}::`;
  for (const [k, v] of Array.from(runtime.byScopeAndArtifact.entries())) {
    if (k.startsWith(prefix)) {
      runtime.totalCachedBytes = Math.max(0, runtime.totalCachedBytes - v.buffer.byteLength);
      runtime.byScopeAndArtifact.delete(k);
    }
  }
  runtime.metaByScope.delete(scope);

  const baseDir = getLocalDocsBaseDir();
  const scopeDir = path.resolve(baseDir, hashScope(scope));
  if (scopeDir.startsWith(baseDir + path.sep)) {
    try {
      fs.rmSync(scopeDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }
}

/**
 * Generates a clean, valid PDF binary for 1-click demo sample uploads so buyers can
 * preview and download sample Form 35 NOC, Insurance, and PUC documents in full fidelity.
 */
export function generateSampleDocumentPdfBuffer(params: {
  title: string;
  subtitle: string;
  registrationNumber: string;
  fields: Array<{ label: string; value: string }>;
  footerNote: string;
}): Buffer {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(24, 24, 22);
  doc.rect(0, 0, pageWidth, 88, "F");
  doc.setFillColor(200, 75, 17);
  doc.rect(0, 0, pageWidth, 4, "F");

  doc.setTextColor(245, 244, 240);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(params.title, 44, 42);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(180, 178, 170);
  doc.text(params.subtitle, 44, 62);

  // Registration plate callout
  doc.setFillColor(246, 244, 239);
  doc.setDrawColor(220, 216, 206);
  doc.roundedRect(44, 112, pageWidth - 88, 48, 6, 6, "FD");
  doc.setTextColor(117, 114, 106);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("VEHICLE REGISTRATION NUMBER", 60, 130);
  doc.setTextColor(20, 20, 19);
  doc.setFont("courier", "bold");
  doc.setFontSize(15);
  doc.text(params.registrationNumber, 60, 149);

  // Structured details rows
  let y = 188;
  for (const field of params.fields) {
    doc.setDrawColor(228, 224, 215);
    doc.line(44, y - 14, pageWidth - 44, y - 14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(92, 90, 84);
    doc.text(field.label.toUpperCase(), 48, y);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(20, 20, 19);
    const wrapped = doc.splitTextToSize(field.value, pageWidth - 260);
    doc.text(wrapped, 215, y);
    y += Math.max(26, wrapped.length * 15 + 12);
  }

  // Verified stamp box
  y += 18;
  doc.setFillColor(235, 245, 238);
  doc.setDrawColor(21, 97, 60);
  doc.roundedRect(44, y, pageWidth - 88, 54, 6, 6, "FD");
  doc.setTextColor(21, 97, 60);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("VERIFIED SAMPLE DOCUMENT — GAADICLEAR DEMO", 60, y + 22);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(params.footerNote, 60, y + 40);

  const arrayBuffer = doc.output("arraybuffer");
  return Buffer.from(arrayBuffer);
}
