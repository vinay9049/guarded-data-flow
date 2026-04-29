import { jsPDF } from "jspdf";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

export async function generateAIReportPdf() {
  const { data: logs } = await supabase
    .from("audit_logs")
    .select("user_email, risk_score, decision, reasons, created_at, details, event_type")
    .eq("event_type", "access_attempt")
    .order("created_at", { ascending: false })
    .limit(500);

  const items = logs ?? [];
  const total = items.length;
  const allowed = items.filter((l) => l.decision === "allowed").length;
  const restricted = items.filter((l) => l.decision === "restricted").length;
  const denied = items.filter((l) => l.decision === "denied").length;
  const scored = items.filter((l) => typeof l.risk_score === "number");
  const avg = scored.length
    ? Math.round(scored.reduce((s, l) => s + (l.risk_score ?? 0), 0) / scored.length)
    : 0;

  const grouped = new Map<string, { count: number; total: number }>();
  scored.forEach((l) => {
    const key = l.user_email ?? "unknown";
    const v = grouped.get(key) ?? { count: 0, total: 0 };
    v.count += 1;
    v.total += l.risk_score ?? 0;
    grouped.set(key, v);
  });
  const highRisk = Array.from(grouped.entries())
    .map(([email, v]) => ({ email, count: v.count, avg: Math.round(v.total / v.count) }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 5);

  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  let y = 56;

  const addPageIfNeeded = (needed: number) => {
    if (y + needed > pageH - 56) {
      doc.addPage();
      y = 56;
    }
  };

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 36, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("SecureContract — AI Access Report", 40, 23);

  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Generated ${format(new Date(), "PPpp")}`, 40, y);
  y += 24;

  // Summary
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Summary", 40, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const lines = [
    `Total access requests: ${total}`,
    `Allowed: ${allowed}`,
    `Restricted (limited): ${restricted}`,
    `Denied: ${denied}`,
    `Average risk score: ${avg} / 100`,
  ];
  lines.forEach((line) => {
    doc.text(line, 48, y);
    y += 16;
  });
  y += 8;

  // High-risk users
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Top 5 high-risk users", 40, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  if (highRisk.length === 0) {
    doc.text("No risk data yet.", 48, y);
    y += 16;
  } else {
    highRisk.forEach((u, i) => {
      addPageIfNeeded(16);
      doc.text(`${i + 1}. ${u.email}  —  avg risk ${u.avg}/100  (${u.count} requests)`, 48, y);
      y += 16;
    });
  }
  y += 8;

  // Sample logs
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Recent access events (sample)", 40, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);

  const sample = items.slice(0, 25);
  sample.forEach((l) => {
    addPageIfNeeded(60);
    const ts = format(new Date(l.created_at), "MMM d, HH:mm:ss");
    const head = `[${ts}]  ${l.user_email ?? "unknown"}  —  ${l.decision ?? "n/a"} (risk ${l.risk_score ?? "?"})`;
    doc.setFont("helvetica", "bold");
    doc.text(head, 48, y);
    y += 14;
    doc.setFont("helvetica", "normal");
    if (l.details) {
      const details = doc.splitTextToSize(`Details: ${l.details}`, pageW - 96);
      details.forEach((line: string) => {
        addPageIfNeeded(12);
        doc.text(line, 56, y);
        y += 12;
      });
    }
    if (l.reasons && (l.reasons as string[]).length > 0) {
      (l.reasons as string[]).forEach((r) => {
        const reason = doc.splitTextToSize(`• ${r}`, pageW - 104);
        reason.forEach((line: string) => {
          addPageIfNeeded(12);
          doc.text(line, 64, y);
          y += 12;
        });
      });
    }
    y += 6;
  });

  doc.save(`ai-access-report-${format(new Date(), "yyyy-MM-dd-HHmm")}.pdf`);
}
