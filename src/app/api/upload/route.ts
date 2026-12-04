import { NextRequest, NextResponse } from "next/server";
import {
  createVerifiedDemoInsuranceArtifact,
  createVerifiedDemoNocArtifact,
  createVerifiedDemoPucArtifact,
  detectArtifactFormat,
  extractUploadedArtifact,
  MAX_OCR_BINARY_BYTES,
  parseUploadDocumentCategory,
  sanitizeFilename,
  validateUploadedBuffer,
  validateUploadedFile,
} from "@/lib/sie/extractors";
import { analyzeDealCase } from "@/lib/sie/pipeline";
import {
  addUploadedArtifactForCase,
  issueDealStateToken,
  saveVerifiedDealState,
} from "@/lib/audit/store";
import { getPresetOrDefault } from "@/lib/data/presets";
import {
  buildCustomCasePreset,
  canUserAccessDeal,
  CustomCaseRecord,
  isCustomCaseId,
  parseCustomCaseRecord,
} from "@/lib/cases/custom-cases";
import {
  findCustomCaseById,
  isDemoActorId,
  isSupabaseConfigured,
  resolveRequestActor,
} from "@/lib/db/supabase";
import { generateVahanCarKundli } from "@/lib/rto/kundli";

export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB overall (audio), 4 MB for image/PDF OCR

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const fileEntry = formData.get("file");
    const caseIdRaw = formData.get("caseId");
    const demoSampleRaw = formData.get("demoSample");
    const customCaseRaw = formData.get("customCase");
    const docCategoryRaw = formData.get("docCategory");
    const senderRaw = formData.get("sender");
    const userIdRaw = formData.get("userId");
    const caseId = typeof caseIdRaw === "string" ? caseIdRaw.trim() : "";
    const demoSample = typeof demoSampleRaw === "string" ? demoSampleRaw.trim() : "";
    const docCategory = parseUploadDocumentCategory(
      typeof docCategoryRaw === "string" ? docCategoryRaw : ""
    );
    const sender =
      senderRaw === "seller" || senderRaw === "buyer" ? senderRaw : "seller";

    let selected = getPresetOrDefault(caseId);
    let canonicalCustomCase: CustomCaseRecord | null = null;
    if (isCustomCaseId(caseId)) {
      const actor = await resolveRequestActor(req, userIdRaw);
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
    }

    // HIGH-1: Verified server-side Form 35 PDF fixture for the interactive "Try Sample NOC" button
    if (demoSample === "form35_noc_pdf") {
      // Never permit synthetic sample Form 35 NOC to unlock a live non-demo user custom deal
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

      return NextResponse.json({
        ok: true,
        sanitizedFilename: "bank_form35_noc_sample.pdf",
        artifact: demoArtifact,
        result: verified,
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

      return NextResponse.json({
        ok: true,
        sanitizedFilename: "vehicle_insurance_policy_sample.pdf",
        artifact: demoArtifact,
        result: verified,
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

      return NextResponse.json({
        ok: true,
        sanitizedFilename: "puc_certificate_sample.pdf",
        artifact: demoArtifact,
        result: verified,
        dealStateToken,
      });
    }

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

    // HIGH-4: Cap base64 OCR payloads (images & PDFs) at 4 MB to avoid 413 Payload Too Large
    const detectedFormat = detectArtifactFormat(mimeType, sanitizedFilename);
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

    const bufferValidation = validateUploadedBuffer(buffer, mimeType, sanitizedFilename);
    if (!bufferValidation.valid) {
      return NextResponse.json(
        { ok: false, error: bufferValidation.error },
        { status: 400 }
      );
    }

    const dealReg = selected.expectedResult.vehicle_match.registration_number;
    const dealChassis5 = selected.expectedResult.vehicle_match.chassis_last_5;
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
    });

    const allUploadedForCase = addUploadedArtifactForCase(selected.id, extracted.artifact);
    const result = await analyzeDealCase(selected, undefined, allUploadedForCase);
    const verified = saveVerifiedDealState(selected.id, result);
    const dealStateToken = issueDealStateToken(selected.id, verified);
    const loanActive = Boolean(
      verified.extracted_records.hypothecation.active_on_rc &&
        !verified.extracted_records.hypothecation.form_35_noc_verified
    );

    return NextResponse.json({
      ok: true,
      sanitizedFilename: extracted.sanitizedFilename,
      effectiveCategory: extracted.effectiveCategory,
      loanActive,
      artifact: extracted.artifact,
      result: verified,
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
