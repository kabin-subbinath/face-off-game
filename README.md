# FACE-OFF: The Ultimate Escape

A browser endless runner starring a customizable girl (default name **Mamitha**) and **KABIN** (boy, name fixed). Play solo, race on one screen, or race online from two different devices. Built with TypeScript, React, Three.js, Web Audio, Tailwind CSS, Vite and a small Node WebSocket server.

## Run

Use Node 20.19+ (22 recommended) and npm.

```bash
npm ci
npm run build
npx tsx server/index.ts      # game + online multiplayer on http://localhost:8787
```

For development with hot reload, run `npx tsx server/index.ts` in one terminal and `npm run dev` in another. In development the page connects to port 8787 on the same host.

`npm run preview` or any static host still runs Single Player and local Multiplayer. **Online Multiplayer needs the Node server running** (see the troubleshooting section below if Create Room cannot reach it).

## Play

| Action | Girl (default Mamitha) | KABIN (fixed) | Touch |
| --- | --- | --- | --- |
| Change lanes | A / D | Left / Right | Swipe left / right |
| Jump | W | Up | Swipe up |
| Slide or drop | S | Down | Swipe down |
| Pause | Space | Space | Pause button |

- **Play**: solo escape as the character picked under **Characters**. Either key set works.
- **Multiplayer**: two players on one screen, the girl on WASD and KABIN on arrows. The girl's name (default **Mamitha**) can be set under **Characters**, on the local **Multiplayer** screen, or on the online **Create room / Join room** screens when the girl is chosen. It is saved on that device and shown in menus, HUDs, scoreboards, winner messages and results. Online, it is also sent to the other player (they must run the updated **protocol 2** server). KABIN is always KABIN and has no name input.
- **Online Multiplayer**: one player taps **Create room** and shares the 5-letter code. The other taps **Join room**. The host starts. Each device shows its own runner, the other racer running alongside, both scores, and who is leading. Either key set or swipes work. There is no pause online; Space, Escape or the exit button opens the leave menu while the race keeps running.

The last runner standing wins. Scores are 10 points per metre and 25 per coin.

### Route

| From | Area |
| --- | --- |
| 0 m | Chennai City |
| 240 m | Central Station |
| 480 m | Neon Tunnel |
| 720 m | Skyline Works (rooftops) |
| 960 m | Kavalkinaru |
| 1140 m | Panagudi |
| 1320 m | Pambankulam |
| 1500 m | Kalanthapanai |
| 1680 m | Vadalivillai |
| 1860 m | Vallioor |
| 2040 m | Tirunelveli |
| 2220 m | Chennai City again, endlessly |

## Online multiplayer: two parts

Online play needs the **game server** (`server/`), a small Node program that creates rooms and relays moves. The game itself can stay on any static website, such as Arena, but a static website cannot run the server. The two are separate:

- the **game website**, which only serves the pages, and
- the **game server**, which must run somewhere that stays switched on, such as Render's free plan.

**Beginner guide with every click, exact field values and troubleshooting: [DEPLOY.md](DEPLOY.md).**

In short: put the project on GitHub, create a Render *Web Service* with Build Command `npm ci --omit=dev` and Start Command `node --import tsx server/index.ts` (or use *New → Blueprint*, which reads `render.yaml`), then paste the service's address, such as `https://face-off-server.onrender.com`, into **Online multiplayer → Server settings → Server address** in the game. Never use the game website's own address there.

**Check a deployed server from a terminal:** `node scripts/check-server.mjs https://face-off-server.onrender.com` acts as two players (create, join, start, relay a move each way) and prints ALL GOOD or says what is wrong. The server's own page `https://<your-server>/status` shows the exact address to enter.

**Test with two devices:** on device A choose *Online multiplayer → Create room* and send the code; on device B choose *Join room* and enter it; the host taps *Start match*. On the same Wi-Fi without deploying, run `npx tsx server/index.ts`, find your computer's IP address (for example `192.168.1.20`), and open `http://192.168.1.20:8787` on both devices.

## Deploy

### Render, backend only (free tier, recommended)

