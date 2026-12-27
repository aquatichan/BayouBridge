import { useEffect, useState } from "react";
import type { CaseState } from "@/lib/types";
import { missingPapers } from "@/lib/handoff";
import { DEMO_CARDS } from "@/data/demoList";

const key = "bayoubridge.directory";
type Entry = {
  id: string;
  name: string;
  missing: number;
  due?: string;
  at: number;
  demo: boolean;
};
function read(): Entry[] {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "[]").filter(
      (r: Entry) => Date.now() - r.at < 7200000,
    );
  } catch {
    return [];
  }
}
export function removeEntry(id: string) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify(read().filter((r) => r.id !== id)),
    );
  } catch {}
}
export default function Directory({
  s,
  es,
  sample,
}: {
  s: CaseState | null;
  es: boolean;
  sample: boolean;
}) {
  const [rows, setRows] = useState<Entry[]>([]);
  const [search, query] = useState("");
  const [filter, choose] = useState("all");
  const [health, update] = useState("checking");
  useEffect(() => {
    const refresh = () =>
      fetch("/api/status")
        .then((r) => r.json())
        .then((d) => update(d.storage))
        .catch(() => update("offline"));
    refresh();
    window.addEventListener("online", refresh);
    const offline = () => update("offline");
    window.addEventListener("offline", offline);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
    };
  }, []);
  useEffect(() => {
    let list = read();
    if (s?.extraction && s.caseId && s.matches) {
      const entry = {
        id: s.caseId,
        name: s.householdName,
        missing: missingPapers(s, "en").length,
        due: s.matches
          .map((m) => m.deadline?.date)
          .filter(Boolean)
          .sort()[0],
        at: Date.now(),
        demo: sample,
      };
      list = [entry, ...list.filter((r) => r.id !== entry.id)];
      try {
        sessionStorage.setItem(key, JSON.stringify(list));
      } catch {}
    }
    setRows(list);
  }, [s, sample]);
  const status: Record<string, string> = {
    redis: es ? "Redis cifrado conectado" : "Encrypted Redis connected",
    memory: es
      ? "Redis sin configurar. Los casos se pierden al reiniciar."
      : "Redis unconfigured. A restart loses cases.",
    key: es
      ? "Falta la clave de cifrado de Redis"
      : "Redis encryption key missing",
    unavailable: es
      ? "Error de Redis. No se pudo verificar el almacenamiento."
      : "Redis check failed. Storage unavailable.",
    offline: es
      ? "Sin conexión. Abra su copia guardada."
      : "Offline. Open your saved copy.",
    checking: es ? "Verificando almacenamiento…" : "Checking storage…",
  };
  return (
    <div className="mb-4 border-b border-line pb-3 text-sm">
      <p role="status" className="text-muted">
        {status[health]}
      </p>
      <details className="mt-2">
        <summary className="cursor-pointer text-tide">
          {es ? "Casos de esta pestaña" : "Cases in this tab"} · {rows.length}
        </summary>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="search"
            className="min-w-0 border p-2"
            placeholder={es ? "Buscar hogar" : "Find household"}
            aria-label={es ? "Buscar hogar" : "Find household"}
            value={search}
            onChange={(e) => query(e.target.value)}
          />
          <select
            className="bg-panel p-2"
            aria-label={es ? "Filtro" : "Filter"}
            value={filter}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="all">{es ? "Todos" : "All"}</option>
            <option value="missing">
              {es ? "Faltan papeles" : "Missing papers"}
            </option>
            <option value="demo">{es ? "Ejemplos" : "Samples"}</option>
          </select>
        </div>
        {rows
          .filter(
            (r) =>
              [r.name, r.due]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase()) &&
              (filter === "all" ||
                (filter === "demo" ? r.demo : r.missing > 0)),
          )
          .map((r) => (
            <button
              className="block py-2 underline"
              key={r.id}
              onClick={() => {
                sessionStorage.setItem("bayoubridge.case", r.id);
                location.assign("/case");
              }}
            >
              {r.name} · {r.missing} {es ? "pendientes" : "missing"} · {r.due}
            </button>
          ))}
        <p>{es ? "Abrir ejemplo ficticio" : "Open fictional household"}</p>
        {DEMO_CARDS.map((d) => (
          <a
            key={d.id}
            className="mr-4 inline-block py-2 underline"
            href={"/case?sample=" + d.id}
          >
            {d.name.split(" ")[0]}
          </a>
        ))}
        <a className="block underline" href="/case?start=1">
          {es ? "Nuevo caso" : "New case"}
        </a>
      </details>
    </div>
  );
}
