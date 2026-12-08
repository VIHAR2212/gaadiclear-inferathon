export type DocumentUploaderRole = "seller" | "buyer" | "broker";
export type DocumentStorageBackend = "supabase" | "local";
export type DocumentPreviewKind = "image" | "pdf" | "audio" | "text";

export interface UploadedDocumentMeta {
  artifactId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByRole: DocumentUploaderRole;
  uploadedAt: string;
  storageBackend: DocumentStorageBackend;
  /** Internal server-generated storage key (never exposed as a public URL). */
  storageKey?: string;
}

export const ALLOWED_SERVABLE_MIME_TYPES = new Set<string>([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/aac",
  "text/plain",
]);

const SAFE_ARTIFACT_ID_PATTERN = /^[A-Za-z0-9_-]{3,100}$/;
const SAFE_STORAGE_KEY_PATTERN = /^[A-Za-z0-9_-]{2,80}\/[A-Za-z0-9_-]{3,100}\.[a-z0-9]{2,6}$/;
const MAX_UPLOADED_FILES_PER_DEAL = 30;

export function isSafeArtifactId(raw: unknown): raw is string {
  return typeof raw === "string" && SAFE_ARTIFACT_ID_PATTERN.test(raw.trim());
}

export function normalizeServableMimeType(rawMime: string, filename = ""): string {
  const lower = (rawMime || "").toLowerCase().trim().split(";")[0]?.trim() || "";
  if (lower === "image/jpg") return "image/jpeg";
  if (lower === "audio/mp3") return "audio/mpeg";
  if (lower && ALLOWED_SERVABLE_MIME_TYPES.has(lower)) {
    return lower;
  }

  const lowerName = (filename || "").toLowerCase();
  if (lowerName.endsWith(".pdf")) return "application/pdf";
  if (lowerName.endsWith(".png")) return "image/png";
  if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")) return "image/jpeg";
  if (lowerName.endsWith(".webp")) return "image/webp";
  if (lowerName.endsWith(".gif")) return "image/gif";
  if (lowerName.endsWith(".bmp")) return "image/bmp";
  if (lowerName.endsWith(".mp3")) return "audio/mpeg";
  if (lowerName.endsWith(".wav")) return "audio/wav";
  if (lowerName.endsWith(".m4a")) return "audio/mp4";
  if (lowerName.endsWith(".ogg")) return "audio/ogg";
  if (lowerName.endsWith(".webm")) return "audio/webm";
  if (lowerName.endsWith(".aac")) return "audio/aac";
  if (lowerName.endsWith(".txt")) return "text/plain";
  return "application/octet-stream";
}

export function extensionForMimeType(mimeType: string): string {
  const normalized = normalizeServableMimeType(mimeType);
  switch (normalized) {
    case "application/pdf":
      return ".pdf";
    case "image/png":
      return ".png";
    case "image/jpeg":
      return ".jpg";
    case "image/webp":
      return ".webp";
    case "image/gif":
      return ".gif";
    case "image/bmp":
      return ".bmp";
    case "audio/mpeg":
      return ".mp3";
    case "audio/wav":
    case "audio/x-wav":
    case "audio/wave":
      return ".wav";
    case "audio/mp4":
    case "audio/m4a":
    case "audio/x-m4a":
      return ".m4a";
    case "audio/ogg":
      return ".ogg";
    case "audio/webm":
      return ".webm";
    case "audio/aac":
      return ".aac";
    case "text/plain":
      return ".txt";
    default:
      return ".bin";
  }
}

export function getDocumentPreviewKind(
  mimeType: string,
  filename = ""
): DocumentPreviewKind {
  const normalized = normalizeServableMimeType(mimeType, filename);
  if (normalized === "application/pdf") return "pdf";
  if (normalized.startsWith("image/")) return "image";
  if (normalized.startsWith("audio/")) return "audio";
  return "text";
}

export function getShortFileKindLabel(mimeType: string, filename = ""): string {
  const kind = getDocumentPreviewKind(mimeType, filename);
  if (kind === "pdf") return "PDF";
  if (kind === "image") return "Photo";
  if (kind === "audio") return "Audio";
  return "Text";
}

export function formatFileSizeBytes(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return "0 B";
  if (sizeBytes < 1024) return `${Math.round(sizeBytes)} B`;
  const kb = sizeBytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 1 : 2)} MB`;
}

export function sanitizeDisplayFilename(raw: unknown): string {
  if (typeof raw !== "string") return "document";
  const base = raw.split(/[\\/]/).pop() || "document";
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, "_")
    .slice(0, 80);
  return cleaned || "document";
}

export function parseUploadedDocumentMeta(raw: unknown): UploadedDocumentMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const artifactId = typeof obj.artifactId === "string" ? obj.artifactId.trim() : "";
  if (!isSafeArtifactId(artifactId)) return null;

  const filename = sanitizeDisplayFilename(obj.filename);
  const mimeType = normalizeServableMimeType(
    typeof obj.mimeType === "string" ? obj.mimeType : "",
    filename
  );
  if (!ALLOWED_SERVABLE_MIME_TYPES.has(mimeType)) return null;

  const sizeBytes = Number(obj.sizeBytes);
  if (!Number.isFinite(sizeBytes) || sizeBytes < 0 || sizeBytes > 15 * 1024 * 1024) {
    return null;
  }

  const rawRole = String(obj.uploadedByRole ?? "seller").toLowerCase();
  const uploadedByRole: DocumentUploaderRole =
    rawRole === "buyer" ? "buyer" : rawRole === "broker" ? "broker" : "seller";

  const uploadedAt =
    typeof obj.uploadedAt === "string" && obj.uploadedAt.trim()
      ? obj.uploadedAt.trim().slice(0, 40)
      : new Date().toISOString();

  const storageBackend: DocumentStorageBackend =
    obj.storageBackend === "supabase" ? "supabase" : "local";

  const rawKey = typeof obj.storageKey === "string" ? obj.storageKey.trim() : "";
  const storageKey = SAFE_STORAGE_KEY_PATTERN.test(rawKey) ? rawKey : undefined;

  return {
    artifactId,
    filename,
    mimeType,
    sizeBytes: Math.round(sizeBytes),
    uploadedByRole,
    uploadedAt,
    storageBackend,
    ...(storageKey ? { storageKey } : {}),
  };
}

export function parseUploadedDocumentsList(raw: unknown): UploadedDocumentMeta[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const byId = new Map<string, UploadedDocumentMeta>();
  for (const item of raw) {
    const parsed = parseUploadedDocumentMeta(item);
    if (parsed) {
      byId.set(parsed.artifactId, parsed);
    }
  }
  const list = Array.from(byId.values()).slice(-MAX_UPLOADED_FILES_PER_DEAL);
  return list.length > 0 ? list : undefined;
}

export function mergeUploadedDocuments(
  ...lists: Array<readonly UploadedDocumentMeta[] | undefined | null>
): UploadedDocumentMeta[] {
  const byId = new Map<string, UploadedDocumentMeta>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const parsed = parseUploadedDocumentMeta(item);
      if (parsed) {
        byId.set(parsed.artifactId, parsed);
      }
    }
  }
  return Array.from(byId.values()).slice(-MAX_UPLOADED_FILES_PER_DEAL);
}

export function stripInternalStorageKeys(
  files: readonly UploadedDocumentMeta[] | undefined | null
): UploadedDocumentMeta[] {
  if (!Array.isArray(files)) return [];
  return files.map(({ storageKey: _omit, ...pub }) => pub);
}
