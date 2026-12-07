import { NextRequest, NextResponse } from "next/server";
import {
  createVerifiedDemoInsuranceArtifact,
  createVerifiedDemoNocArtifact,
  createVerifiedDemoPucArtifact,
  detectArtifactFormat,
  extractRawTextFromUpload,
  extractUploadedArtifact,
  MAX_OCR_BINARY_BYTES,
  parseUploadDocumentCategory,
  sanitizeFilename,
  validateUploadedBuffer,
  validateUploadedFile,
} from "@/lib/sie/extractors";
import { buildAiTraceForDeal } from "@/lib/sie/pipeline";
import { isLiveSieEnabled } from "@/lib/sie/client";
import { addUploadedArtifactForCase } from "@/lib/audit/store";
import { getPresetOrDefault } from "@/lib/data/presets";
import { isCustomCaseId } from "@/lib/cases/custom-cases";
import { isBuiltInDemoCaseId } from "@/lib/cases/case-persistence";
import { isDemoActorId, isSupabaseConfigured, resolveRequestActor } from "@/lib/db/supabase";
import { generateVahanCarKundli } from "@/lib/rto/kundli";
import {
  analyzeWithContext,
  DealContext,
  persistContextState,
  resolveDealContext,
} from "@/lib/security/trusted-deal";
import { addAttestedArtifact, EvidenceKind } from "@/lib/security/evidence";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import { extractPdfText } from "@/lib/security/pdf-text";
import type { IncomingArtifact } from "@/types/deal";
import {
  mapCategoryToExpectedDocType,
  mapExpectedDocTypeToCategory,
  normalizeRegNumber,
  parseExpectedDocType,
  scanPdfActiveContent,
  screenDocumentWithQwenGuard,
  validateDocumentTypeMatch,
  validateFutureExpiryDate,
  validateVehicleOwnershipInText,
} from "@/lib/security/document-firewall";
import {
  recordCaseAuditLogServer,
  sanitizeCaseLogRole,
} from "@/lib/logs/server-case-logs";
import type { CaseLogRole } from "@/lib/logs/case-logs";

export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB overall limit

async function rejectWithFraudLog(params: {
  caseId: string;
  role: CaseLogRole;
  actorEmail: string;
  actorName: string;
  filename: string;
  error: string;
  status?: number;
  guardrailBlocked?: boolean;
  chassisMismatch?: boolean;
  sandboxId?: string | null;
}) {
  const { entry } = await recordCaseAuditLogServer({
    caseId: params.caseId,
    role: params.role,
    actorEmail: params.actorEmail,
    actorName: params.actorName,
    action: "FRAUD / SPOOFING BLOCKED",
    details: `File: ${params.filename} · ${params.error}`,
    verdict: "FRAUD_ALERT",
    verdictReason: params.error,
    guardrailBlocked: params.guardrailBlocked,
    chassisMismatch: params.chassisMismatch,
  }, { sandboxId: params.sandboxId ?? null });

  return NextResponse.json(
    {
      ok: false,
      error: params.error,
      fraudBlocked: true,
      fraudLog: entry,
    },
    { status: params.status ?? 422 }
  );
}

/**
 * Attaches an attested artifact to the deal, re-runs the pipeline over trusted state,
 * persists the server-derived verification state, and returns the standard payload.
 */
async function finalizeAttestedUpload(params: {
  ctx: DealContext;
  artifact: IncomingArtifact;
  kind: EvidenceKind;
  sanitizedFilename: string;
  effectiveCategory: string;
  expectedDocType?: string;
}) {
  const { ctx, artifact, kind } = params;
  addUploadedArtifactForCase(ctx.scope, artifact);
  ctx.trusted = addAttestedArtifact(ctx.trusted, ctx.scope, kind, artifact);
  const { result, dealStateToken } = await analyzeWithContext(ctx);
  const updatedRecord = await persistContextState(ctx, { analysis: result });
  const loanActive = Boolean(
    result.extracted_records.hypothecation.active_on_rc &&
      !result.extracted_records.hypothecation.form_35_noc_verified
  );
  return NextResponse.json({
    ok: true,
    sanitizedFilename: params.sanitizedFilename,
    effectiveCategory: params.effectiveCategory,
    ...(params.expectedDocType ? { expectedDocType: params.expectedDocType } : {}),
    loanActive,
    verifiedDocs: ctx.trusted.verifiedDocs,
    artifact,
    result,
    ai_trace: buildAiTraceForDeal(result, isLiveSieEnabled()),
    dealStateToken,
    ...(updatedRecord ? { case: updatedRecord } : {}),
  });
}

