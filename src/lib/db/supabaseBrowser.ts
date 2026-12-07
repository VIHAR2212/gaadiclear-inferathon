"use client";

import { createClient, SupabaseClient } from "@supabase/supabase-js";

export interface AuthUser {
  id: string;
  email: string;
  isDemoJudge: boolean;
  accessToken?: string;
}

function randomHexId(bytes = 12): string {
  const buf = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Each Demo Judge session gets its own unguessable ID, so judges never share (or can
 * impersonate) each other's private demo deals.
 */
export function createDemoJudgeUser(): AuthUser {
  return {
    id: `demo-judge-${randomHexId()}`,
    email: "judge@gaadiclear.demo",
    isDemoJudge: true,
  };
}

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

const LOCAL_DEMO_IDS_STORAGE_KEY = "gaadiclear.localDemoIds.v2";

/**
 * Local demo account for email-only sign-in when Supabase Auth is not configured.
 * The ID is random (not derived from the email) and remembered per email in this browser,
 * so knowing someone's email is not enough to act as them.
 */
export function buildLocalDemoUser(email: string): AuthUser {
  const normalized = email.trim().toLowerCase();
  let id = "";
  try {
    if (typeof window !== "undefined") {
      const raw = window.localStorage.getItem(LOCAL_DEMO_IDS_STORAGE_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
      id = typeof map[normalized] === "string" ? map[normalized] : "";
      if (!/^demo-user-[a-f0-9]{16,64}$/.test(id)) {
        id = `demo-user-${randomHexId()}`;
        map[normalized] = id;
        window.localStorage.setItem(LOCAL_DEMO_IDS_STORAGE_KEY, JSON.stringify(map));
      }
    }
  } catch {
    id = "";
  }
  return {
    id: id || `demo-user-${randomHexId()}`,
    email: normalized,
    isDemoJudge: false,
  };
}
