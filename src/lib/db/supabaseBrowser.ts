"use client";

import { createClient, SupabaseClient } from "@supabase/supabase-js";

export interface AuthUser {
  id: string;
  email: string;
  isDemoJudge: boolean;
  accessToken?: string;
}

export const DEMO_JUDGE_USER: AuthUser = {
  id: "demo-judge-gaadiclear",
  email: "judge@gaadiclear.demo",
  isDemoJudge: true,
};

const DEMO_SESSION_STORAGE_KEY = "gaadiclear.demoAuthUser.v1";

let cachedBrowserClient: SupabaseClient | null = null;
let cachedBrowserKey = "";

function readPublicSupabaseConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  if (!url || !anonKey) return null;
  if (url.includes("your-project") || anonKey.includes("your_supabase_anon_key")) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
  } catch {
    return null;
  }
  return { url, anonKey };
}

export function isSupabaseBrowserConfigured(): boolean {
  return readPublicSupabaseConfig() !== null;
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const config = readPublicSupabaseConfig();
  if (!config) return null;

  const key = `${config.url}::${config.anonKey.length}`;
  if (cachedBrowserClient && cachedBrowserKey === key) {
    return cachedBrowserClient;
  }

  cachedBrowserClient = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedBrowserKey = key;
  return cachedBrowserClient;
}

export function loadDemoAuthUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DEMO_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (
      typeof parsed?.id === "string" &&
      parsed.id.trim().length > 0 &&
      typeof parsed?.email === "string" &&
      parsed.email.trim().length > 0
    ) {
      return {
        id: parsed.id.trim(),
        email: parsed.email.trim(),
        isDemoJudge: Boolean(parsed.isDemoJudge),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDemoAuthUser(user: AuthUser): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      DEMO_SESSION_STORAGE_KEY,
      JSON.stringify({
        id: user.id,
        email: user.email,
        isDemoJudge: user.isDemoJudge,
      })
    );
  } catch {
    // Ignore restricted sessionStorage environments
  }
}

export function clearDemoAuthUser(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Generates a deterministic local demo account ID for email-only sign-in when
 * NEXT_PUBLIC_SUPABASE_ANON_KEY is not configured in local/preview environments.
 */
export function buildLocalDemoUser(email: string): AuthUser {
  const normalized = email.trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, "0");
  return {
    id: `demo-user-${hex}`,
    email: normalized,
    isDemoJudge: false,
  };
}
