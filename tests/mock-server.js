// Local dev server: serves index.html and fakes the Apps Script API in memory.
// Usage: node tests/mock-server.js  → http://localhost:8787/?admin=dev
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
require.extensions[".gs"] = require.extensions[".js"];
const { handle } = require("../apps-script/Code.gs");

const SECRET = "dev";
const m = new Date().toISOString().slice(0, 7);
const db = {
  clients: [{ id: "c1", name: "Anita Sharma", rate: 800, code: "anitacode1234567" }],
  sessions: [
    { id: "s1", clientId: "c1", date: m + "-02", time: "09:30", duration: 45, activities: ["TENS"], notes: "Private note", status: "Pending", query: "" },
    { id: "s2", clientId: "c1", date: m + "-01", time: "17:00", duration: 60, activities: [], notes: "", status: "Approved", query: "" },
  ],
  activities: ["Manual therapy", "TENS"],
};
const store = {
  getClients: () => db.clients, getSessions: () => db.sessions, getActivities: () => db.activities,
  putClient: (c) => db.clients.push(c),
  putSession: (s) => { const i = db.sessions.findIndex((x) => x.id === s.id); i >= 0 ? (db.sessions[i] = s) : db.sessions.push(s); },
  deleteSession: (id) => { db.sessions = db.sessions.filter((x) => x.id !== id); },
  putActivity: (n) => db.activities.push(n),
};

http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/api") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(handle(JSON.parse(body || "{}"), store, SECRET)));
    });
    return;
  }
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8")
    .replace('const API_URL = "";', 'const API_URL = "/api";');
  res.setHeader("Content-Type", "text/html");
  res.end(html);
}).listen(8787, () => console.log("http://localhost:8787/?admin=dev  |  http://localhost:8787/?c=anitacode1234567"));
