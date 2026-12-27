import { useEffect, useState } from "react";
type Point = { label: string; x: number; y: number };
type Lookups = {
  zones: string[] | null;
  district: string[] | null;
  services: { name: string; lat: number; lon: number }[] | null;
};

async function locate(data: object, signal?: AbortSignal) {
  const response = await fetch("/api/location", {
    method: "POST",
    body: JSON.stringify(data),
    signal,
  });
  if (!response.ok) throw Error();
  return response.json();
}

export default function Location({
  address,
  select,
  es,
  onPin,
}: {
  onPin: (v: boolean) => void;
  address: string;
  select: (v: string) => void;
  es: boolean;
}) {
  const [enabled, enable] = useState(false);
  const [options, setOptions] = useState<Point[]>([]);
  const [pin, setPin] = useState<Point>();
  const [results, setResults] = useState<Lookups>();
  const [msg, message] = useState("");
  useEffect(() => {
    setOptions([]);
    if (!enabled || pin || address.trim().length < 5) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      message(es ? "Buscando…" : "Searching…");
      try {
        const choices: Point[] = await locate({ address }, controller.signal);
        setOptions(choices);
        message(choices.length ? "" : es ? "Sin resultados" : "No results");
      } catch {
        if (!controller.signal.aborted)
          message(es ? "Esri no disponible" : "Esri unavailable");
      }
    }, 450);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [address, enabled, pin, es]);
  const unavailable = es ? "Servicio no disponible" : "Service unavailable";
  const empty = es ? "Sin resultados en el mapa" : "No mapped results";
  return (
    <div className="space-y-2 text-sm">
      <label className="block">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            enable(e.target.checked);
            setPin(undefined);
            onPin(false);
            setResults(undefined);
            setOptions([]);
            message("");
          }}
        />{" "}
        {es
          ? "Buscar dirección ficticia con Esri y mostrar mapa de OpenStreetMap"
          : "Suggest fictional addresses with Esri and show OpenStreetMap"}
      </label>
      <p role="status">{msg}</p>
      {enabled &&
        !pin &&
        options.map((p) => (
          <button
            type="button"
            className="block text-left underline"
            key={p.label}
            onClick={() => {
              select(p.label);
              setPin(p);
              onPin(true);
              message("");
            }}
          >
            {p.label}
          </button>
        ))}
      {enabled && pin && (
        <>
          <iframe
            title={es ? "Ubicación seleccionada" : "Selected location"}
            className="h-48 w-full"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${pin.x - 0.008},${pin.y - 0.006},${pin.x + 0.008},${pin.y + 0.006}&layer=mapnik&marker=${pin.y},${pin.x}`}
          />
          <p>
            {pin.label} · {pin.y.toFixed(5)}, {pin.x.toFixed(5)}
          </p>
          <button
            className="underline"
            type="button"
            onClick={() => {
              setPin(undefined);
              onPin(false);
              setResults(undefined);
              message("");
            }}
          >
            {es ? "Cambiar punto" : "Change pin"}
          </button>
          <button
            type="button"
            className="block border p-2"
            disabled={msg === "Checking…" || msg === "Consultando…"}
            onClick={async () => {
              message(es ? "Consultando…" : "Checking…");
              try {
                setResults(await locate({ x: pin.x, y: pin.y }));
                message("");
              } catch {
                message(unavailable);
              }
            }}
          >
            {es
              ? "Confirmar punto y consultar FEMA, Censo y hospitales de Medicare"
              : "Confirm pin and check FEMA, Census and Medicare hospitals"}
          </button>
          {results && (
            <div aria-live="polite">
              <p>
                {es ? "Zona de inundación FEMA" : "FEMA flood zone"} ·{" "}
                {(results.zones?.join(", ") ?? unavailable) || empty}
              </p>
              <p>
                {es ? "Distrito del Congreso" : "Congressional district"} ·{" "}
                {(results.district?.join(", ") ?? unavailable) || empty}
              </p>
              <h4>
                {es
                  ? "Hospitales de Medicare en 4 km"
                  : "Medicare hospitals within 4 km"}
              </h4>
              {results.services?.length
                ? results.services.map((s, i) => (
                    <a
                      key={i}
                      className="block underline"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lon}`}
                    >
                      {s.name}
                    </a>
                  ))
                : results.services
                  ? empty
                  : unavailable}
              <p>
                {es
                  ? "Verifique el mapa y la disponibilidad con fuentes locales."
                  : "Verify map coverage and availability locally."}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