function evidenceKindForDocType(docType: string | null | undefined): EvidenceKind {
  if (docType === "RC" || docType === "FORM_35_NOC" || docType === "INSURANCE" || docType === "PUC") {
    return docType;
  }
  return "ARTIFACT";
}

export async function POST(req: NextRequest) {
  const limited = rateLimitOrNull(req, "upload", 25, 60_000);
  if (limited) return limited;
  try {
    const formData = await req.formData();
    const fileEntry = formData.get("file");
    const caseIdRaw = formData.get("caseId");
    const demoSampleRaw = formData.get("demoSample");
    const customCaseRaw = formData.get("customCase");
    const persistedStateRaw = formData.get("persistedState");
    const docCategoryRaw = formData.get("docCategory");
    const expectedDocTypeRaw = formData.get("expectedDocType");
    const senderRaw = formData.get("sender");
    const userIdRaw = formData.get("userId");
    const actorRoleRaw = formData.get("actorRole");
    const actorEmailRaw = formData.get("actorEmail");
    const actorNameRaw = formData.get("actorName");

    const rawCaseId = typeof caseIdRaw === "string" ? caseIdRaw.trim() : "";
    const caseId =
      isCustomCaseId(rawCaseId) || isBuiltInDemoCaseId(rawCaseId)
        ? rawCaseId
        : getPresetOrDefault(rawCaseId).id;
    const demoSample = typeof demoSampleRaw === "string" ? demoSampleRaw.trim() : "";
    const explicitExpectedDocType = parseExpectedDocType(
      typeof expectedDocTypeRaw === "string" ? expectedDocTypeRaw : ""
    );
    const parsedDocCategory = parseUploadDocumentCategory(
      typeof docCategoryRaw === "string" ? docCategoryRaw : ""
    );
    const effectiveExpectedDocType =
      explicitExpectedDocType ?? mapCategoryToExpectedDocType(parsedDocCategory);
    const docCategory =
      parsedDocCategory !== "auto"
        ? parsedDocCategory
        : mapExpectedDocTypeToCategory(effectiveExpectedDocType);

    const sender =
      senderRaw === "seller" || senderRaw === "buyer" ? senderRaw : "seller";

    const actor = await resolveRequestActor(
      req,
      userIdRaw,
      typeof actorEmailRaw === "string" ? actorEmailRaw : undefined
    );
    if (actor.rejectedUnsignedIdentity) {
      return NextResponse.json(
        { ok: false, error: "Valid authentication token required to upload to this deal." },
        { status: 401 }
      );
    }

    let clientCustomCase: unknown = null;
    if (typeof customCaseRaw === "string" && customCaseRaw.trim()) {
      try {
        clientCustomCase = JSON.parse(customCaseRaw);
      } catch {
        clientCustomCase = null;
      }
    }
    let clientState: unknown = null;
    if (typeof persistedStateRaw === "string" && persistedStateRaw.trim()) {
      try {
        clientState = JSON.parse(persistedStateRaw);
      } catch {
        clientState = null;
      }
    }

    const resolved = await resolveDealContext(req, {
      caseId,
      actor,
      clientCustomCase,
      clientState,
    });
    if (!resolved.ok) {
      return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
    }
    const ctx = resolved.ctx;
    const selected = ctx.preset;
    const logSandboxId = ctx.isCustom ? null : ctx.sandboxId;

    if (ctx.dealStatus === "SOLD") {
      return NextResponse.json(
        { ok: false, error: "This vehicle deal is marked SOLD. Documents are permanently locked." },
        { status: 409 }
      );
    }

    // Log identity: custom deals use the server-resolved role; demo cases accept the
    // demo role switcher but never a verified-looking email that was not authenticated.
    const logRole: CaseLogRole = ctx.isCustom
      ? ctx.serverRole ?? "broker"
      : sanitizeCaseLogRole(actorRoleRaw || (sender === "buyer" ? "buyer" : "broker"));
    const logEmail =
      actor.verified && actor.userEmail
        ? actor.userEmail.toLowerCase()
        : "unverified-participant@gaadiclear.in";
    const logActorName = actor.verified
      ? logEmail.split("@")[0]
      : typeof actorNameRaw === "string" && actorNameRaw.trim()
      ? `${actorNameRaw.trim().slice(0, 60)} (unverified)`
      : logRole === "seller"
      ? "Seller"
      : logRole === "buyer"
      ? "Buyer"
      : "Broker";

    // 1-click server-generated sample documents are demo-only: they are allowed on built-in
    // demo cases, on deals owned by demo actors, and in fully offline mode.
    if (demoSample) {
      const sampleAllowed =
        !ctx.isCustom ||
        !isSupabaseConfigured() ||
        Boolean(ctx.record?.userId && isDemoActorId(ctx.record.userId));
      if (!sampleAllowed) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Sample documents are restricted to demo deals. Upload the genuine document for live deals.",
          },
          { status: 403 }
        );
      }
    }

    if (demoSample === "form35_noc_pdf") {
      const hyp = selected.expectedResult.extracted_records.hypothecation;
      if (!hyp.active_on_rc && !hyp.financier) {
        return NextResponse.json(
          { ok: false, error: "This deal does not have an active bank loan requiring a Form 35 NOC." },
          { status: 400 }
        );
      }
      const demoArtifact = createVerifiedDemoNocArtifact({
        registrationNumber: selected.expectedResult.vehicle_match.registration_number,
        chassisLast5: selected.expectedResult.vehicle_match.chassis_last_5,
        financier: hyp.financier || "ICICI BANK LTD",
      });
      return finalizeAttestedUpload({
        ctx,
        artifact: demoArtifact,
        kind: "FORM_35_NOC",
        sanitizedFilename: "bank_form35_noc_sample.pdf",
        effectiveCategory: "form35_noc",
      });
    }

    if (demoSample === "insurance_policy_pdf") {
      const reg = selected.expectedResult.vehicle_match.registration_number;
      const kundli = generateVahanCarKundli(reg).kundli;
      const demoArtifact = createVerifiedDemoInsuranceArtifact({
        registrationNumber: reg,
        chassisLast5: selected.expectedResult.vehicle_match.chassis_last_5,
        ownerName: kundli?.ownerName,
        validTill: kundli?.insuranceValidTill || "Valid till 10 Sep 2027",
      });
      return finalizeAttestedUpload({
        ctx,
        artifact: demoArtifact,
        kind: "INSURANCE",
        sanitizedFilename: "vehicle_insurance_policy_sample.pdf",
        effectiveCategory: "insurance",
      });
    }

    if (demoSample === "puc_certificate_pdf") {
      const reg = selected.expectedResult.vehicle_match.registration_number;
      const kundli = generateVahanCarKundli(reg).kundli;
      const demoArtifact = createVerifiedDemoPucArtifact({
        registrationNumber: reg,
        validTill: kundli?.pucValidTill || "Valid till 04 May 2027",
      });
      return finalizeAttestedUpload({
        ctx,
        artifact: demoArtifact,
        kind: "PUC",
        sanitizedFilename: "puc_certificate_sample.pdf",
        effectiveCategory: "puc",
      });
    }

    if (demoSample) {
      return NextResponse.json({ ok: false, error: "Unknown sample document." }, { status: 400 });
    }

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Please attach a photo, PDF, or voice note file." },
        { status: 400 }
      );
    }

    if (!effectiveExpectedDocType) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Select a specific document type (RC, FORM_35_NOC, INSURANCE, PUC, or VOICE_NOTE) before uploading.",
        },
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
      return rejectWithFraudLog({
        caseId: selected.id,
        sandboxId: logSandboxId,
        role: logRole,
        actorEmail: logEmail,
        actorName: logActorName,
        filename: sanitizedFilename,
        error: validation.error || "Unsupported file type.",
        status: 400,
      });
    }

    const detectedFormat = detectArtifactFormat(mimeType, sanitizedFilename);

    // Reject raw .txt files for official RTO PDF/image document slots
    if (
      effectiveExpectedDocType !== "VOICE_NOTE" &&
      detectedFormat === "whatsapp_text"
    ) {
      return rejectWithFraudLog({
        caseId: selected.id,
        sandboxId: logSandboxId,
        role: logRole,
        actorEmail: logEmail,
        actorName: logActorName,
        filename: sanitizedFilename,
        error:
          "Invalid File Format: Plain text files cannot verify official RC, Form 35 NOC, Insurance, or PUC documents. Upload a genuine PDF or photo.",
        status: 422,
      });
    }

    if (
      (detectedFormat === "photo_ocr" ||
        detectedFormat === "upi_screenshot" ||
        detectedFormat === "pdf_doc") &&
      fileEntry.size > MAX_OCR_BINARY_BYTES
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: "Photo and PDF uploads must be 4 MB or smaller for OCR processing.",
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 1. Magic-byte signature & HTML/SVG disguised active-content check
    const bufferValidation = validateUploadedBuffer(buffer, mimeType, sanitizedFilename);
    if (!bufferValidation.valid) {
      return rejectWithFraudLog({
        caseId: selected.id,
        sandboxId: logSandboxId,
        role: logRole,
        actorEmail: logEmail,
        actorName: logActorName,
        filename: sanitizedFilename,
        error: bufferValidation.error || "Invalid file signature.",
        status: 422,
        guardrailBlocked: true,
      });
    }

    // 2. Malicious PDF active-content byte scan BEFORE OCR
    if (detectedFormat === "pdf_doc") {
      const pdfScan = scanPdfActiveContent(buffer);
      if (!pdfScan.safe) {
        return rejectWithFraudLog({
          caseId: selected.id,
        sandboxId: logSandboxId,
          role: logRole,
          actorEmail: logEmail,
          actorName: logActorName,
          filename: sanitizedFilename,
          error: pdfScan.error || "Security Block: Malicious active script detected inside PDF.",
          status: 422,
          guardrailBlocked: true,
        });
      }
    }

    // 3. Extract text via SIE OCR / STT (+ local PDF text extractor for uncompressed/offline PDFs)
    const rawExtracted = await extractRawTextFromUpload({
      buffer,
      mimeType,
      sanitizedFilename,
      format: detectedFormat,
      extractLocalPdfText: extractPdfText,
    });

    // 4. Prompt-Injection & Adversarial Content Firewall (Qwen/Qwen3Guard-Gen-4B + deterministic patterns)
    const textForFirewall =
      rawExtracted.rawText ||
      (detectedFormat === "pdf_doc" ? await extractPdfText(buffer) : "");
    const guardCheck = await screenDocumentWithQwenGuard(textForFirewall);
    if (!guardCheck.safe) {
      return rejectWithFraudLog({
        caseId: selected.id,
        sandboxId: logSandboxId,
        role: logRole,
        actorEmail: logEmail,
        actorName: logActorName,
        filename: sanitizedFilename,
        error:
          guardCheck.error ||
          "Security Block: Adversarial / prompt-injection content detected in document.",
        status: 422,
        guardrailBlocked: true,
      });
    }

    // Canonical vehicle identity always comes from the server deal record (never caller hints)
    const dealReg = normalizeRegNumber(selected.expectedResult.vehicle_match.registration_number);
    const dealChassis5 = normalizeRegNumber(
      selected.expectedResult.vehicle_match.chassis_last_5
    ).slice(-5);
    const expectedRegNumber = dealReg;
    const expectedChassisLast5 = dealChassis5;

    // Preserve legacy offline minimal-PDF stub behavior ONLY when:
    // - caller did NOT send explicit expectedDocType, AND
    // - live SIE is disabled (USE_MOCK_SIE="true"), AND
    // - minimal PDF stub contains zero readable text.
    // All UI uploads send explicit expectedDocType + expectedRegNumber so users can NEVER bypass the firewall.
    // Voice-note slots skip document checks, so they must actually be audio.
    if (effectiveExpectedDocType === "VOICE_NOTE" && detectedFormat !== "voice_note") {
      return rejectWithFraudLog({
        caseId: selected.id,
        sandboxId: logSandboxId,
        role: logRole,
        actorEmail: logEmail,
        actorName: logActorName,
        filename: sanitizedFilename,
        error: "Wrong Document Type: The voice-note slot only accepts audio recordings.",
        status: 422,
      });
    }

    if (effectiveExpectedDocType !== "VOICE_NOTE") {
      // 5. Strict Document-Type Validation (Keyword rules + MoritzLaurer/deberta-v3-large-zeroshot-v2.0)
      const docTypeCheck = await validateDocumentTypeMatch({
        expectedDocType: effectiveExpectedDocType,
        extractedText: textForFirewall,
      });
      if (!docTypeCheck.valid) {
        return rejectWithFraudLog({
          caseId: selected.id,
        sandboxId: logSandboxId,
          role: logRole,
          actorEmail: logEmail,
          actorName: logActorName,
          filename: sanitizedFilename,
          error:
            docTypeCheck.error ||
            "Wrong Document Type: Uploaded file does not match the required document slot.",
          status: 422,
        });
      }

      // 6. Strict Vehicle Registration & Chassis Anti-Spoofing Check
      const vehicleCheck = validateVehicleOwnershipInText({
        extractedText: textForFirewall,
        expectedRegNumber,
        expectedChassisLast5,
      });
      if (!vehicleCheck.valid) {
        return rejectWithFraudLog({
          caseId: selected.id,
        sandboxId: logSandboxId,
          role: logRole,
          actorEmail: logEmail,
          actorName: logActorName,
          filename: sanitizedFilename,
          error:
            vehicleCheck.error ||
            `Unverified Vehicle: Document does not match [${expectedRegNumber}].`,
          status: 422,
          chassisMismatch: true,
        });
      }

      // 7. Future Expiry Date Check for INSURANCE and PUC
      const expiryCheck = validateFutureExpiryDate({
        extractedText: textForFirewall,
        expectedDocType: effectiveExpectedDocType,
      });
      if (!expiryCheck.valid) {
        return rejectWithFraudLog({
          caseId: selected.id,
        sandboxId: logSandboxId,
          role: logRole,
          actorEmail: logEmail,
          actorName: logActorName,
          filename: sanitizedFilename,
          error:
            expiryCheck.error ||
            "Expired Document: Uploaded Insurance or PUC certificate is expired.",
          status: 422,
        });
      }
    }

    const dealFinancier = selected.expectedResult.extracted_records.hypothecation.financier;
    const dealOwner =
      ctx.record?.sellerName ||
      generateVahanCarKundli(dealReg).kundli?.ownerName ||
      undefined;

    const extracted = await extractUploadedArtifact({
      buffer,
      mimeType,
      rawFilename: fileEntry.name || "upload",
      sender,
      docCategory,
      dealContext: {
        registrationNumber: dealReg,
        chassisLast5: dealChassis5,
        financier: dealFinancier,
        ownerName: dealOwner,
      },
      preExtractedText: rawExtracted.rawText,
      preExtractedModelUsed: rawExtracted.modelUsed,
      preExtractedLiveSie: rawExtracted.liveSieUsed,
    });

    return finalizeAttestedUpload({
      ctx,
      artifact: extracted.artifact,
      kind: evidenceKindForDocType(effectiveExpectedDocType),
      sanitizedFilename: extracted.sanitizedFilename,
      effectiveCategory: extracted.effectiveCategory,
      expectedDocType: effectiveExpectedDocType,
    });
  } catch (error) {
    console.error("Upload endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Could not process the uploaded file." },
      { status: 500 }
    );
  }
}
