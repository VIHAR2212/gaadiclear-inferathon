import { NextRequest, NextResponse } from "next/server";
import {
  isValidSandboxId,
  SANDBOX_COOKIE_NAME,
  SANDBOX_HEADER_NAME,
} from "@/lib/security/sandbox";

function randomSandboxId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Assigns every browser a private demo sandbox ID (httpOnly cookie) so judges exploring
 * built-in Cases 1-5 never see or overwrite each other's uploads, resets, or payouts.
 */
export function middleware(req: NextRequest) {
  const existing = req.cookies.get(SANDBOX_COOKIE_NAME)?.value;
  if (isValidSandboxId(existing)) {
    return NextResponse.next();
  }

  const sandboxId = randomSandboxId();
  const forwardedHeaders = new Headers(req.headers);
  forwardedHeaders.set(SANDBOX_HEADER_NAME, sandboxId);
  const res = NextResponse.next({ request: { headers: forwardedHeaders } });
  res.cookies.set(SANDBOX_COOKIE_NAME, sandboxId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|pdf|pptx)$).*)"],
};
