# Physio Session Tracker — Google Sheets backend (design)

## Intent
A physio logs client sessions day by day. Clients confirm (approve) each session so monthly billing is agreed upfront. The approved UI prototype (`index.html`, localStorage) becomes real, using Google Sheets via Apps Script. No server, no database, free.

## Goals
- Physio: add clients, log/edit/delete sessions (date, start time, duration, activities, notes), see monthly totals and amount due (approved × rate).
- Client: private link showing only their own sessions — date, time slot, status — and approve / query / approve-all.
- Edits reset a session to Pending.

## Non-goals
Invoices/PDFs, email notifications, client accounts/logins.

## Anti-goals
- A client seeing another client's data, or seeing activities/notes (must not be sent from the server, not just hidden).
- Anyone without the admin secret modifying data.

## Approaches considered
1. **Apps Script web app as API (chosen)** — real read/write, free, lives in user's Google account, extends to private links.
2. Google Forms for writes — clunky approval UX, dead end.
3. localStorage only — used for the UI prototype; not real.

## Design
- **Sheet tabs:** `Clients` (id, name, rate, code), `Sessions` (id, clientId, date, time, duration, activities[JSON], notes, status, query), `Activities` (name).
- **Apps Script `doGet`/`doPost`** (JSON, POST sent as `text/plain` to avoid CORS preflight). Auth per request:
  - `admin` param must equal script property `ADMIN_SECRET` → full actions: `load`, `addClient`, `saveSession`, `deleteSession`, `addActivity`.
  - `c` param = client code → `clientLoad` (sanitised: no activities/notes), `approve`, `query`, `approveAll`, restricted to that client's sessions.
- **Frontend:** same UI. Mode chosen by URL (`?admin=` or `?c=`); no tabs. Config `API_URL` at top of file. "Copy client link" per client. Saving indicator. Optimistic re-render after server reply.
- **Hosting:** any static host; GitHub Pages documented.
- **SETUP.md:** create sheet, paste `Code.gs`, set `ADMIN_SECRET`, deploy web app (Execute as: Me, Access: Anyone), paste URL into `index.html`.

## Builder's calls
Exact code structure, error messages, code length for client codes (random 16 chars).
