import { tr } from "@/lib/es";
import type { CaseState } from "@/lib/types";

export function reviewCase(s: CaseState, lang: "en" | "es") {
  const es = lang === "es";
  const docs = s.documents;
  const facts = s.extractions.flatMap((e) => e.facts);
  const title = (id: string) =>
    tr(docs.find((d) => d.id === id)?.title ?? id, lang);
  const quote = (id: string) =>
    facts
      .filter((f) => f.docId === id)
      .map((f) => "“" + f.quote + "”")
      .join(" · ");
  const pending = s.conflicts.filter((c) => !c.resolved);
  const matches = s.matches.filter((m) => m.status === "possible_match");
  const dates = matches
    .flatMap((m) =>
      m.deadline
        ? [
            {
              date: m.deadline.date,
              name: tr(m.name, lang),
              basis: tr(m.deadline.basis, lang),
              days: Math.round(
                (Date.parse(m.deadline.date) - Date.parse(s.today)) / 86400000,
              ),
            },
          ]
        : [],
    )
    .sort((a, b) => a.days - b.days);
  const missing = matches
    .flatMap((m) =>
      m.evidence
        .filter((e) => !e.satisfiedBy.length)
        .map((e) => ({
          id: m.programId,
          paper: tr(e.label, lang),
          program: tr(m.name, lang),
          date: m.deadline?.date,
        })),
    )
    .sort((a, b) => (a.date ?? "z").localeCompare(b.date ?? "z"));
  const seen = new Map<string, string>();
  const duplicates: string[] = [];
  for (const d of docs) {
    const key = d.text.trim().toLowerCase().replace(/\s+/g, " ");
    if (!key) continue;
    const previous = seen.get(key);
    if (previous) duplicates.push(title(previous) + " = " + title(d.id));
    seen.set(key, d.id);
  }
  const review = es ? "Revisar" : "Review";
  const partial = es ? "Parcial" : "Partial";
  const direct = es ? "Con fuente" : "Sourced";
  const unknown = es ? "Sin datos" : "Unknown";
  function agent(
    name: string,
    evidence: string[],
    uncertainty: string,
    confidence = partial,
  ) {
    return {
      name,
      evidence,
      uncertainty,
      confidence: evidence.length ? confidence : unknown,
    };
  }
  function intake(name: string, ids: string[], uncertainty: string) {
    const sources = s.extractions.filter((e) => ids.includes(e.docId));
    const scores = sources.flatMap((e) => e.facts.map((f) => f.confidence));
    const rows = sources.map((e) =>
      [
        title(e.docId),
        e.method,
        quote(e.docId) || (es ? "Sin citas" : "No quotes"),
        ...(e.issues ?? []).map((i) => tr(i, lang)),
      ].join(" · "),
    );
    return agent(
      name,
      rows,
      uncertainty,
      scores.length
        ? Math.round(100 * Math.min(...scores)) +
            "% " +
            (es ? "mínimo extraído" : "lowest fact score")
        : review,
    );
  }
  const agents = [
    intake(
      es ? "Ingreso y OCR" : "Intake & OCR",
      docs.map((d) => d.id),
      es
        ? "Compare las citas con los originales. Las reglas solo leen texto."
        : "Compare quotes with originals. Rules read text only.",
    ),
    agent(
      es ? "Posibles programas" : "Eligibility reasoning",
      matches.map((m) =>
        [
          tr(m.name, lang),
          ...m.reasons.map((r) => tr(r, lang)),
          tr(m.source.label, lang),
          ...m.evidence.flatMap((e) => e.satisfiedBy.map(title)),
        ].join(" · "),
      ),
      es
        ? "Solo la agencia decide. Revise las reglas."
        : "Only the agency decides. Verify program rules.",
      pending.length ? review : partial,
    ),
    agent(
      es ? "Documentos pendientes" : "Missing paperwork",
      missing.map((m) =>
        [m.date, m.paper, m.program].filter(Boolean).join(" · "),
      ),
      es
        ? "Un documento sin leer puede cubrir el requisito."
        : "An unread document may satisfy a requirement.",
      s.extraction.fellBack ? review : direct,
    ),
    agent(
      es ? "Vigilancia de fechas" : "Deadline guardian",
      dates.map((d) => d.date + " · " + d.name + " · " + tr(d.basis, lang)),
      es
        ? "Confirme la fecha con la agencia."
        : "Confirm each date with the agency.",
      pending.length ? review : direct,
    ),
    agent(
      es ? "Duplicados y discrepancias" : "Duplicate & fraud screening",
      [
        ...duplicates,
        ...pending.map((c) => c.question[lang]),
        es
          ? "Documentos con texto revisados: " + seen.size
          : "Distinct texts checked: " + seen.size,
      ],
      es
        ? "Prototipo. Solo compara textos y conflictos del caso. Verifique los originales antes de sacar conclusiones."
        : "Prototype. Checks matching text and conflicts within this case. Verify originals before drawing conclusions.",
      duplicates.length || pending.length ? review : partial,
    ),
    agent(
      es ? "Borrador de apelación" : "Appeal drafter",
      s.packets.some((p) => p.letter)
        ? s.packets
            .filter((p) => p.letter)
            .flatMap((p) => [
              p.letter![lang],
              ...p.citations.map((c) => title(c.docId) + " · " + c.quote),
            ])
        : missing.filter((m) => m.id === "fema-appeal").map((m) => m.paper),
      es
        ? "Verifique datos, fechas y firma antes de aprobar."
        : "Check identifiers, dates and signature before approval.",
      review,
    ),
    intake(
      es ? "Dictado" : "Voice intake",
      docs
        .filter((d) => d.kind === "voice_note" || d.source === "statement")
        .map((d) => d.id),
      es
        ? "El navegador puede transcribir mal. Confirme las palabras."
        : "Browser transcription can mishear words. Confirm the transcript.",
    ),
    intake(
      es ? "Fotos del caso" : "Photo intake",
      docs
        .filter((d) => d.mime.startsWith("image/") || d.kind === "photo")
        .map((d) => d.id),
      es
        ? "Verifique la imagen y la descripción. La lectura de fotos requiere Claude."
        : "Verify the image and caption. Photo reading requires Claude.",
    ),
  ];
  const first = missing.find((m) => m.date === dates[0]?.date) ?? missing[0];
  const when = first ? first.date : dates[0]?.date;
  const reminder = es
    ? `Recordatorio de práctica. ${first ? "Traiga " + first.paper + "." : "Revise sus documentos."} ${when ? "Confirme la fecha " + when + " con la agencia." : "Confirme los próximos pasos con la agencia."}`
    : `Practice reminder. ${first ? "Please bring " + first.paper + "." : "Review your papers."} ${when ? "Verify the date " + when + " with the agency." : "Confirm next steps with the agency."}`;
  return { agents, dates, missing, reminder };
}
