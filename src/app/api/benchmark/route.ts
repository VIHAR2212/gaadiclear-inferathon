import { NextResponse } from "next/server";
import benchmarkResults from "../../../../benchmarks/results.json";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(benchmarkResults, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
