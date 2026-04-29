// Lightweight device fingerprint — not for security, just to detect new devices.
import { supabase } from "@/integrations/supabase/client";

const KEY = "sds_device_fp";

async function sha256(s: string): Promise<string> {
  const buf = new TextEncoder().encode(s);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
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
    crypto.randomUUID(),
  ].join("|");
  fp = await sha256(seed);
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
