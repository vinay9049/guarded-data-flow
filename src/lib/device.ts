// Lightweight device fingerprint — not for security, just to detect new devices.
import { supabase } from "@/integrations/supabase/client";
import { safeUUID } from "@/lib/uuid";

const KEY = "sds_device_fp";

// Simple non-crypto string hash fallback (FNV-1a 32-bit, hex). Used when
// crypto.subtle isn't available (e.g. HTTP over LAN — non-secure context).
function fnv1aHex(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // expand to 32 hex chars by hashing twice with salt
  const a = (h >>> 0).toString(16).padStart(8, "0");
  let h2 = 0x811c9dc5;
  const s2 = s + a;
  for (let i = 0; i < s2.length; i++) {
    h2 ^= s2.charCodeAt(i);
    h2 = Math.imul(h2, 0x01000193);
  }
  const b = (h2 >>> 0).toString(16).padStart(8, "0");
  return (a + b + a + b).slice(0, 32);
}

async function hash(s: string): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle && typeof crypto.subtle.digest === "function") {
      const buf = new TextEncoder().encode(s);
      const out = await crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(out))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .slice(0, 32);
    }
  } catch {
    // fall through
  }
  return fnv1aHex(s);
}

export async function getDeviceFingerprint(): Promise<string> {
  if (typeof window === "undefined") return "";
  let fp = localStorage.getItem(KEY);
  if (fp) return fp;
  const seed = [
    navigator.userAgent,
    navigator.language,
    screen.width + "x" + screen.height,
    new Date().getTimezoneOffset(),
    safeUUID(),
  ].join("|");
  fp = await hash(seed);
  localStorage.setItem(KEY, fp);
  return fp;
}

export async function rememberDevice(userId: string) {
  const fp = await getDeviceFingerprint();
  if (!fp) return;
  await supabase
    .from("known_devices")
    .upsert(
      { user_id: userId, fingerprint: fp, last_seen: new Date().toISOString() },
      { onConflict: "user_id,fingerprint" },
    );
}
