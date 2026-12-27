import { reviewCase } from "../src/lib/agents/review";
import assert from "node:assert/strict";
import { test } from "node:test";
import { chicagoDate, createSampleCase, runSessionCase } from "../src/lib/cases";
import { deadlineCalendar, missingPapers } from "../src/lib/handoff";
import { recoveryHtml, recoveryMarkdown } from "../src/lib/packetDoc";
import { approveTask, saveRun } from "../src/lib/store";

test("handoff includes missing papers before approval and safe all-day calendar events", async () => {
  const id = await createSampleCase("en", "nguyen");
  const state = await runSessionCase(id);
  assert(missingPapers(state, "en").length > 0);
  const md = recoveryMarkdown(state, [], state.events, "en");
  assert.match(md, /Missing papers/); assert.match(md, /agency decides/);
  assert.match(recoveryHtml({ ...state, householdName: "<script>" }, [], [], "en"), /&lt;script&gt;/);
  const ics = deadlineCalendar(state, "en");
  assert(!ics.includes(id));
  assert(ics.includes("BEGIN:VALARM"));
  assert.match(ics, /BEGIN:VCALENDAR\r\n/); assert.match(ics, /DTSTART;VALUE=DATE:\d{8}/);
  assert(ics.endsWith("END:VCALENDAR\r\n"));
  for (const line of ics.split("\r\n")) assert(Buffer.byteLength(line) <= 75);
});

test("revised draft requires another approval and preserves the earlier reviewed version", async () => {
  const id = await createSampleCase("en", "nguyen");
  const state = await runSessionCase(id, { addDocumentIds: ["doc-nguyen-bank-statement"] });
  const task = state.plan.find((t) => t.status === "needs_approval")!;
  const first = await approveTask(id, task.id); assert(first.ok);
  const updated = structuredClone(state);
  const packet = updated.packets.find((p) => p.programId === task.programId)!;
  packet.bilingualCover.en += " Revised.";
  const saved = await saveRun(updated);
  assert.equal(saved.plan.find((t) => t.id === task.id)?.approved, false);
  assert(!recoveryMarkdown(saved,[first.item],saved.events,"en").includes(first.item.packet.bilingualCover.en));
  const second = await approveTask(id, task.id); assert(second.ok);
  assert.equal(second.already, false); assert.notEqual(second.item.id, first.item.id);
  assert.match(second.item.packet.bilingualCover.en, /Revised/);
});

test("Chicago date follows local midnight rather than UTC", () => {
  assert.equal(chicagoDate(new Date("2026-12-27T03:00:00Z")), "2026-12-26");
  assert.equal(chicagoDate(new Date("2026-12-27T06:00:00Z")), "2026-12-27");
});


test("review identifies duplicate text by source and prioritizes an outstanding paper in both languages", async () => {
  const id = await createSampleCase("en","reyes");
  const s = await runSessionCase(id);
  s.documents.push({...s.documents[0], id:"second", title:"Second copy"});
  for (const lang of ["en","es"] as const) {
    const report = reviewCase(s,lang);
    assert.equal(report.agents.length,8);
    assert(report.agents.every(a=>a.uncertainty && a.confidence));
    assert(report.agents.some(a=>a.evidence.some(e=>e.includes("Second copy"))));
    assert(report.dates.length && report.missing.length);
    assert(report.reminder.includes(report.missing[0].paper));
    assert(report.dates.every((d,i)=>!i || d.days>=report.dates[i-1].days));
  }
});
