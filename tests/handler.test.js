const test = require("node:test");
const assert = require("node:assert");
require.extensions[".gs"] = require.extensions[".js"];
const { handle } = require("../apps-script/Code.gs");

const SECRET = "s3cret";

function memStore() {
  const db = {
    clients: [
      { id: "c1", name: "Anita", rate: 800, code: "codeA" },
      { id: "c2", name: "Rahul", rate: 1000, code: "codeB" },
    ],
    sessions: [
      { id: "s1", clientId: "c1", date: "2026-12-01", time: "09:30", duration: 45, activities: ["TENS"], notes: "secret note", status: "Pending", query: "" },
      { id: "s2", clientId: "c1", date: "2026-11-20", time: "10:00", duration: 45, activities: [], notes: "", status: "Pending", query: "" },
      { id: "s3", clientId: "c2", date: "2026-12-02", time: "18:30", duration: 60, activities: [], notes: "", status: "Pending", query: "" },
    ],
    activities: ["TENS"],
  };
  return {
    db,
    getClients: () => db.clients,
    getSessions: () => db.sessions,
    getActivities: () => db.activities,
    putClient: (c) => { db.clients.push(c); },
    putSession: (s) => {
      const i = db.sessions.findIndex((x) => x.id === s.id);
      if (i >= 0) db.sessions[i] = s; else db.sessions.push(s);
    },
    deleteSession: (id) => { db.sessions = db.sessions.filter((x) => x.id !== id); },
    putActivity: (n) => { db.activities.push(n); },
  };
}

test("admin load returns everything", () => {
  const r = handle({ action: "load", admin: SECRET }, memStore(), SECRET);
  assert.strictEqual(r.clients.length, 2);
  assert.strictEqual(r.sessions.length, 3);
  assert.deepStrictEqual(r.activities, ["TENS"]);
});

test("wrong or empty admin secret is rejected", () => {
  const st = memStore();
  assert.deepStrictEqual(handle({ action: "load", admin: "nope" }, st, SECRET), { error: "unauthorized" });
  assert.deepStrictEqual(handle({ action: "load", admin: "" }, st, ""), { error: "unauthorized" });
  assert.deepStrictEqual(handle({ action: "deleteSession", id: "s1" }, st, SECRET), { error: "unauthorized" });
  assert.strictEqual(st.db.sessions.length, 3);
});

test("addClient creates a 16-char code", () => {
  const st = memStore();
  const r = handle({ action: "addClient", admin: SECRET, name: "New", rate: 500 }, st, SECRET);
  assert.strictEqual(r.client.code.length, 16);
  assert.strictEqual(r.client.rate, 500);
  assert.strictEqual(st.db.clients.length, 3);
});

test("saveSession resets status to Pending and assigns id", () => {
  const st = memStore();
  st.db.sessions[0].status = "Approved";
  const edited = { ...st.db.sessions[0], duration: 60, status: "Approved", query: "x" };
  const r = handle({ action: "saveSession", admin: SECRET, session: edited }, st, SECRET);
  assert.strictEqual(r.session.status, "Pending");
  assert.strictEqual(r.session.query, "");
  const n = handle({ action: "saveSession", admin: SECRET, session: { clientId: "c1", date: "2026-12-03", time: "10:00", duration: 45, activities: [], notes: "" } }, st, SECRET);
  assert.ok(n.session.id);
  assert.strictEqual(st.db.sessions.length, 4);
});

test("clientLoad omits activities and notes", () => {
  const r = handle({ action: "clientLoad", c: "codeA" }, memStore(), SECRET);
  assert.strictEqual(r.client.name, "Anita");
  assert.strictEqual(r.client.code, undefined);
  assert.strictEqual(r.sessions.length, 2);
  for (const s of r.sessions) {
    assert.deepStrictEqual(Object.keys(s).sort(), ["date", "duration", "id", "query", "status", "time"]);
  }
});

test("unknown client code is unauthorized", () => {
  assert.deepStrictEqual(handle({ action: "clientLoad", c: "zzz" }, memStore(), SECRET), { error: "unauthorized" });
  assert.deepStrictEqual(handle({ action: "clientLoad" }, memStore(), SECRET), { error: "unauthorized" });
});

test("client can approve and query own session", () => {
  const st = memStore();
  handle({ action: "approve", c: "codeA", id: "s1" }, st, SECRET);
  assert.strictEqual(st.db.sessions[0].status, "Approved");
  handle({ action: "query", c: "codeA", id: "s2", text: "wrong time" }, st, SECRET);
  assert.strictEqual(st.db.sessions[1].status, "Queried");
  assert.strictEqual(st.db.sessions[1].query, "wrong time");
});

test("client cannot touch another client's session", () => {
  const st = memStore();
  assert.deepStrictEqual(handle({ action: "approve", c: "codeA", id: "s3" }, st, SECRET), { error: "not found" });
  assert.strictEqual(st.db.sessions[2].status, "Pending");
});

test("approveAll only approves Pending in the given month", () => {
  const st = memStore();
  const r = handle({ action: "approveAll", c: "codeA", month: "2026-12" }, st, SECRET);
  assert.strictEqual(st.db.sessions[0].status, "Approved");
  assert.strictEqual(st.db.sessions[1].status, "Pending");
  assert.strictEqual(st.db.sessions[2].status, "Pending");
  assert.ok(!("notes" in r.sessions[0]));
});

test("approveAll without a month approves nothing", () => {
  const st = memStore();
  assert.deepStrictEqual(handle({ action: "approveAll", c: "codeA" }, st, SECRET), { error: "month required" });
  assert.ok(st.db.sessions.every((s) => s.status === "Pending"));
});

test("saveSession rejects unknown id, bad date/time, and keeps original client", () => {
  const st = memStore();
  const base = { clientId: "c1", date: "2026-12-03", time: "10:00", duration: 45 };
  assert.deepStrictEqual(handle({ action: "saveSession", admin: SECRET, session: { ...base, id: "made-up" } }, st, SECRET), { error: "not found" });
  assert.deepStrictEqual(handle({ action: "saveSession", admin: SECRET, session: { ...base, date: undefined } }, st, SECRET), { error: "invalid date or time" });
  assert.deepStrictEqual(handle({ action: "saveSession", admin: SECRET, session: { ...base, time: "<b>" } }, st, SECRET), { error: "invalid date or time" });
  const r = handle({ action: "saveSession", admin: SECRET, session: { ...base, id: "s1", clientId: "c2" } }, st, SECRET);
  assert.strictEqual(r.session.clientId, "c1");
  assert.strictEqual(st.db.sessions.length, 3);
});

test("unknown action errors", () => {
  assert.deepStrictEqual(handle({ action: "drop", admin: SECRET }, memStore(), SECRET), { error: "unknown action" });
});
