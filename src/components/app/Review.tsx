import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { reviewCase } from "@/lib/agents/review";
import { recoveryHtml } from "@/lib/packetDoc";
import { tr } from "@/lib/es";
import type { ActivityEvent, CaseState, OutboxItem } from "@/lib/types";
import { RecoveryPackage } from "./Extras";

export default function Review({
  s,
  lang,
  events,
  outbox,
}: {
  s: CaseState;
  lang: "en" | "es";
  events: ActivityEvent[];
  outbox: OutboxItem[];
}) {
  const es = lang === "es";
  const { agents, dates, missing, reminder } = reviewCase(s, lang);
  const [checked, check] = useState(false);
  const [show, display] = useState(false);
  const [draft, edit] = useState(reminder);
  const qr = [
    "BayouBridge",
    es ? "Práctica" : "Practice",
    ...new Set(missing.map((x) => x.paper)),
    ...dates.map((d) => d.date + " " + d.name),
  ].join("\n");
  const save = () => {
    const blob = new Blob([recoveryHtml(s, outbox, events, lang)], {
      type: "text/html;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), {
      href: url,
      download: "BayouBridge.html",
    }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };
  return (
    <div className="bb-review">
      <h2>{es ? "Revisión del caso" : "Caseworker review"}</h2>
      <p>
        {es
          ? "Práctica con datos ficticios. La agencia decide. Revise cada borrador en Próximos pasos."
          : "Fictional practice case. The agency decides. Review each draft in Next steps."}
      </p>
      <RecoveryPackage s={s} events={events} outbox={outbox} lang={lang} />
      <h3>
        {es ? "Fechas y documentos urgentes" : "Deadlines & missing papers"}
      </h3>
      {s.extraction.sample && (
        <p>
          {es ? "Fecha simulada" : "Simulation date"} · {s.today}
        </p>
      )}
      {dates.map((d) => (
        <p key={d.name} className={d.days <= 7 ? "text-amber" : ""}>
          <b>
            {d.date} ·{" "}
            {d.days < 0
              ? es
                ? "Vencida"
                : "Overdue"
              : d.days === 0
                ? es
                  ? "Hoy"
                  : "Today"
                : d.days + (es ? " días" : " days")}
          </b>{" "}
          · {d.name}
          <br />
          <small>{tr(d.basis, lang)}</small>
        </p>
      ))}
      {missing.map((m, i) => (
        <p key={i}>
          ☐ {m.paper} · {m.program} · {m.date ?? "—"}
        </p>
      ))}
      {!missing.length && (
        <p>
          {es
            ? "Revise la lista de documentos con su trabajador social."
            : "Check the completed list with your caseworker."}
        </p>
      )}
      <h3>{es ? "Evidencia y dudas" : "Evidence & uncertainty"}</h3>
      {agents.map((a) => (
        <details key={a.name}>
          <summary>
            {a.name}{" "}
            <span>
              {es ? "Confianza" : "Confidence"} · {a.confidence}
            </span>
          </summary>
          {a.evidence.map((e, i) => (
            <p key={i} className="whitespace-pre-wrap">
              {e}
            </p>
          ))}
          <p className="text-muted">{a.uncertainty}</p>
        </details>
      ))}
      <h3>{es ? "Recordatorio de práctica" : "Practice reminder"}</h3>
      <p role="status">
        {dates[0] &&
          dates[0].days <= 7 &&
          (es ? "Prioridad alta · " : "High priority · ")}
        {es
          ? "SMS manual. Sin proveedor conectado. Verifique el destinatario y las fechas."
          : "Manual SMS. No delivery provider connected. Verify recipient and dates."}
      </p>
      <textarea
        aria-label="SMS"
        rows={4}
        value={draft}
        onChange={(e) => {
          edit(e.target.value);
          check(false);
        }}
      />
      <label>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => check(e.target.checked)}
        />{" "}
        {es
          ? "Revisé el mensaje y tengo permiso"
          : "I reviewed the message and have consent"}
      </label>
      {checked && draft.trim() && (
        <a
          className="block underline"
          href={"sms:?body=" + encodeURIComponent(draft)}
        >
          {es ? "Abrir borrador en Mensajes" : "Open draft in Messages"}
        </a>
      )}
      <h3>{es ? "Historial del caso" : "Case timeline"}</h3>
      <ol>
        {s.audit?.map((e, i) => (
          <li key={i}>
            <time dateTime={e.at}>
              {new Date(e.at).toLocaleString(es ? "es-US" : "en-US")}
            </time>{" "}
            ·{" "}
            {e.action === "run"
              ? es
                ? "Documentos procesados"
                : "Papers processed"
              : e.action === "answer"
                ? es
                  ? "Respuesta"
                  : "Answer"
                : es
                  ? "Aprobación"
                  : "Approval"}{" "}
            · {tr(e.ref, lang)}
          </li>
        ))}
      </ol>
      <details>
        <summary>
          {es ? "Registro de actividad" : "Audit log"} · {events.length}
        </summary>
        {events.map((e, i) => (
          <p key={i}>
            {e.seq}. {tr(e.agent, lang)} · {tr(e.action, lang)} ·{" "}
            {tr(e.detail, lang)}
          </p>
        ))}
      </details>

      <p>
        {es
          ? "El QR comparte solo los documentos pendientes y las fechas. Revise la lista antes de mostrarlo."
          : "The QR shares missing paper types and dates. Review the list before showing it."}
      </p>
      <p>
        {es
          ? "La copia local incluye los datos del hogar y se conserva hasta que la borre."
          : "The offline copy includes household details and stays on your device until you delete it."}
      </p>
      <button onClick={save}>
        {es ? "Guardar copia sin conexión" : "Save offline copy"}
      </button>
      <button onClick={() => display(!show)} aria-expanded={show}>
        {es ? "QR con lista y fechas" : "Checklist & dates QR"}
      </button>
      {show && (
        <figure>
          <QRCodeSVG
            value={qr}
            size={236}
            marginSize={4}
            title={es ? "Lista de documentos" : "Paper checklist"}
          />
          <figcaption className="whitespace-pre-line">{qr}</figcaption>
        </figure>
      )}
    </div>
  );
}
