import {spawn} from "node:child_process";
import assert from "node:assert/strict";
const env = { ...process.env, ANTHROPIC_API_KEY: "" };
const base = "http://127.0.0.1:3252/api/";
// Run after npm run build with a dedicated Redis REST test backend and case key.
// The two processes share only the REST server. Both households are fictional.
if (
  !process.env.BAYOUBRIDGE_CASE_KEY ||
  !(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL)
) {
  throw Error("Provide a test Redis REST URL, token and BAYOUBRIDGE_CASE_KEY");
}
let child;
async function start() {
  if (await fetch(base+"status").catch(()=>null)) throw Error("Port is in use");
  child = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3252",
    ],
    { env, stdio: "inherit" },
  );
  for (let n = 0; n < 50; n++) {
    const r = await fetch(base + "status").catch(() => null);
    if (r) {
      const d = await r.json();
      console.log(d);
      assert.equal(d.storage, "redis");
      return;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw Error("start failed");
}
async function post(url, data) {
  const r = await fetch(base + url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw Error(await r.text());
  return r.json();
}
async function main() {
  await start();
  const { caseId } = await post("cases", { sample: true, demo: "nguyen" });
  const { state } = await post("run", {
    caseId,
    addDocumentIds: ["doc-nguyen-bank-statement"],
  });
  const task = state.plan.find((t) => t.status === "needs_approval");
  const packet = state.packets.find((p) => p.programId === task.programId);
  const { item } = await post("approve", {
    caseId,
    taskId: task.id,
    reviewed: JSON.stringify(packet),
  });
  const user = await post("cases", {
    consent: true,
    address: "Fictional exercise street",
  });
  const form = new FormData();
  form.append(
    "files",
    new File(["fictional restart evidence"], "paper.txt", {
      type: "text/plain",
    }),
  );
  const up = await fetch(base + "cases/" + user.caseId + "/documents", {
    method: "POST",
    body: form,
  });
  assert(up.ok);
  const stop = new Promise((r) => child.once("exit", r));
  child.kill();
  await stop;
  await start();
  const reopened = await fetch(base + "cases/" + caseId).then((r) => r.json());
  assert(reopened.state.plan.find((t) => t.id === task.id).approved);
  assert.deepEqual(
    (await fetch(base + "outbox?caseId=" + caseId).then((r) => r.json())).items,
    [item],
  );
  const read = await fetch(base + "cases/" + user.caseId).then((r) => r.json());
  assert.equal(read.documents[0].text, "fictional restart evidence");
  for (const id of [caseId, user.caseId]) {
    assert((await fetch(base + "cases/" + id, { method: "DELETE" })).ok);
    assert.equal((await fetch(base + "cases/" + id)).status, 404);
  }
  console.log("PASS restart, approval, outbox, uploaded text, deletion");
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => child?.kill());
