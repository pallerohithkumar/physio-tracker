# Setup guide

About 10 minutes, one time. You need a Google account.

## 1. Create the Google Sheet and script
1. Go to https://sheets.new to create a new Google Sheet. Name it e.g. **Physio Tracker**.
2. In the sheet menu: **Extensions › Apps Script**.
3. Delete whatever is in `Code.gs`, then paste the full contents of `apps-script/Code.gs` from this folder. Click **Save** (💾).
4. In the function dropdown at the top, choose **setup** and click **Run**.
   - Google will ask for permission. Choose your account › **Advanced** › **Go to … (unsafe)** › **Allow**. (It's "unsafe" only because you wrote the script yourself.)
5. Open **View › Logs** (or "Execution log"). Copy the line **Your admin secret: …** — this is your password. Keep it private.
   - Your sheet now has `Clients`, `Sessions` and `Activities` tabs. You can delete the default `Sheet1`.

## 2. Publish the script
1. Click **Deploy › New deployment**.
2. Click the ⚙️ next to "Select type" › **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**.
4. Click **Deploy** and copy the **Web app URL** (ends in `/exec`).

## 3. Connect the website
1. Open `index.html` in a text editor and find:
   ```js
   const API_URL = "";
   ```
2. Paste your Web app URL between the quotes and save.

## 4. Put the website online (GitHub Pages, free)
1. Create a free account at https://github.com and click **New repository** (e.g. `physio-tracker`, Public).
2. Click **uploading an existing file**, drag in `index.html`, and **Commit**.
3. Go to **Settings › Pages**, set Source to **Deploy from a branch**, branch **main**, folder **/ (root)**, **Save**.
4. After a minute your site is at `https://YOUR-NAME.github.io/physio-tracker/`.

> Any static host works (Netlify Drop, Cloudflare Pages, etc.) — only `index.html` is needed.

## 5. Use it
- **Your link:** `https://YOUR-NAME.github.io/physio-tracker/?admin=YOUR-ADMIN-SECRET` — bookmark it; don't share it.
- Add a client with **+ Client**, then click **Copy client link** and send it to them (WhatsApp, email…). Their link only shows their own dates, time slots and approval buttons.

## Good to know
- **Changed the script?** Use **Deploy › Manage deployments › ✏️ › Version: New version › Deploy**, otherwise the old code keeps running. The URL stays the same.
- **Lost your admin secret?** Apps Script › ⚙️ Project Settings › Script properties › `ADMIN_SECRET`. You can change it there too.
- **A client's link leaked?** Change their `code` in the `Clients` tab to a new random value and send them the new link.
- The sheet is your data — you can view, sort or export it any time. Avoid editing the `id` columns.
- Each save takes 1–2 seconds; that's normal.

## For developers
- Run tests: `node --test tests/handler.test.js`
- Try the site locally with fake data: `node tests/mock-server.js` then open `http://localhost:8787/?admin=dev`
