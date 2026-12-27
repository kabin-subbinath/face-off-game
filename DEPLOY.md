# Put FACE-OFF online — step by step

No backend experience needed. Allow about 30 minutes the first time.

## What you are setting up

| Piece | What it is | Where it lives |
| --- | --- | --- |
| **1. The game website** | The pages and graphics. It can show the game, but it **cannot create rooms**. | Your Arena link (already working) |
| **2. The game server** | A tiny program that creates rooms and passes each player’s moves to the other player. It has to be switched on all the time. | **Render** (free) — you set this up below |
| **3. The server address** | The web address of piece 2, which you give to the game once. | Looks like `https://face-off-server.onrender.com` |

> **New for custom names (Mamitha, Priya, SHARMI…):** this backend uses **protocol 2**. An older server from an earlier attempt needs to be updated, or it cannot carry the girl's custom name.
>
> **Where the backend lives:** the backend code is in **`server/`**. Its entry point is **`server/index.ts`** (runs both the health check and the WebSocket rooms on **`/ws`**), and its rooms/match logic is **`server/rooms.ts`**. The server also imports the shared rules from **`src/game/`** and **`src/online/protocol.ts`**, so you must upload **`src/`** along with `server/` — never just the `server/` folder by itself. It uses `ws` and `tsx` (both in `dependencies`, so they install on Render) and needs no environment variables at all.

> **Never use the Arena address as the server address.** A website like Arena only hands out files. The game checks this and will tell you, by name, if you try.

---

## Part 1 — Put the project on GitHub (about 10 minutes)

Render reads your project from GitHub, a free website for storing code.

1. Go to <https://github.com> and create a free account (or log in).
2. Click the **+** at the top right, then **New repository**.
3. **Repository name:** `face-off-game`. Choose **Public**. Leave every tick-box **unticked**. Click **Create repository**.
4. On the next page click the link **uploading an existing file**.
5. Open your project folder on your computer. Select **everything inside it except the folders `node_modules` and `dist`** (if they exist), and drag it all onto the GitHub page. Make sure these are included: `package.json`, **`package-lock.json`**, `render.yaml`, and the folders `server/`, `src/`, `public/` (all of `src/` is needed because the backend imports shared game rules and name rules from it).
6. Wait until all the files finish uploading, scroll down and click **Commit changes**.
7. Check: your repository page should now list `server`, `src`, `package.json` and `render.yaml`.

*If you are comfortable with a terminal, this does the same:*

```bash
git init && git add . && git commit -m "FACE-OFF"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/face-off-game.git
git push -u origin main
```

## Part 2 — Start the server on Render (about 10 minutes)

