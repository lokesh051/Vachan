import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createAccountRepository, createGuestRepository } from "../src/lib/storage.js";
import { createAgreement, reviseAgreement } from "../src/lib/agreement.js";

const draft = (patch = {}) => createAgreement({
  title: "Own agreement", mode: "routine", parties: ["First person", "Second person"],
  transcript: "Our actual conversation", terms: "First agreed point\n\nSecond agreed point",
  consentAt: null, hasAudio: false, ...patch,
});

test("a fresh guest has zero agreements; own records and audio survive reopening without network", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error("Guest storage must not use the network"); };
  const name = `test-${crypto.randomUUID()}`;
  let repository = createGuestRepository(name);
  try {
    assert.deepEqual(await repository.list(), []);
    const agreement = draft({ hasAudio: true, consentAt: new Date().toISOString() });
    const audio = new Blob(["local recording"], { type: "audio/webm" });
    await repository.save(agreement, audio);
    await repository.close();
    repository = createGuestRepository(name);
    assert.equal((await repository.list())[0].title, "Own agreement");
    assert.equal(await (await repository.audio(agreement.id)).text(), "local recording");
    const changed = reviseAgreement(agreement, { title: "Updated title" });
    await repository.save(changed);
    assert.equal(await (await repository.audio(agreement.id)).text(), "local recording");
    await repository.remove(agreement.id);
    assert.deepEqual(await repository.list(), []);
    await assert.rejects(repository.audio(agreement.id), /No saved recording/);
  } finally { globalThis.fetch = originalFetch; await repository.close(); }
});

test("guest data clearing is scoped to its database and does not affect another workspace", async () => {
  const first = createGuestRepository(`test-${crypto.randomUUID()}`);
  const second = createGuestRepository(`test-${crypto.randomUUID()}`);
  try {
    await first.save(draft()); await second.save(draft());
    await first.clear();
    assert.equal((await first.list()).length, 0);
    assert.equal((await second.list()).length, 1);
  } finally { await first.close(); await second.close(); }
});

test("missing audio fails a save instead of pretending it was persisted", async () => {
  const repository = createGuestRepository(`test-${crypto.randomUUID()}`);
  try {
    await assert.rejects(repository.save(draft({ hasAudio: true, consentAt: new Date().toISOString() })), /recording is missing/);
    assert.equal((await repository.list()).length, 0);
  } finally { await repository.close(); }
});

test("terms derive only from user input; empty text never produces a sample checklist", () => {
  assert.deepEqual(draft({ transcript: "", terms: " \n " }).items, []);
  assert.deepEqual(draft().items.map(item => item.text), ["First agreed point", "Second agreed point"]);
  assert.throws(() => draft({ title: " " }));
  assert.throws(() => draft({ hasAudio: true, consentAt: null }), /Recording consent/);
  assert.throws(() => draft({ terms: "x\n".repeat(101) }));
});

test("term edits invalidate review; progress alone preserves review; empty lists cannot be reviewed", () => {
  const reviewed = reviseAgreement(draft(), { status: "reviewed" });
  assert.equal(reviseAgreement(reviewed, { items: reviewed.items.map(item => ({ ...item, done: true })) }).status, "reviewed");
  assert.equal(reviseAgreement(reviewed, { items: [{ ...reviewed.items[0], text: "Changed promise" }] }).status, "draft");
  assert.equal(reviseAgreement(reviewed, { transcript: "Changed conversation" }).status, "draft");
  assert.throws(() => reviseAgreement(draft({ terms: "" }), { status: "reviewed" }));
});

function mockCloud(userId, rows, error = null) {
  const calls = [];
  return {
    calls,
    storage: { from(bucket) { calls.push(["bucket", bucket]); return {}; } },
    from(table) {
      calls.push(["table", table]);
      let owner;
      let document;
      return {
        select() { return this; },
        eq(key, value) { calls.push([key, value]); if (key === "user_id") owner = value; return this; },
        order() { return Promise.resolve({ data: rows.filter(row => row.user_id === owner), error }); },
        upsert(row) { document = row; calls.push(["upsert", row]); return this; },
        single() { return Promise.resolve({ data: document?.user_id === userId ? document : null, error }); },
      };
    },
  };
}

test("cloud workspace queries and writes are owner-scoped and do not read guest records", async () => {
  const a = draft(); const b = draft({ title: "Another user's agreement" });
  const client = mockCloud("user-a", [{ user_id: "user-a", document: a }, { user_id: "user-b", document: b }]);
  const repository = createAccountRepository(client, "user-a");
  assert.deepEqual(await repository.list(), [a]);
  await repository.save(a);
  assert.ok(client.calls.some(([key, value]) => key === "user_id" && value === "user-a"));
  assert.ok(client.calls.some(([key, value]) => key === "upsert" && value.user_id === "user-a"));
  assert.throws(() => createAccountRepository(client, null), /authenticated account/);
});

test("cloud permission and network errors surface; there is no browser-storage fallback", async () => {
  const client = mockCloud("user-a", [], { message: "permission denied" });
  const repository = createAccountRepository(client, "user-a");
  await assert.rejects(repository.list(), /permission denied/);
  await assert.rejects(repository.save(draft()), /permission denied/);
});
