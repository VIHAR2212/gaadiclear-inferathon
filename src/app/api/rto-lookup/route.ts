import { NextRequest, NextResponse } from "next/server";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import { lookupRtoRegistration } from "@/lib/rto/lookup";
import { generateVahanCarKundli } from "@/lib/rto/kundli";

export async function GET(req: NextRequest) {
  const limited = rateLimitOrNull(req, "rto-lookup", 60, 60_000);
  if (limited) return limited;
  const reg = req.nextUrl.searchParams.get("reg") || "";
  const kundliResult = generateVahanCarKundli(reg);

  if (!kundliResult.ok || !kundliResult.kundli) {
    return NextResponse.json(
      { ok: false, error: kundliResult.error || "Invalid Indian car number." },
      { status: 400 }
    );
  }

  const kundli = kundliResult.kundli;
  const legacyResult = lookupRtoRegistration(reg);

  // Preserve backward-compatible `record` object while enriching with full Kundli fields
  const derivedStatus = kundli.loanActive
    ? "LOAN_ACTIVE"
    : kundli.pendingChallanAmountInr > 0
    ? "FINES_PENDING"
    : "CLEAR";

  const record = legacyResult.record
    ? {
        ...legacyResult.record,
        modelName: legacyResult.record.modelName || kundli.carModel,
        ownerName: kundli.ownerName,
        ownershipSerial: kundli.ownershipSerial,
        hypothecationBank: kundli.hypothecationBank,
        loanActive: kundli.loanActive,
        pendingChallanCount: kundli.pendingChallanCount,
        pendingChallanAmountInr: kundli.pendingChallanAmountInr,
        insuranceValidTill: kundli.insuranceValidTill,
        pucValidTill: kundli.pucValidTill,
        blacklistStatus: kundli.blacklistStatus,
      }
    : {
        registrationNumber: kundli.registrationNumber,
        formattedRegistration: kundli.formattedRegistration,
        matchedInRegistry: kundli.isDemoPresetCar,
        status: derivedStatus,
        seriesType: kundli.seriesType,
        rtoCode: kundli.rtoCode,
        rtoOffice: kundli.rtoOffice,
        stateName: kundli.state,
        modelName: kundli.carModel,
        ownerMasked: kundli.ownerName,
        ownerName: kundli.ownerName,
        ownershipSerial: kundli.ownershipSerial,
        hypothecationBank: kundli.hypothecationBank,
        loanActive: kundli.loanActive,
        bankLoan: {
          active: kundli.loanActive,
          financier: kundli.hypothecationBank === "None" ? null : kundli.hypothecationBank,
          nocVerified: !kundli.loanActive,
        },
        unpaidChallanInr: kundli.pendingChallanAmountInr,
        pendingChallanCount: kundli.pendingChallanCount,
        pendingChallanAmountInr: kundli.pendingChallanAmountInr,
        insuranceStatus: kundli.insuranceValidTill,
        insuranceValidTill: kundli.insuranceValidTill,
        pucValidTill: kundli.pucValidTill,
        blacklistStatus: kundli.blacklistStatus,
      };

  return NextResponse.json(
    {
      ok: true,
      // Only the 5 demo cars have curated records; every other plate gets a deterministic
      // SIMULATED profile. Nothing here comes from the real Vahan / Parivahan database.
      simulated: true,
      dataSource: kundli.isDemoPresetCar ? "DEMO_FIXTURE" : "SIMULATED_FROM_PLATE",
      disclaimer:
        "Simulated Vahan data for demo purposes only. Not fetched from the Government of India Vahan database.",
      // Top-level Full Vahan Car Kundli fields
      registrationNumber: kundli.registrationNumber,
      formattedRegistration: kundli.formattedRegistration,
      rtoOffice: kundli.rtoOffice,
      state: kundli.state,
      carModel: kundli.carModel,
      ownerName: kundli.ownerName,
      ownershipSerial: kundli.ownershipSerial,
      hypothecationBank: kundli.hypothecationBank,
      loanActive: kundli.loanActive,
      pendingChallanCount: kundli.pendingChallanCount,
      pendingChallanAmountInr: kundli.pendingChallanAmountInr,
      insuranceValidTill: kundli.insuranceValidTill,
      pucValidTill: kundli.pucValidTill,
      blacklistStatus: kundli.blacklistStatus,
      kundli,
      // Backward-compatible `record` object
      record,
    },
    { status: 200 }
  );
}

