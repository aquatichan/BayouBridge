import { tr } from "@/lib/es";
import type { CaseState } from "@/lib/types";

type Lang = "en" | "es";

/** The checklist is grouped by program so the caseworker can see why a paper matters. */
export function missingPapers(s: CaseState, lang: Lang): string[] {
  return s.matches.flatMap((m) =>
    m.evidence
      .filter((e) => !e.satisfiedBy.length)
      .map((e) => `${tr(m.name, lang)}: ${tr(e.label, lang)}`),
  );
}

const icsText = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
/** Fold UTF-8 lines at 75 octets as required by iCalendar. */
function fold(line: string): string {
  const lines: string[] = [];
  let part = "";
  let bytes = 0;
  for (const char of line) {
    const n = new TextEncoder().encode(char).length;
    if (bytes + n > 75) {
      lines.push(part);
      part = " ";
      bytes = 1;
    }
    part += char;
    bytes += n;
  }
  lines.push(part);
  return lines.join("\r\n");
}
export function deadlineCalendar(s: CaseState, lang: Lang): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  const events = s.matches
    .filter((m) => m.deadline && /^\d{4}-\d{2}-\d{2}$/.test(m.deadline.date))
    .flatMap((m) => {
      const date = m.deadline!.date.replace(/-/g, "");
      const next = new Date(`${m.deadline!.date}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      const end = next.toISOString().slice(0, 10).replace(/-/g, "");
      return [
        "BEGIN:VEVENT",
        `UID:${icsText(`${crypto.randomUUID()}-${m.programId}`)}@bayoubridge.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${date}`,
        `DTEND;VALUE=DATE:${end}`,
        `SUMMARY:${icsText(tr(m.name, lang))}`,
        `DESCRIPTION:${icsText(lang === "es" ? "Posible opción. Solo la agencia decide. Verifique la fecha con la agencia." : "Possible match. The agency decides. Confirm the deadline with the agency.")}`,
        "BEGIN:VALARM",
        "TRIGGER:-P1D",
        "ACTION:DISPLAY",
        lang === "es"
          ? "DESCRIPTION:Revise sus documentos"
          : "DESCRIPTION:Review your papers",
        "END:VALARM",
        "END:VEVENT",
      ];
    });
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//BayouBridge//Case deadlines//EN",
      "CALSCALE:GREGORIAN",
      ...events,
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}
