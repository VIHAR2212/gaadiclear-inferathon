import { NextRequest, NextResponse } from "next/server";
import { lookupRtoRegistration } from "@/lib/rto/lookup";

export async function GET(req: NextRequest) {
  const reg = req.nextUrl.searchParams.get("reg") || "";
  const result = lookupRtoRegistration(reg);

  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }

  return NextResponse.json(result, { status: 200 });
}
