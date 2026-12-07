import { NextRequest, NextResponse } from "next/server";
import { verifyAuditReceipt } from "@/lib/audit/store";
import { rateLimitOrNull } from "@/lib/security/rate-limit";

/**
 * POST /api/receipts/verify  { receipt: AuditReceipt }
 * Recomputes the HMAC-SHA256 over the receipt's stored fields and reports whether it was
 * issued unmodified by this GaadiClear server (any edited amount, status, or id fails).
 */
export async function POST(req: NextRequest) {
  const limited = rateLimitOrNull(req, "receipts-verify", 60, 60_000);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON request body." }, { status: 400 });
  }

  const receipt = body?.receipt;
  const valid = verifyAuditReceipt(receipt);
  return NextResponse.json({
    ok: true,
    valid,
    message: valid
      ? "Receipt signature is valid: issued by GaadiClear and unmodified."
      : "Receipt signature is INVALID: it was modified or not issued by this server.",
  });
}
