// AI Assistant edge function
// Pulls user's recent audit logs, then asks Lovable AI to explain decisions.
// Streams the assistant response as SSE.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type Msg = { role: "user" | "assistant"; content: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_PUBLISHABLE_KEY =
      Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
    if (!LOVABLE_API_KEY || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
      return new Response(JSON.stringify({ error: "Server not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const { messages } = (await req.json()) as { messages: Msg[] };

    // Use the user's JWT so RLS limits us to their own audit rows
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.45.0");
    const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData } = await sb.auth.getUser();
    const user = userData?.user;

    // Pull latest context: last 15 access attempts + ai_settings
    let contextBlock = "No system data available for this user yet.";
    if (user) {
      const [{ data: logs }, { data: settings }] = await Promise.all([
        sb
          .from("audit_logs")
          .select(
            "created_at,event_type,status,risk_score,decision,reasons,frequency_score,time_score,device_score,details",
          )
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(15),
        sb.from("ai_settings").select("*").maybeSingle(),
      ]);

      const settingsLine = settings
        ? `Thresholds: allowed<${settings.full_access_max}, restricted ${settings.full_access_max}-${settings.limited_access_max}, denied>${settings.limited_access_max}. Multipliers: low=${settings.sensitivity_low_mult}, medium=${settings.sensitivity_medium_mult}, high=${settings.sensitivity_high_mult}. Toggles: time=${settings.time_based_enabled}, frequency=${settings.frequency_enabled}, device=${settings.device_enabled}.`
        : "Thresholds: allowed<30, restricted 30-60, denied>60.";

      const lines = (logs ?? []).map((l) => {
        const breakdown =
          l.risk_score !== null
            ? ` risk=${l.risk_score} (freq=${l.frequency_score ?? 0}+time=${l.time_score ?? 0}+device=${l.device_score ?? 0})`
            : "";
        const reasons = l.reasons?.length ? ` reasons=[${l.reasons.join("; ")}]` : "";
        return `- ${l.created_at} ${l.event_type} ${l.status}${breakdown}${l.decision ? ` decision=${l.decision}` : ""}${reasons}${l.details ? ` "${l.details}"` : ""}`;
      });

      contextBlock = `User: ${user.email}\n${settingsLine}\nRecent activity (newest first):\n${
        lines.join("\n") || "(no events yet)"
      }`;
    }

    const systemPrompt = `You are the SecureContract AI Risk Assistant. Help the user understand access decisions made by the rule-based risk engine in this app. Use ONLY the provided system context to ground your answers — never invent events, scores, or reasons.

How the engine works:
- Each access attempt gets a risk score 0-100 = (frequency + time + device) × sensitivity multiplier.
- Frequency score: 0 normally, 15 if >2 attempts in 1 min, 40 if >5 attempts.
- Time score: 20 if attempt is between 0-6 UTC, else 0.
- Device score: 25 if device fingerprint is new/unknown, else 0.
- Sensitivity multiplier: low=1.0, medium=1.5, high=2.0 (admin-configurable).
- Decisions: allowed (full), restricted (limited preview, no download), denied.

Style rules:
- Be concise and technical. Use bullet points for breakdowns.
- When answering "why was X denied/limited", quote the actual risk score and reasons from the most recent matching event in context.
- For "how do I reduce my risk", give 2-4 actionable bullets tied to the user's actual scores.
- If the user asks something unrelated to access/risk/audit, briefly steer back.

System context (live data for this user):
${contextBlock}`;

    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [{ role: "system", content: systemPrompt }, ...messages],
        stream: true,
      }),
    });

    if (!aiResp.ok) {
      if (aiResp.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please wait a moment." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResp.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Add funds in Lovable settings." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const t = await aiResp.text();
      console.error("AI gateway error", aiResp.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(aiResp.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("ai-assistant error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
