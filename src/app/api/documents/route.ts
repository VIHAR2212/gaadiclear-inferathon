import { NextRequest, NextResponse } from "next/server";
import { resolveRequestActor } from "@/lib/db/supabase";
import { resolveDealContext } from "@/lib/security/trusted-deal";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import {
  getStoredDocumentsMetaForScope,
  readStoredDocument,
} from "@/lib/documents/storage";
import {
  ALLOWED_SERVABLE_MIME_TYPES,
  isSafeArtifactId,
  mergeUploadedDocuments,
  normalizeServableMimeType,
  sanitizeDisplayFilename,
} from "@/lib/documents/types";

export const dynamic = "force-dynamic";

/**
 * GET /api/documents?caseId=<id>&artifactId=<id>&download=0|1
 *
 * Streams an original uploaded document (PDF, image, audio, or text) strictly to
 * authenticated participants of that deal (Buyer, Seller, or Broker) or to the
 * matching isolated demo sandbox for built-in demo cases.
 */
export async function GET(req: NextRequest) {
  const limited = rateLimitOrNull(req, "documents-read", 120, 60_000);
  if (limited) return limited;

  const caseId = req.nextUrl.searchParams.get("caseId")?.trim() ?? "";
  const artifactId = req.nextUrl.searchParams.get("artifactId")?.trim() ?? "";
  const queryUserId = req.nextUrl.searchParams.get("userId")?.trim() ?? "";
  const wantsDownload =
    req.nextUrl.searchParams.get("download") === "1" ||
    req.nextUrl.searchParams.get("download") === "true";

  if (!caseId) {
    return NextResponse.json(
      { ok: false, error: "A valid caseId is required." },
      { status: 400 }
    );
  }

  if (!isSafeArtifactId(artifactId)) {
    return NextResponse.json(
      { ok: false, error: "A valid artifactId is required." },
      { status: 400 }
    );
  }

  const actor = await resolveRequestActor(req, queryUserId);
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required to view deal documents." },
      { status: 401 }
    );
  }

  const resolved = await resolveDealContext(req, {
    caseId,
    actor,
  });
  if (!resolved.ok) {
    return NextResponse.json(
      { ok: false, error: resolved.error },
      { status: resolved.status }
    );
  }

  const { ctx } = resolved;

  // Confirm the requested artifact actually belongs to this deal (blocks cross-deal IDOR)
  const knownFiles = mergeUploadedDocuments(
    ctx.record?.uploadedFiles,
    ctx.demoState?.uploadedFiles,
    getStoredDocumentsMetaForScope(ctx.scope)
  );
  const metaHint = knownFiles.find((item) => item.artifactId === artifactId) ?? null;
  const inTrustedArtifacts = ctx.trusted.uploadedArtifacts.some((art) => art.id === artifactId);

  if (!metaHint && !inTrustedArtifacts) {
    return NextResponse.json(
      { ok: false, error: "Document not found in this deal room." },
      { status: 404 }
    );
  }

  const stored = await readStoredDocument({
    scope: ctx.scope,
    caseId: ctx.caseId,
    artifactId,
    metaHint,
  });

  if (!stored) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Original file preview is not available for this document. Try asking the uploader to re-upload the file.",
      },
      { status: 404 }
    );
  }

  const safeFilename = sanitizeDisplayFilename(stored.meta.filename);
  const safeMime = normalizeServableMimeType(stored.meta.mimeType, safeFilename);
  if (!ALLOWED_SERVABLE_MIME_TYPES.has(safeMime)) {
    return NextResponse.json(
      { ok: false, error: "Unsupported document format." },
      { status: 415 }
    );
  }

  const dispositionType = wantsDownload ? "attachment" : "inline";
  const bodyBytes = new Uint8Array(stored.buffer);

  return new NextResponse(bodyBytes, {
    status: 200,
    headers: {
      "Content-Type": safeMime,
      "Content-Length": String(bodyBytes.byteLength),
      "Content-Disposition": `${dispositionType}; filename="${safeFilename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store, max-age=0",
      "X-Robots-Tag": "noindex",
    },
  });
}
