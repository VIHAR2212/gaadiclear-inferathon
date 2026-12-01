import { NextRequest, NextResponse } from "next/server";
import demoCases from "../../../../data/demo-cases.json";
import { DemoCasePreset } from "@/types/deal";
import { extractUploadedArtifact, sanitizeFilename } from "@/lib/sie/extractors";
import { analyzeDealCase } from "@/lib/sie/pipeline";
import { saveVerifiedDealState } from "@/lib/audit/store";

const PRESETS = demoCases as DemoCasePreset[];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS = /\.(png|jpe?g|webp|gif|bmp|pdf|mp3|wav|m4a|ogg|webm|aac|txt)$/i;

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

    const validMime =
      mimeType.startsWith("image/") ||
      mimeType.startsWith("audio/") ||
      mimeType === "application/pdf" ||
      mimeType === "text/plain" ||
      mimeType === "application/octet-stream";

    if (!validMime && !ALLOWED_EXTENSIONS.test(sanitizedFilename)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Unsupported file type. Upload a photo (JPG/PNG), PDF, or voice note (MP3/WAV/M4A).",
        },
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

    const selected = PRESETS.find((c) => c.id === caseId) || PRESETS[0];
    const result = await analyzeDealCase(selected, undefined, [extracted.artifact]);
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
