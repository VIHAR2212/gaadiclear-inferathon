import { NextRequest, NextResponse } from "next/server";
import {
  extractUploadedArtifact,
  sanitizeFilename,
  validateUploadedFile,
} from "@/lib/sie/extractors";
import { analyzeDealCase } from "@/lib/sie/pipeline";
import {
  addUploadedArtifactForCase,
  saveVerifiedDealState,
} from "@/lib/audit/store";
import { getPresetOrDefault } from "@/lib/data/presets";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const fileEntry = formData.get("file");
    const caseIdRaw = formData.get("caseId");
    const caseId = typeof caseIdRaw === "string" ? caseIdRaw.trim() : "";

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Please attach a photo, PDF, or voice note file." },
        { status: 400 }
      );
    }

    if (fileEntry.size === 0) {
      return NextResponse.json(
        { ok: false, error: "Uploaded file is empty." },
        { status: 400 }
      );
    }

    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { ok: false, error: "File exceeds the 10 MB upload limit." },
        { status: 400 }
      );
    }

    // S-2: Strictly sanitize filename before any validation or logging
    const sanitizedFilename = sanitizeFilename(fileEntry.name || "upload");
    const mimeType = (fileEntry.type || "application/octet-stream").toLowerCase();

    const validation = validateUploadedFile(mimeType, sanitizedFilename);
    if (!validation.valid) {
      return NextResponse.json(
        { ok: false, error: validation.error },
        { status: 400 }
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const extracted = await extractUploadedArtifact({
      buffer,
      mimeType,
      rawFilename: fileEntry.name || "upload",
    });

    const selected = getPresetOrDefault(caseId);
    const allUploadedForCase = addUploadedArtifactForCase(selected.id, extracted.artifact);
    const result = await analyzeDealCase(selected, undefined, allUploadedForCase);
    const verified = saveVerifiedDealState(selected.id, result);

    return NextResponse.json({
      ok: true,
      sanitizedFilename: extracted.sanitizedFilename,
      artifact: extracted.artifact,
      result: verified,
    });
  } catch (error) {
    console.error("Upload endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Could not process the uploaded file." },
      { status: 500 }
    );
  }
}
