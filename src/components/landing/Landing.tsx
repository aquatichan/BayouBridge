"use client";

import { useEffect, useState } from "react";
import { LANG_KEY, type Lang } from "./strings";

/** Language is remembered and shared with the case. */
export function useLang() {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    try { const l = localStorage.getItem(LANG_KEY); if (l === "es" || l === "en") setLang(l); } catch { /* storage off */ }
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const choose = (l: Lang) => { setLang(l); try { localStorage.setItem(LANG_KEY, l); } catch { /* storage off */ } };
  return [lang, choose] as const;
}

export function Frame() {
  return <div aria-hidden className="pointer-events-none fixed z-[70] rounded-[calc(var(--radius)+6px)] border-2 border-cream/85" style={{ inset: "var(--frame)", boxShadow: "0 0 0 100vmax var(--desk)" }} />;
}

export default function Landing() {
  const [lang, setLang] = useLang();
  const [papers, setPapers] = useState([false, false]);
  const es = lang === "es";
  const labels = es ? ["Factura de luz anterior al huracán", "Escritura de la casa"] : ["Pre-storm electric bill", "Deed to the home"];
  const missing = papers.filter((p) => !p).length;
  return (
    <main className="min-h-screen bg-[#f6f1e6] city-intake text-[#172e2c]">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 border-b border-[#aebbb2] px-5 py-5">
        <span className="text-lg font-bold tracking-tight">BayouBridge</span>
        <div role="group" aria-label={es ? "Idioma" : "Language"} className="flex gap-3 text-sm font-semibold">
          {(["en", "es"] as const).map((l) => <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} className={lang === l ? "underline underline-offset-4" : "opacity-60"}>{l.toUpperCase()}</button>)}
        </div>
      </header>
      <section className="mx-auto max-w-3xl px-5 pb-20 pt-12 text-center sm:pt-16">
        <h1 className="font-serif text-5xl leading-[1.06] tracking-tight sm:text-7xl">{es ? "¿Qué falta en mi caso?" : "What’s missing from my case?"}</h1>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed">{es ? "Traiga sus papeles a la oficina municipal. Vea posibles programas, qué falta y qué llevar al trabajador social." : "Bring your storm papers to the city help desk. See which programs may fit, what’s missing and what to bring to your caseworker."}</p>
        <p className="mt-4 text-sm font-semibold">{es ? "Solo la agencia decide quién califica. Nada se envía sin usted." : "The agency decides who qualifies. Nothing is sent on your behalf."}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href="/case?sample=1" className="bg-[#173f3a] px-6 py-3 font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">{es ? "Probar un ejemplo" : "Try a sample case"}</a>
          <a href="/case?start=1" className="border border-[#173f3a] px-6 py-3 font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">{es ? "Practicar el ingreso" : "Practice intake"}</a>
        </div>
        <p className="mt-4 text-sm">{es ? "Los hogares de ejemplo y sus documentos son ficticios." : "Sample households and their documents are fictional."}</p>
        <div className="mx-auto mt-9 max-w-lg border border-[#aebbb2] bg-white p-6 text-left shadow-[8px_8px_0_#d9ded3]">
          <h2 className="font-serif text-2xl">{es ? "La apelación de Ana Reyes" : "Ana Reyes’s appeal"}</h2>
          <p className="mt-2 text-sm">{es ? "Ejemplo ficticio · 18 nov 2026. Marque los documentos que encontró Ana." : "Fictional example · Nov 18, 2026. Check off the papers Ana found."}</p>
          <p className="mt-3 font-bold">{es?"Fecha simulada para apelar · 27 dic 2026":"Example appeal deadline · Dec 27, 2026"}</p>
          <div className="mt-4 space-y-3">{labels.map((label, i) => <label key={label} className="flex items-center gap-3"><input type="checkbox" checked={papers[i]} onChange={() => setPapers((old) => old.map((p, j) => j === i ? !p : p))} className="size-4 accent-[#173f3a]" />{label}</label>)}</div>
          <p aria-live="polite" className="mt-5 border-t border-[#d9ded3] pt-4 font-semibold">{es ? `${missing} ${missing === 1 ? "documento pendiente" : "documentos pendientes"}` : `${missing} ${missing === 1 ? "paper" : "papers"} still needed`}</p>
        </div>
        <p className="mt-10 text-sm"><a href="/details" className="underline">{es ? "Cómo funciona" : "How it works"}</a> · <a href="/privacy" className="underline">{es ? "Privacidad" : "Privacy"}</a></p>
      </section>
    </main>
  );
}
