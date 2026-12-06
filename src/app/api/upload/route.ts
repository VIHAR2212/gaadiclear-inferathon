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
import { analyzeDealCase, buildAiTraceForDeal } from "@/lib/sie/pipeline";
import { isLiveSieEnabled } from "@/lib/sie/client";
import {
  addUploadedArtifactForCase,
  issueDealStateToken,
  saveVerifiedDealState,
} from "@/lib/audit/store";
import { getPresetOrDefault } from "@/lib/data/presets";
import {
  buildCustomCasePreset,
  buildVerifiedDocsSnapshot,
  canUserAccessDeal,
  CustomCaseRecord,
  isCustomCaseId,
  mergeArtifactsById,
  parseCustomCaseRecord,
  resolveActiveDealRole,
} from "@/lib/cases/custom-cases";
import {
  getServerDemoCaseState,
  isBuiltInDemoCaseId,
  mergePersistedCaseStates,
  mergePersistedStateIntoPreset,
  setServerDemoCaseState,
} from "@/lib/cases/case-persistence";
import {
  findCustomCaseById,
  isDemoActorId,
  isSupabaseConfigured,
  resolveRequestActor,
} from "@/lib/db/supabase";
import { generateVahanCarKundli } from "@/lib/rto/kundli";
import {
  extractReadablePdfText,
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
  });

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

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const fileEntry = formData.get("file");
    const caseIdRaw = formData.get("caseId");
    const demoSampleRaw = formData.get("demoSample");
    const customCaseRaw = formData.get("customCase");
    const docCategoryRaw = formData.get("docCategory");
    const expectedDocTypeRaw = formData.get("expectedDocType");
    const expectedRegRaw = formData.get("expectedRegNumber");
    const expectedChassisRaw = formData.get("expectedChassisLast5");
    const senderRaw = formData.get("sender");
    const userIdRaw = formData.get("userId");
    const actorRoleRaw = formData.get("actorRole");
    const actorEmailRaw = formData.get("actorEmail");
    const actorNameRaw = formData.get("actorName");

    const caseId = typeof caseIdRaw === "string" ? caseIdRaw.trim() : "";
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

    let selected = getPresetOrDefault(caseId);
    let canonicalCustomCase: CustomCaseRecord | null = null;
    if (isCustomCaseId(caseId)) {
      if (actor.rejectedUnsignedIdentity) {
        return NextResponse.json(
          { ok: false, error: "Valid authentication token required to upload to this deal." },
          { status: 401 }
        );
      }

      canonicalCustomCase = await findCustomCaseById(caseId);
      if (canonicalCustomCase) {
        if (
          canonicalCustomCase.userId &&
          !canUserAccessDeal(canonicalCustomCase, actor.userId || null)
        ) {
          return NextResponse.json(
            { ok: false, error: "You do not have permission to upload documents to this private deal." },
            { status: 403 }
          );
        }
        selected = buildCustomCasePreset(canonicalCustomCase);
      } else {
        let parsedJson: unknown = null;
        if (typeof customCaseRaw === "string" && customCaseRaw.trim()) {
          try {
            parsedJson = JSON.parse(customCaseRaw);
          } catch {
            parsedJson = null;
          }
        }
        const parsedCustom = parseCustomCaseRecord(parsedJson);
        if (!parsedCustom || parsedCustom.id !== caseId) {
          return NextResponse.json(
            { ok: false, error: "Invalid custom case details." },
            { status: 400 }
          );
        }
        selected = buildCustomCasePreset(parsedCustom);
      }
    } else if (isBuiltInDemoCaseId(selected.id)) {
      const savedDemo = getServerDemoCaseState(selected.id);
      if (savedDemo) {
        selected = mergePersistedStateIntoPreset(selected, savedDemo);
      }
    }

    const logRole: CaseLogRole = canonicalCustomCase
      ? resolveActiveDealRole(canonicalCustomCase, actor.userId || null)
      : sanitizeCaseLogRole(actorRoleRaw || (sender === "buyer" ? "buyer" : "broker"));
    const logEmail =
      (actor.verified && actor.userEmail
        ? actor.userEmail.toLowerCase()
        : typeof actorEmailRaw === "string" && actorEmailRaw.trim()
        ? actorEmailRaw.trim().toLowerCase()
        : "participant@gaadiclear.in");
    const logActorName =
      typeof actorNameRaw === "string" && actorNameRaw.trim()
        ? actorNameRaw.trim().slice(0, 80)
        : logRole === "seller"
        ? "Seller"
        : logRole === "buyer"
        ? "Buyer"
        : "Broker";

    // HIGH-1: Verified server-side Form 35 PDF fixture for the interactive "Try Sample NOC" button
    if (demoSample === "form35_noc_pdf") {
      if (
        isCustomCaseId(caseId) &&
        isSupabaseConfigured() &&
        canonicalCustomCase?.userId &&
        !isDemoActorId(canonicalCustomCase.userId)
      ) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Sample Form 35 NOC fixtures are restricted to demo cases. Upload the genuine bank-issued Form 35 NOC PDF for live deals.",
          },
          { status: 403 }
        );
      }

      const hyp = selected.expectedResult.extracted_records.hypothecation;
      if (!hyp.active_on_rc) {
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

      const allUploadedForCase = addUploadedArtifactForCase(selected.id, demoArtifact);
      const result = await analyzeDealCase(selected, undefined, allUploadedForCase);
      const verified = saveVerifiedDealState(selected.id, result);
      const dealStateToken = issueDealStateToken(selected.id, verified);
      if (isBuiltInDemoCaseId(selected.id)) {
        const existingDemo = getServerDemoCaseState(selected.id);
        const nextVerifiedDocs = buildVerifiedDocsSnapshot(
          verified,
          mergeArtifactsById(selected.artifacts, allUploadedForCase),
          existingDemo?.verifiedDocs
        );
        setServerDemoCaseState(
          mergePersistedCaseStates(existingDemo, {
            caseId: selected.id,
            verifiedDocs: { ...nextVerifiedDocs, nocVerified: true },
            uploadedArtifacts: allUploadedForCase,
            updatedAnalysis: verified,
          })
        );
      }

      return NextResponse.json({
        ok: true,
        sanitizedFilename: "bank_form35_noc_sample.pdf",
        effectiveCategory: "form35_noc",
        artifact: demoArtifact,
        result: verified,
        ai_trace: buildAiTraceForDeal(verified, isLiveSieEnabled()),
        dealStateToken,
      });
    }

    // 1-click verified sample Vehicle Insurance Policy PDF
    if (demoSample === "insurance_policy_pdf") {
      const reg = selected.expectedResult.vehicle_match.registration_number;
      const kundli = generateVahanCarKundli(reg).kundli;
      const demoArtifact = createVerifiedDemoInsuranceArtifact({
        registrationNumber: reg,
        chassisLast5: selected.expectedResult.vehicle_match.chassis_last_5,
        ownerName: kundli?.ownerName,
        validTill: kundli?.insuranceValidTill || "Valid till 10 Sep 2027",
      });

      const allUploadedForCase = addUploadedArtifactForCase(selected.id, demoArtifact);
      const result = await analyzeDealCase(selected, undefined, allUploadedForCase);
      const verified = saveVerifiedDealState(selected.id, result);
      const dealStateToken = issueDealStateToken(selected.id, verified);
      if (isBuiltInDemoCaseId(selected.id)) {
        const existingDemo = getServerDemoCaseState(selected.id);
        const nextVerifiedDocs = buildVerifiedDocsSnapshot(
          verified,
          mergeArtifactsById(selected.artifacts, allUploadedForCase),
          existingDemo?.verifiedDocs
        );
        setServerDemoCaseState(
          mergePersistedCaseStates(existingDemo, {
            caseId: selected.id,
            verifiedDocs: { ...nextVerifiedDocs, insuranceVerified: true },
            uploadedArtifacts: allUploadedForCase,
            updatedAnalysis: verified,
          })
        );
      }

      return NextResponse.json({
        ok: true,
        sanitizedFilename: "vehicle_insurance_policy_sample.pdf",
        effectiveCategory: "insurance",
        artifact: demoArtifact,
        result: verified,
        ai_trace: buildAiTraceForDeal(verified, isLiveSieEnabled()),
        dealStateToken,
      });
    }

    // 1-click verified sample PUC Certificate PDF
    if (demoSample === "puc_certificate_pdf") {
      const reg = selected.expectedResult.vehicle_match.registration_number;
      const kundli = generateVahanCarKundli(reg).kundli;
      const demoArtifact = createVerifiedDemoPucArtifact({
        registrationNumber: reg,
        validTill: kundli?.pucValidTill || "Valid till 04 May 2027",
      });

      const allUploadedForCase = addUploadedArtifactForCase(selected.id, demoArtifact);
      const result = await analyzeDealCase(selected, undefined, allUploadedForCase);
      const verified = saveVerifiedDealState(selected.id, result);
      const dealStateToken = issueDealStateToken(selected.id, verified);
      if (isBuiltInDemoCaseId(selected.id)) {
        const existingDemo = getServerDemoCaseState(selected.id);
        const nextVerifiedDocs = buildVerifiedDocsSnapshot(
          verified,
          mergeArtifactsById(selected.artifacts, allUploadedForCase),
          existingDemo?.verifiedDocs
        );
        setServerDemoCaseState(
          mergePersistedCaseStates(existingDemo, {
            caseId: selected.id,
            verifiedDocs: { ...nextVerifiedDocs, pucVerified: true },
            uploadedArtifacts: allUploadedForCase,
            updatedAnalysis: verified,
          })
        );
      }

      return NextResponse.json({
        ok: true,
        sanitizedFilename: "puc_certificate_sample.pdf",
        effectiveCategory: "puc",
        artifact: demoArtifact,
        result: verified,
        ai_trace: buildAiTraceForDeal(verified, isLiveSieEnabled()),
        dealStateToken,
      });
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
      extractLocalPdfText: extractReadablePdfText,
    });

    // 4. Prompt-Injection & Adversarial Content Firewall (Qwen/Qwen3Guard-Gen-4B + deterministic patterns)
    const textForFirewall =
      rawExtracted.rawText ||
      (detectedFormat === "pdf_doc" ? extractReadablePdfText(buffer) : "");
    const guardCheck = await screenDocumentWithQwenGuard(textForFirewall);
    if (!guardCheck.safe) {
      return rejectWithFraudLog({
        caseId: selected.id,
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

    // Canonical vehicle identity (server deal record takes precedence over caller hints to prevent spoofing)
    const dealReg = normalizeRegNumber(selected.expectedResult.vehicle_match.registration_number);
    const dealChassis5 = normalizeRegNumber(
      selected.expectedResult.vehicle_match.chassis_last_5
    ).slice(-5);
    const expectedRegNumber =
      dealReg ||
      normalizeRegNumber(typeof expectedRegRaw === "string" ? expectedRegRaw : "");
    const expectedChassisLast5 =
      dealChassis5 ||
      normalizeRegNumber(typeof expectedChassisRaw === "string" ? expectedChassisRaw : "").slice(
        -5
      );

    // Preserve legacy offline minimal-PDF stub behavior ONLY when:
    // - caller did NOT send explicit expectedDocType, AND
    // - live SIE is disabled (USE_MOCK_SIE="true"), AND
    // - minimal PDF stub contains zero readable text.
    // All UI uploads send explicit expectedDocType + expectedRegNumber so users can NEVER bypass the firewall.
    const isLegacyOfflineMinimalStub =
      !explicitExpectedDocType &&
      !isLiveSieEnabled() &&
      detectedFormat === "pdf_doc" &&
      textForFirewall.trim().length === 0;

    if (effectiveExpectedDocType !== "VOICE_NOTE" && !isLegacyOfflineMinimalStub) {
      // 5. Strict Document-Type Validation (Keyword rules + MoritzLaurer/deberta-v3-large-zeroshot-v2.0)
      const docTypeCheck = await validateDocumentTypeMatch({
        expectedDocType: effectiveExpectedDocType,
        extractedText: textForFirewall,
      });
      if (!docTypeCheck.valid) {
        return rejectWithFraudLog({
          caseId: selected.id,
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
      canonicalCustomCase?.sellerName ||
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

    const allUploadedForCase = addUploadedArtifactForCase(selected.id, extracted.artifact);
    const result = await analyzeDealCase(selected, undefined, allUploadedForCase);
    const verified = saveVerifiedDealState(selected.id, result);
    const dealStateToken = issueDealStateToken(selected.id, verified);
    const loanActive = Boolean(
      verified.extracted_records.hypothecation.active_on_rc &&
        !verified.extracted_records.hypothecation.form_35_noc_verified
    );

    const existingVerifiedDocs = canonicalCustomCase?.verifiedDocs ??
      (isBuiltInDemoCaseId(selected.id) ? getServerDemoCaseState(selected.id)?.verifiedDocs : undefined);
    const nextVerifiedDocs = buildVerifiedDocsSnapshot(
      verified,
      mergeArtifactsById(selected.artifacts, allUploadedForCase),
      existingVerifiedDocs
    );
    if (effectiveExpectedDocType === "RC") {
      nextVerifiedDocs.rcVerified = true;
    } else if (effectiveExpectedDocType === "FORM_35_NOC") {
      nextVerifiedDocs.nocVerified = true;
    } else if (effectiveExpectedDocType === "INSURANCE") {
      nextVerifiedDocs.insuranceVerified = true;
    } else if (effectiveExpectedDocType === "PUC") {
      nextVerifiedDocs.pucVerified = true;
    }

    if (isBuiltInDemoCaseId(selected.id)) {
      const existingDemo = getServerDemoCaseState(selected.id);
      setServerDemoCaseState(
        mergePersistedCaseStates(existingDemo, {
          caseId: selected.id,
          verifiedDocs: nextVerifiedDocs,
          uploadedArtifacts: allUploadedForCase,
          updatedAnalysis: verified,
        })
      );
    }

    return NextResponse.json({
      ok: true,
      sanitizedFilename: extracted.sanitizedFilename,
      effectiveCategory: extracted.effectiveCategory,
      expectedDocType: effectiveExpectedDocType,
      loanActive,
      verifiedDocs: nextVerifiedDocs,
      artifact: extracted.artifact,
      result: verified,
      ai_trace: buildAiTraceForDeal(verified, isLiveSieEnabled()),
      dealStateToken,
    });
  } catch (error) {
    console.error("Upload endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Could not process the uploaded file." },
      { status: 500 }
    );
  }
}