1. Go to <https://render.com> and sign up. **Sign up with GitHub** — it is the easiest.
2. In the Render dashboard click **+ New** (top right), then **Web Service**.
3. Choose **Build and deploy from a Git repository**, then **Next**. If Render asks, allow it to see your `face-off-game` repository.
4. Click **Connect** next to `face-off-game`.
5. Fill in the form **exactly** like this:

   | Field | What to enter |
   | --- | --- |
   | **Name** | `face-off-server` |
   | **Region** | The one closest to you and your friend |
   | **Branch** | `main` |
   | **Root Directory** | *(leave completely empty — do NOT type `server` here, because the server imports files from `src/`)* |
   | **Language** | `Node` |
   | **Build Command** | `npm ci --omit=dev` |
   | **Start Command** | `node --import tsx server/index.ts` |
   | **Instance Type** | **Free** |

   Environment variables: **none are needed.** Leave that part empty (the server already uses Render's `PORT` setting and `0.0.0.0`). Do not add a secret or port variable by hand.

   Web addresses the server uses (configured for you): health check `/health`, WebSocket rooms at `/ws` (the game turns `https://…` into `wss://…/ws` automatically). Cross-website checks on `/health` allow all websites, and WebSocket connections from any game website are accepted by default. *Optional later:* `ALLOWED_ORIGINS` can restrict which game websites may connect — only set it if you know the exact `https://` origin of your game page, with no path at the end.

6. Click **Create Web Service**. A log window opens. Wait 1–3 minutes until you see **“Your service is live”** and a line saying `FACE-OFF server on http://0.0.0.0:…`.
7. At the top of the page, under the name, Render shows your service’s address, like `https://face-off-server.onrender.com`. **Copy it. This is your server address.** (If the name `face-off-server` was taken, Render adds some letters. Always use the address Render actually shows.)

> **Shortcut:** instead of steps 2–6 you can choose **New → Blueprint**, pick your repository, and click **Apply**. The file `render.yaml` fills in the form for you.

## Part 3 — Check that the server works (1 minute)

Open this in your browser, with your own address:

```
https://face-off-server.onrender.com/status
```

You should see a page with a green tick: **“FACE-OFF game server is running”**, **“protocol 2 (supports custom names)”**, and your exact server address in a box.

Also check `https://face-off-server.onrender.com/health` in your browser: the line must contain **`"protocol":2`**. If it says `"protocol":1`, that is an older server — follow the next box.

### If you already deployed a server earlier, update it now

1. On GitHub open your repository, choose **uploading an existing file**, drag in the updated folders `src/` and `server/` and the rest of the project files from the new folder, and click **Commit changes**. Existing files are replaced and new ones added.
2. Go to your Render service page. The new GitHub commit starts a deploy automatically. If it does not, click **Manual Deploy → Deploy latest commit**.
3. Refresh `https://<your-server>.onrender.com/health` until you see **`"protocol":2`** before testing in the game.

- The **first time** after a quiet spell it can take up to a minute to appear: the free plan puts the server to sleep after 15 minutes without visitors. This is normal.
- If you see something else, go to **Troubleshooting** below.

*Optional, if you have Node.js installed:* `node scripts/check-server.mjs https://face-off-server.onrender.com` acts as two players, creating a room, joining it and sending moves, and ends with **ALL GOOD** when everything works.

## Part 4 — Tell the game the address (once per device)

### Option A — type it in (easiest, nothing to rebuild)

1. Open your game (the Arena link).
2. Tap **Online multiplayer**.
3. At the bottom tap **Server settings**.
4. In **Server address** paste **exactly the address Render gave you**:

   ```
   https://face-off-server.onrender.com
   ```

5. Tap **Save & test**. After a moment it should say **“Connected to face-off-server.onrender.com”** in green. (If the server was asleep, it waits for it. That can take up to a minute.)
6. Do the same on the second device. The address is remembered on that device.

**What to type — and what not to:**

| ✅ Works | ❌ Does not work |
| --- | --- |
| `https://face-off-server.onrender.com` | The Arena / game address |
| `face-off-server.onrender.com` (without `https://`) | `https://dashboard.render.com/…` (the dashboard page) |
| | An address with spaces, or something you did not copy from Render |

### Option B — a setup link (nothing to type on the phone)

Once Save & test says Connected, tap **Copy setup link for another device** and send that link to your friend’s phone. It is your game address followed by `?server=…`, for example:

```
https://YOUR-GAME-ADDRESS/?server=https://face-off-server.onrender.com
```

Opening the link sets the server address for that device, then tidies itself away.

### Option C — build the address into the game (only if you want zero setup)

Create a file named exactly `.env.production` in the project folder containing one line:

```
VITE_SERVER_URL=https://face-off-server.onrender.com
```

Then publish the game again so it is rebuilt. After that every device uses this address automatically, and anyone can still override it in Server settings. You do **not** need this if you use Option A or B.

## Part 5 — Test with two devices

1. **Device A (for example a laptop):** open the game → **Online multiplayer → Create room** → pick the girl (or KABIN) → if you picked the girl, type her name in **Girl’s name**, for example **Priya** (default is **Mamitha**) → **Create room**. A unique 5-letter code appears. Tap **Copy code** and send it to your friend.
2. **Device B (for example a phone, on any Wi-Fi or mobile data):** open the game → **Online multiplayer → Join room** → type the code → choose the **other** character (KABIN is always KABIN and has no name input; if you pick the girl, you can give her any name) → **Join room**. Both lobbies now show `Priya` and `KABIN` (or whatever name you chose).
3. Both screens now show both players. On Device A tap **Start match**.
4. Race! You each see the other’s runner and both scores, and the game says who is leading.
5. To test reconnection, put one phone in airplane mode for a few seconds. Both races pause, then continue.

## Troubleshooting

| What you see | What it means | What to do |
| --- | --- | --- |
| **“No game server found. This page (…) is only a website…”** | The game was never told where the server is. | Do Part 4. |
| **“… is a website, not the FACE-OFF game server”** | You entered the game’s own address, or some other website. | Enter the address from the top of your **Render service page** instead. |
| **“Can’t reach …”** | A typo, the service is not running, or it is still waking up. | Check the spelling. Open `…/status` in a browser and wait a minute. In Render, check the service says **Live**. |
| **“… answered, but not like the FACE-OFF game server”** | The address is real but is not your service (or is the Render dashboard page). | Copy the address shown at the top of your service page. |
| **“This page uses https, so the browser blocks the plain-http address …”** | You entered an `http://` address on a secure page. | Use the `https://` address of your Render service. |
| **“… is running but refused the online connection”** | The server only allows certain websites (`ALLOWED_ORIGINS`) and yours is not on the list. | In Render open **Environment** and either delete `ALLOWED_ORIGINS` or set it to your game’s web address. |
| Waits a long time on “Waking the game server…” | The free server was asleep. | Wait up to a minute. It only happens after 15 minutes without visitors. |
| An old message like **“No room service at … set VITE_SERVER_URL and rebuild”** | The website you are looking at is an older copy of the game. | Publish the updated project on your website host (Arena), then refresh the page and use Server settings as above. |
| **“The game server needs updating for custom names”** | You connected to an old protocol 1 server. | Follow **If you already deployed a server earlier** above until `/health` says `"protocol":2`. |
| The server works on your computer (`localhost`) but not from Arena | Browsers stop a public website from reaching a server on your own computer. | Use the deployed Render address as above. |

## Good to know

- **Free plan:** the server sleeps after 15 minutes without visitors and wakes in about a minute. Paid plans stay awake.
- **Restarts:** rooms are kept in the server’s memory, so a restart or a new deploy ends any room in progress. Players just create a new room.
- **One server only:** do not scale to more than one instance, or two players could land on different servers.
- **Updating:** when you change the project, upload the changes to GitHub. Render redeploys automatically.
- **Cost:** nothing on the free plan. There are no accounts, no database and no secrets to look after.