`render.yaml` describes it: no build, just `npm ci --omit=dev` (a few seconds and well inside the free plan's 512 MB of memory) and `node --import tsx server/index.ts`. See [DEPLOY.md](DEPLOY.md).

### Any Docker host (Fly.io, Railway, a VPS) — game and server together

```bash
docker build -t face-off .
docker run -p 8787:8787 face-off
```

Put it behind HTTPS (most platforms do this automatically). The page then uses `wss://` by itself. Your proxy must allow WebSocket upgrades on `/ws`.

### Game on a static host, server elsewhere, address built in

Only if you want devices to need no setup. Otherwise use Server settings or a `?server=` link (see DEPLOY.md). Build the page with the server address, and deploy `dist/` to the static host:

```bash
VITE_SERVER_URL=https://your-server.example.com npm run build
```

### Server settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8787` | Port to listen on (hosts usually set it). |
| `HOST` | `0.0.0.0` | Interface to bind. |
| `ALLOWED_ORIGINS` | any | Comma-separated web origins allowed to connect, e.g. `https://my-game.example.com`. |
| `VITE_SERVER_URL` | none | **Build-time** server address for the game page (put it in a `.env.production` file). A device's own Server settings override it. |
| `DIST_DIR` | `dist/` next to `server/` | Folder with the built game. If it does not exist the server runs backend-only, and `/` shows the status page. |

`GET /health` returns `{"ok":true,"service":"face-off","protocol":2,"rooms":n}`; the game uses it to tell the game server from an ordinary website. `GET /status` shows a human-readable page with the address to enter in the game.

## Troubleshooting online play

The game checks an address before using it and says what it found. The full table is in [DEPLOY.md](DEPLOY.md#troubleshooting). The common ones:

- **"No game server found. This page (…) is only a website"**: no server address has been set. Enter the address of your deployed server under **Online multiplayer → Server settings**.
- **"… is a website, not the FACE-OFF game server"**: the address entered is the game page or another website. Use the server's own address.
- **"Can't reach …"**: typo, server not running, or a free server still waking up (up to a minute).
- **"… refused the online connection"**: the server's `ALLOWED_ORIGINS` does not include the game's website.

Without a chosen address the game looks for a server on port 8787 of the same computer or network (for local testing), then on the same address as the page. A chosen address (Server settings, a `?server=` link, or `VITE_SERVER_URL`) is used on its own.

## How online play works

- The server picks each match's random seed, so both devices generate the same obstacles.
- Your device applies your moves instantly and sends them stamped with the game tick. The server replays them with the same rules (`src/game/session.ts`). It decides crashes, scores and the winner, and rejects inputs from the past or the future. The other device replays your runner from the relayed inputs.
- A dropped player keeps the seat for 30 seconds while the race pauses. After that, the other player wins. A reload of the same tab rejoins the race; that tab's `sessionStorage` only remembers its seat token.
- Lost signal is detected after about 4.5 seconds of silence and pauses the race. Keep the game in the foreground: a background tab that stays connected keeps running with no inputs after 6 seconds, and will crash.
- A second connection with the same seat token replaces the first. Rooms are deleted when both players leave, or after 30 idle minutes.

## Project layout

- `src/game/`: shared rules: course generation, runner physics, names, audio.
- `src/three/`: 3D characters, city (`scenery.ts`) and village (`village.ts`, `signs.ts`) environments, opponent, and a Canvas fallback for devices without WebGL.
- `src/online/`: protocol, deterministic replay, browser client and online match.
- `src/ui/`: menus, lobby (`Online.tsx`), online race (`OnlineGame.tsx`), HUD.
- `server/`: rooms and matches (`rooms.ts`), HTTP and WebSocket server (`index.ts`).

## Tests

```bash
npx tsc --noEmit
npx tsx --test tests/game.test.ts tests/online.test.ts
npx playwright install --with-deps --only-shell chromium   # once
npm run build
node --test tests/browser.test.mjs tests/online-browser.test.mjs tests/server-url.test.mjs tests/reach.test.mjs
```

`online-browser.test.mjs` runs two separate browsers against the real server, one through a simulated slow mobile network. `reach.test.mjs` serves the game on a pretend static website and checks what players are told for a missing, wrong, asleep or refusing server, and that a laptop and a phone can be set up from a link and join the same room. `server-url.test.mjs` serves the game from a plain static server and checks that it still finds the game server (automatic detection on port 8787, and an address typed into Server settings).

## Limitations

- Rooms live in the server's memory: run one instance, and a restart or redeploy ends current rooms.
- There are no accounts or public matchmaking; anyone with the code can take the free seat.
- The server validates rules and timing, but a modified client could still automate its own dodging.
- The opponent is shown about one network round trip behind.
