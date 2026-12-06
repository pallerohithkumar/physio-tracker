// Physio Session Tracker — Google Apps Script backend.
// See SETUP.md for how to install and deploy.

const ADMIN_ACTIONS = ["load", "addClient", "updateClient", "saveSession", "deleteSession", "addActivity"];
const CLIENT_ACTIONS = ["clientLoad", "approve", "approveAll"];

function packageSize(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
}

function randomCode(len) {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function forClient(s) {
  return { id: s.id, date: s.date, time: s.time, duration: s.duration, status: s.status, query: s.query || "" };
}

function handle(req, store, secret) {
  const action = req.action;

  if (ADMIN_ACTIONS.includes(action)) {
    if (!secret || req.admin !== secret) return { error: "unauthorized" };
    switch (action) {
      case "load":
        return { clients: store.getClients(), sessions: store.getSessions(), activities: store.getActivities() };
      case "addClient": {
        const name = String(req.name || "").trim();
        if (!name) return { error: "name required" };
        const sessions = packageSize(req.sessions);
        if (Number.isNaN(sessions)) return { error: "invalid number of sessions" };
        const client = { id: randomCode(8), name, rate: Number(req.rate) || 0, code: randomCode(16), sessions };
        store.putClient(client);
        return { client };
      }
      case "updateClient": {
        const existing = store.getClients().find((c) => c.id === req.id);
        if (!existing) return { error: "not found" };
        const sessions = packageSize(req.sessions);
        if (Number.isNaN(sessions)) return { error: "invalid number of sessions" };
        const client = { ...existing, sessions };
        store.putClient(client);
        return { client };
      }
      case "saveSession": {
        const s = req.session || {};
        const existing = s.id ? store.getSessions().find((x) => x.id === s.id) : null;
        if (s.id && !existing) return { error: "not found" };
        const clientId = existing ? existing.clientId : s.clientId;
        if (!store.getClients().some((c) => c.id === clientId)) return { error: "unknown client" };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s.date)) || !/^\d{2}:\d{2}$/.test(String(s.time))) {
          return { error: "invalid date or time" };
        }
        const session = {
          id: existing ? existing.id : randomCode(10),
          clientId,
          date: String(s.date),
          time: String(s.time),
          duration: Number(s.duration) || 0,
          activities: Array.isArray(s.activities) ? s.activities : [],
          notes: String(s.notes || ""),
          status: "Pending",
          query: "",
        };
        store.putSession(session);
        return { session };
      }
      case "deleteSession":
        store.deleteSession(req.id);
        return { ok: true };
      case "addActivity": {
        const name = String(req.name || "").trim();
        if (name && !store.getActivities().includes(name)) store.putActivity(name);
        return { activities: store.getActivities() };
      }
    }
  }

  if (CLIENT_ACTIONS.includes(action)) {
    const client = req.c ? store.getClients().find((c) => c.code === req.c) : null;
    if (!client) return { error: "unauthorized" };
    const own = () => store.getSessions().filter((s) => s.clientId === client.id);
    const total = packageSize(client.sessions);
    const result = () => ({ client: { name: client.name, total: Number.isNaN(total) ? null : total }, sessions: own().map(forClient) });

    if (action === "clientLoad") return result();
    if (action === "approveAll") {
      if (!/^\d{4}-\d{2}$/.test(String(req.month || ""))) return { error: "month required" };
      own()
        .filter((s) => s.status !== "Approved" && s.date.startsWith(String(req.month || "")))
        .forEach((s) => store.putSession({ ...s, status: "Approved", query: "" }));
      return result();
    }
    const s = own().find((x) => x.id === req.id);
    if (!s) return { error: "not found" };
    if (action === "approve") store.putSession({ ...s, status: "Approved", query: "" });
    return result();
  }

  return { error: "unknown action" };
}

// ---------- Google Sheets wiring (only runs inside Apps Script) ----------

const TABS = {
  Clients: ["id", "name", "rate", "code", "sessions"],
  Sessions: ["id", "clientId", "date", "time", "duration", "activities", "notes", "status", "query"],
  Activities: ["name"],
};

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach((name) => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight("bold");
    sh.getRange("A:Z").setNumberFormat("@"); // keep dates/times as plain text
    sh.setFrozenRows(1);
  });
  const act = ss.getSheetByName("Activities");
  if (act.getLastRow() < 2) {
    const defaults = ["Manual therapy", "Strengthening", "Stretching", "Ultrasound", "TENS", "Dry needling", "Gait training", "Home exercise plan"];
    act.getRange(2, 1, defaults.length, 1).setValues(defaults.map((d) => [d]));
  }
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("ADMIN_SECRET")) props.setProperty("ADMIN_SECRET", randomCode(20));
  console.log("Your admin secret: " + props.getProperty("ADMIN_SECRET"));
  ss.toast("Setup done. Find your admin secret in Project Settings › Script properties.", "Physio Tracker", 10);
}

function sheetStore() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rows = (name) => {
    const sh = ss.getSheetByName(name);
    const v = sh.getDataRange().getDisplayValues();
    const head = v.shift();
    return v.filter((r) => r[0] !== "").map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  };
  const write = (name, obj) => {
    const sh = ss.getSheetByName(name);
    const row = TABS[name].map((k) => {
      const v = obj[k];
      return Array.isArray(v) ? JSON.stringify(v) : v == null ? "" : String(v);
    });
    const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map((r) => String(r[0]));
    const i = ids.indexOf(String(obj[TABS[name][0]]));
    if (i > 0) sh.getRange(i + 1, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);
  };
  return {
    getClients: () => rows("Clients").map((c) => ({ ...c, id: String(c.id), code: String(c.code), rate: Number(c.rate), sessions: packageSize(c.sessions) })),
    getSessions: () => rows("Sessions").map((s) => ({
      ...s,
      id: String(s.id), clientId: String(s.clientId), date: String(s.date), time: String(s.time),
      duration: Number(s.duration), activities: parseList(s.activities),
      notes: String(s.notes), status: String(s.status), query: String(s.query),
    })),
    getActivities: () => rows("Activities").map((a) => String(a.name)),
    putClient: (c) => write("Clients", c),
    putSession: (s) => write("Sessions", s),
    deleteSession: (id) => {
      const sh = ss.getSheetByName("Sessions");
      const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map((r) => String(r[0]));
      const i = ids.indexOf(String(id));
      if (i > 0) sh.deleteRow(i + 1);
    },
    putActivity: (n) => ss.getSheetByName("Activities").appendRow([n]),
  };
}

function parseList(v) {
  try { const a = JSON.parse(v); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function respond(getReq) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    locked = lock.tryLock(10000);
    if (!locked) return json({ error: "busy, please try again" });
    const secret = PropertiesService.getScriptProperties().getProperty("ADMIN_SECRET");
    return json(handle(getReq(), sheetStore(), secret));
  } catch (err) {
    return json({ error: String((err && err.message) || err) });
  } finally {
    if (locked) lock.releaseLock();
  }
}

function doGet(e) { return respond(() => (e && e.parameter) || {}); }
function doPost(e) { return respond(() => JSON.parse((e && e.postData && e.postData.contents) || "{}")); }

if (typeof module !== "undefined") module.exports = { handle };
