"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Directory, { removeEntry } from "./Directory";
import Image from "next/image";
import { MAX_FILES, shrinkImage } from "@/lib/client/files";
import { RunError, streamRun } from "@/lib/client/stream";

import type { ActivityEvent, CaseState, ExtractionSummary, OutboxItem, PlanTask, TaskUpdate } from "@/lib/types";
import CasePanel from "./CasePanel";
import { checkFiles, Consent, Home, SamplePicker, Upload, Welcome, type TypedDoc } from "./Onboarding";
import type { DemoId } from "@/data/demoList";
import type { SamplePaper } from "./PaperPile";
import { tr } from "@/lib/es";
import { extractionLabel, extractionTooltip } from "@/lib/labels";
import { STRINGS, type Lang } from "./i18n";


type Step = "welcome" | "samples" | "consent" | "home" | "upload" | "office";
const SESSION_KEY = "bayoubridge.case";
/** The server no longer has this case (expired, deleted, or a different server instance answered). */
const isGone = (msg: string) => /expired or was deleted|Case not found/i.test(msg);
const LANG_KEY = "bayoubridge.lang";
const store = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { sessionStorage.removeItem(k); } catch { /* private mode */ } },
};

async function postJSON<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Server returned ${res.status}`);
  return data as T;
}

export type CaseAppStart = "welcome" | "consent" | "sample";

export default function CaseApp({ start = "welcome", demo }: { start?: CaseAppStart; demo?: DemoId }) {
  const [lang, setLang] = useState<Lang>("en");
  const t = STRINGS[lang];
  useEffect(()=>{document.documentElement.lang=lang},[lang]);
  const [step, setStep] = useState<Step>("welcome");
  const [caseId, setCaseId] = useState<string | null>(null);
  const [sample, setSample] = useState(false);
  const [household, setHousehold] = useState<{ name: string; address: string } | null>(null);
  const [samplePapers, setSamplePapers] = useState<SamplePaper[]>([]);
  // Sample papers dropped in so far, and drops waiting for the current run to finish.
  const [dropped, setDropped] = useState<string[]>([]);
  const droppedRef = useRef<string[]>([]);
  const pending = useRef<string[]>([]);
  const [queued, setQueued] = useState(0);
  // What a sample case needs to be rebuilt if the server loses it: answers so far.
  const answers = useRef<Record<string, string>>({});

  const recoverRef = useRef<(() => Promise<string | null>) | null>(null);
  const [demoId, setDemoId] = useState<DemoId | null>(null);
  const [state, setState] = useState<CaseState | null>(null);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [tasks, setTasks] = useState<Record<string, TaskUpdate>>({});
  const [mode, setMode] = useState<ExtractionSummary | null>(null);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [running, setRunning] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [approving, setApproving] = useState<string | null>(null);
  const [approveError, setApproveError] = useState<string | null>(null);
  const [claudeOn, setClaudeOn] = useState<boolean | null>(null);
  const [menu, setMenu] = useState(false);

  const eventsRef = useRef<ActivityEvent[]>([]);
  useEffect(() => { eventsRef.current = events; }, [events]);

  // Language, whether this server can read photos, and picking a case back up after a reload.
  useEffect(() => {
    try { const l = localStorage.getItem(LANG_KEY); if (l === "es" || l === "en") setLang(l); } catch { /* storage off */ }
    fetch("/api/status").then((r) => r.json()).then((d: { claude: boolean }) => setClaudeOn(d.claude)).catch(() => setClaudeOn(null));
    // A link that asks for something ("Start a case", "Try an example") wins over the case saved in this tab.
    if (start !== "welcome") { store.del(SESSION_KEY); return; }
    const id = store.get(SESSION_KEY);
    if (!id) return;
    fetch(`/api/cases/${id}`).then(async (r) => {
      if (!r.ok) { if (r.status===404) {removeEntry(id);store.del(SESSION_KEY)} setError(tr("Case not found.",lang)); return; }
      const d = (await r.json()) as { profile: { name: string; address: string; sample: boolean; demo?: DemoId }; documents: { id: string }[]; state: CaseState | null; papers: SamplePaper[] };
      setCaseId(id); setSample(d.profile.sample); setHousehold(d.profile); setSamplePapers(d.papers ?? []); setDemoId(d.profile.demo ?? null);
      if (d.profile.sample) { droppedRef.current = d.documents.map((x) => x.id); setDropped(droppedRef.current); }
      if (d.profile.sample && !d.state) setStep("office");
      if (d.state) {
        setState(d.state); setMode(d.state.extraction); setEvents(d.state.events); setStep("office");
        fetch(`/api/outbox?caseId=${id}`).then((x) => x.json()).then((o: { items: OutboxItem[] }) => setOutbox(o.items)).catch(() => {});
      } else if (!d.profile.sample) setStep("upload");
    }).catch(() => setError(lang==="es"?"No se pudo abrir el caso.":"Unable to reopen case."));
    // Runs once on load; `start` comes from the URL and doesn't change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const chooseLang = (l: Lang) => { setLang(l); try { localStorage.setItem(LANG_KEY, l); } catch { /* storage off */ } };

  // Arriving from the landing page's buttons: skip the welcome card.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || start === "welcome") return;
    opened.current = true;
    if (start === "consent") setStep((s) => (s === "welcome" ? "consent" : s));
    else if (demo) void startSample(demo);
    else setStep((s) => (s === "welcome" ? "samples" : s));
    // startSample is a plain function of this render; this runs once on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  /** Run the agents, live. `incremental` reuses what was already read; `newDocs` is how many papers land in the inbox. */
  const run = useCallback(async (id: string, opts: { incremental?: boolean; newDocs: number; addDocumentIds?: string[]; recovering?: boolean }) => {
    const before = opts.incremental ? eventsRef.current : [];
    setRunning(true); setError(null); setApproveError(null); setTasks({});
    if (!opts.incremental) { setState(null); setEvents([]); setMode(null); }
    const body = { caseId: id, incremental: opts.incremental, addDocumentIds: opts.addDocumentIds };
    const finish = (final: CaseState, extraction: ExtractionSummary) => {
      setState(final); setMode(extraction); setEvents([...before, ...final.events]);
    };
    try {
      const streamed = await streamRun(body, {
        task: (u) => { setTasks((x) => ({ ...x, [u.id]: u })); },
        agent: (e) => { setEvents((x) => [...x, e]); },
        state: (part) => setState((prev) => {
          if (part.caseId && prev && opts.incremental) return { ...prev, documents: part.documents ?? prev.documents };
          return { ...(prev ?? (part as CaseState)), ...part };
        }),
        done: (d) => finish(d.state, d.extraction),
      });
      if (!streamed) {
        // No live stream (blocked by a proxy, say): run it in one request and let the office act it out.
        const d = await postJSON<{ state: CaseState; extraction: ExtractionSummary }>("/api/run", body);
        finish(d.state, d.extraction);
      }
    } catch (e) {
      const msg = e instanceof RunError || e instanceof Error ? e.message : String(e);
      // A sample case the server lost is rebuilt from its papers, so the demo carries on.
      if (!opts.recovering && isGone(msg) && recoverRef.current) {
        setRunning(false);
        await recoverRef.current();
        return;
      }
      setError(msg);
    } finally {
      setRunning(false); setTasks({});
    }
  }, []);

  /** Rebuild a lost sample case: a fresh copy, the same papers, then the same answers. Returns the new id. */
  async function recoverSample(): Promise<string | null> {
    if (!demoId) return null;
    try {
      const d = await postJSON<{ caseId: string }>("/api/cases", { sample: true, demo: demoId, language: lang, empty: true });
      store.set(SESSION_KEY, d.caseId);
      window.history.replaceState(null,"","/case");
      setCaseId(d.caseId);
      const ids = droppedRef.current;
      if (ids.length) await run(d.caseId, { newDocs: ids.length, addDocumentIds: ids, recovering: true });
      for (const [conflictId, value] of Object.entries(answers.current)) await postJSON("/api/resolve", { caseId: d.caseId, conflictId, value }).catch(() => {});
      if (Object.keys(answers.current).length) {
        const r = await fetch(`/api/cases/${d.caseId}`).then((x) => x.json()) as { state: CaseState | null };
        if (r.state) setState(r.state);
        const o = await fetch(`/api/outbox?caseId=${d.caseId}`).then((x) => x.json()) as { items: OutboxItem[] };
        setOutbox(o.items);
      }
      return d.caseId;
    } catch (e) { setError((e as Error).message); return null; }
  }
  recoverRef.current = sample ? recoverSample : null;

  /** Sample papers dropped into BayouBridge. If the helpers are busy, they wait for the current run. */
  function dropPapers(ids: string[]) {
    const fresh = ids.filter((id) => !droppedRef.current.includes(id));
    if (!caseId || !fresh.length) return;
    droppedRef.current = [...droppedRef.current, ...fresh];
    setDropped(droppedRef.current);
    if (running) { pending.current.push(...fresh); setQueued(pending.current.length); return; }
    void run(caseId, { incremental: true, newDocs: fresh.length, addDocumentIds: fresh });
  }
  useEffect(() => {
    if (running || !caseId || !pending.current.length) return;
    const ids = pending.current;
    pending.current = [];
    setQueued(0);
    void run(caseId, { incremental: true, newDocs: ids.length, addDocumentIds: ids });
  }, [running, caseId, run]);

  async function startSample(which: DemoId) {
    setBusy(true); setError(null);
    try {
      // The case starts empty: the family's papers are handed to the person to drop in.
      const d = await postJSON<{ caseId: string; profile: { name: string; address: string }; papers: SamplePaper[] }>(
        "/api/cases", { sample: true, demo: which, language: lang, empty: true });
      store.set(SESSION_KEY, d.caseId);
      window.history.replaceState(null,"","/case");
      setCaseId(d.caseId); setSample(true); setHousehold(d.profile); setSamplePapers(d.papers); setDemoId(which); setOutbox([]);
      setState(null); setEvents([]); setMode(null);
      droppedRef.current = []; setDropped([]); pending.current = []; setQueued(0); answers.current = {};
      setStep("office");
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  /** The household confirms which of two values is right (a date, a spelling). */
  async function resolve(conflictId: string, value: string) {
    if (!caseId) return;
    setApproveError(null);
    try {
      const post = (id: string) => postJSON<{ conflicts: CaseState["conflicts"]; plan: PlanTask[]; events: ActivityEvent[] }>("/api/resolve", { caseId: id, conflictId, value });
      const d = await post(caseId);
      answers.current[conflictId] = value;
      setState((prev) => prev && { ...prev, conflicts: d.conflicts, plan: d.plan, audit:[...(prev.audit ?? []),{at:new Date().toISOString(),action:"answer",ref:prev.conflicts.find(c=>c.id===conflictId)?.field ?? conflictId}] });
      setEvents((x) => [...x, ...d.events]);
    } catch (e) { setApproveError((e as Error).message); }
  }

  async function createCase(v: { address: string; name: string }) {
    setBusy(true); setError(null);
    try {
      const { caseId: id } = await postJSON<{ caseId: string }>("/api/cases", { consent: true, address: v.address, name: v.name, language: lang });
      store.set(SESSION_KEY, id);
      window.history.replaceState(null,"","/case");
      setCaseId(id); setSample(false); setHousehold({ name: v.name || t.tabs.household, address: v.address }); setOutbox([]);
      setStep("upload");
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function sendFiles(id: string, files: File[], statement = "", typed: TypedDoc[] = []) {
    const form = new FormData();
    for (const f of await Promise.all(files.map(shrinkImage))) form.append("files", f);
    if (statement.trim()) form.append("statement", statement);
    if (typed.length) form.append("typed", JSON.stringify(typed));
    const res = await fetch(`/api/cases/${id}/documents`, { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { error?: string }).error ?? `Upload failed (${res.status})`);
    return (data as { documents: unknown[] }).documents.length;
  }

  async function upload(files: File[], statement: string, typed: TypedDoc[]) {
    if (!caseId) return;
    setBusy(true); setError(null);
    try {
      const n = await sendFiles(caseId, files, statement, typed);
      setStep("office");
      await run(caseId, { newDocs: n });
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  /** A document arrives later (the one the Follow-up Agent asked for, or any other): read just it, then update the case. */
  async function followUp(picked: File[], typed: TypedDoc[] = []) {
    if (!caseId || running || uploading) return;
    const uploaded = state?.documents.filter((d) => d.source === "upload").length ?? 0;
    const { ok, problems } = checkFiles(picked, lang, MAX_FILES - uploaded);
    setError(problems.length ? problems.join(" ") : null); setNotice(null);
    if (!ok.length && !typed.length) return;
    setUploading(true);
    try {
      const n = await sendFiles(caseId, ok, "", typed);
      setUploading(false);
      setNotice(t.added(n));
      await run(caseId, { incremental: true, newDocs: n });
      setNotice(null);
    } catch (e) { setError((e as Error).message); } finally { setUploading(false); }
  }

  async function approve(task: PlanTask) {
    if (!caseId) return;
    setApproveError(null); setApproving(task.id);
    try {
      const draft = state?.packets.find(p=>p.programId===task.programId);
      if (!draft) return;
      const post = (id: string) => postJSON<{ task: PlanTask; events: ActivityEvent[]; item: OutboxItem }>("/api/approve", { caseId: id, taskId: task.id, reviewed: JSON.stringify({...draft,status:"draft"}) });
      const d = await post(caseId);

      setState((prev) => prev && {
        ...prev,
        audit: [...(prev.audit ?? []),{at:d.item.queuedAt,action:"approve",ref:d.item.packet.title}],
        plan: prev.plan.map((x) => (x.id === d.task.id ? d.task : x)),
        packets: prev.packets.map((p) => (p.id === d.item.packet.id ? d.item.packet : p)),
      });
      setEvents((x) => [...x, ...d.events]);
      setOutbox((o) => (o.some((x) => x.id === d.item.id) ? o : [...o, d.item]));
    } catch (e) {
      setApproveError(`${tr(task.title, lang)}: ${(e as Error).message}`);
    } finally { setApproving(null); }
  }

  async function forget() {
    if (!sample && !window.confirm(t.deleteConfirm)) return;
    setMenu(false);
    if (caseId) {
      const result = await fetch(`/api/cases/${caseId}`, { method: "DELETE" }).catch(()=>null);
      if (!result?.ok && result?.status!==404) {setError(lang==="es"?"No se pudo borrar. Inténtelo otra vez.":"Delete failed. Please retry.");return}
      removeEntry(caseId);
    }
    store.del(SESSION_KEY);
    setCaseId(null); setState(null); setEvents([]); setOutbox([]); setMode(null); setHousehold(null); setSamplePapers([]); setDemoId(null);
    droppedRef.current = []; setDropped([]); pending.current = []; setQueued(0); answers.current = {};
    setStep("welcome");
    if (!sample) setNotice(t.deleted);
  }

  // A sample case's papers to drop in: the family's first pile, then, once the helpers have
  // made a plan and asked for something, the papers the family finds later.
  const pile = useMemo(() => {
    if (!sample) return null;
    const left = (stage: SamplePaper["stage"]) => samplePapers.filter((p) => p.stage === stage && !dropped.includes(p.id));
    const first = left("start");
    if (first.length) return { title: t.pileTitle(household?.name ?? ""), body: t.pileBody, papers: first };
    const later = left("later");
    if (later.length && state?.plan.length) return { title: t.laterTitle, body: t.laterBody, papers: later };
    return null;
  }, [sample, samplePapers, dropped, state, household, t]);
  const inOffice = step === "office";
  const [localDate, setLocalDate] = useState("");
  useEffect(()=>{
    const refresh=()=>setLocalDate(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()));
    refresh();
    const timer=window.setInterval(refresh,60000);
    return ()=>window.clearInterval(timer);
  },[]);
  const current = useMemo(()=>state?.extraction && !state.extraction.sample && localDate && state.today!==localDate ? {...state,today:localDate} : state,[state,localDate]);
  const es = lang==="es";

  return (
    <div className="case-desk mx-auto max-w-4xl px-3 pb-16" lang={lang}>
      <header className="relative z-40 flex flex-wrap items-center justify-between gap-2 border-b border-line py-3">
        <div className="flex min-w-0 items-center gap-2 rounded-full border border-tide/15 bg-panel/75 shadow-[0_8px_30px_rgb(0_0_0/0.4)] backdrop-blur-md py-1 pl-1 pr-3">
          <Link href="/" aria-label={es?"Inicio de BayouBridge":"BayouBridge home"} className="shrink-0">
            <Image src="/logo.png" alt="" width={28} height={28} className="size-7 shrink-0" />
          </Link>
          <div className="min-w-0 leading-tight">
            <div className="text-sm font-bold text-ink">BayouBridge</div>
            {household && inOffice && <div className="hidden truncate text-[11px] text-muted sm:block">{household.name} · {household.address}</div>}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1.5 text-xs">
          {inOffice && mode && !running && (
            <span title={tr(extractionTooltip(mode), lang)}
              className="hidden whitespace-nowrap rounded-full border border-tide/15 bg-panel/75 px-2.5 py-1 font-medium text-muted shadow-sm backdrop-blur-md sm:inline">
              {t.extraction} <b className="text-ink">{tr(extractionLabel(mode), lang)}</b>
            </span>
          )}
          {sample && inOffice && <span className="whitespace-nowrap rounded-full bg-amber-soft px-2.5 py-1 font-medium text-amber shadow-sm" title={t.sampleNote}>{es?"Ficticio":"Fictional"}</span>}
          <div className="flex overflow-hidden rounded-full border border-tide/15 bg-panel/75 shadow-[0_8px_30px_rgb(0_0_0/0.4)] backdrop-blur-md">
            {(["en", "es"] as const).map((l) => (
              <button key={l} onClick={() => chooseLang(l)} className={`px-2.5 py-1 font-semibold ${lang === l ? "bg-[#145d94] text-white" : "text-muted"}`}>{l.toUpperCase()}</button>
            ))}
          </div>
          {inOffice && (
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} aria-label={es?"Menú":"Menu"} aria-expanded={menu} className="rounded-full border border-tide/15 bg-panel/75 shadow-[0_8px_30px_rgb(0_0_0/0.4)] backdrop-blur-md px-2.5 py-1 font-bold text-ink">⋯</button>
              {menu && (
                <div className="absolute right-0 top-9 w-48 overflow-hidden rounded-xl border border-tide/15 bg-panel/95 text-sm shadow-[0_20px_50px_rgb(0_0_0/0.5)] backdrop-blur-md">
                  <button onClick={forget} className="block w-full px-3 py-2 text-left hover:bg-bg">{sample ? t.menu.restart : t.menu.delete}</button>
                  <Link href="/details" className="block px-3 py-2 hover:bg-bg">{t.menu.details}</Link>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <Directory s={running ? null : state} sample={sample} es={es}/>
      {(error || notice) && (
        <div role="alert" className="fixed inset-x-0 top-16 z-50 mx-auto w-fit max-w-[92vw] rounded-full bg-ink px-4 py-2 text-xs text-night shadow-lg md:top-4">
          {error ? `${t.error}: ${tr(error, lang)}` : notice}
          <button onClick={() => { setError(null); setNotice(null); }} className="ml-3 opacity-70" aria-label={es?"Cerrar":"Dismiss"}>✕</button>
        </div>
      )}

      {step === "welcome" && <Welcome lang={lang} busy={busy} onStart={() => { setNotice(null); setStep("consent"); }} onSample={() => setStep("samples")} />}
      {step === "samples" && <SamplePicker lang={lang} busy={busy} onPick={startSample} onBack={() => setStep("welcome")} />}
      {step === "consent" && <Consent lang={lang} onAgree={() => setStep("home")} onBack={() => setStep("welcome")} />}
      {step === "home" && <Home lang={lang} busy={busy} error={error} onSubmit={createCase} onBack={() => setStep("consent")} />}
      {step === "upload" && <Upload lang={lang} claudeOn={claudeOn} busy={busy} error={error} onSubmit={upload} />}

      {inOffice && (
        <main aria-label={t.tabs.next}>
            <h1 className="mb-3 font-serif text-3xl">{household?.name} · {es?"Expediente":"Case file"}</h1>
            <CasePanel
              s={current} events={events} tasks={tasks} running={running} lang={lang} outbox={outbox} sample={sample} mode={mode}
              pile={pile} queued={queued} onDropPapers={dropPapers} approving={approving} approveError={approveError} onResolve={resolve}
              onApprove={approve} householdName={household?.name ?? ""} onUpload={(files) => followUp(files)} onType={(d) => followUp([], [d])} uploading={uploading}
            />
        </main>
      )}
    </div>
  );
}
