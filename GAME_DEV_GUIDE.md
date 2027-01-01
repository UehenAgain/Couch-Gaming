# Couch Arcade — Game Development & Architecture Guide

> **For Claude / AI Contributors:** This document is the complete technical specification, design contract, and quality bar for building new local-multiplayer games in **Couch Arcade** (`D:\AI Projects\Games\CouchArcade`). Follow every rule below so new games plug seamlessly into the Hub, Dual-Monitor 60fps sync, 1–5 Xbox controller system, and zero-dependency Windows launcher.

---

## 1. Project Overview & Tech Stack

- **Location:** `D:\AI Projects\Games\CouchArcade`
- **Runtime:** Zero-dependency vanilla **HTML5 Canvas + ES Modules (`.js`) + Web Gamepad API + Web Audio API**.
  - **No npm, no bundler, no Node/Python build step required.** Everything must run natively in Chromium (`msedge.exe` / `chrome.exe`) via standard ES `import`/`export`.
- **Launcher:** `Play CouchArcade.bat` → runs `launch.ps1` (a built-in Windows PowerShell `HttpListener` on `http://127.0.0.1:8765`, auto-detects Monitor 1 & Monitor 2, opens `?screen=p1` on Monitor 1 and `?screen=p2` on Monitor 2 in a shared Chromium profile, and snaps both windows to their monitors).
- **Supported static MIME types in `launch.ps1`:** `.html`, `.css`, `.js`, `.mjs`, `.json`, `.svg`, `.png`, `.jpg`, `.ico`, `.ogg`, `.mp3`, `.wav`. (If you add a new asset extension, register it in `$mimeTypes` in `launch.ps1`.)

---

## 2. Directory Structure

```text
D:\AI Projects\Games\CouchArcade\
├── Play CouchArcade.bat         # One-click Windows launcher
├── launch.ps1                   # Local HTTP server + Win32 dual-monitor placer + /api/open-p2
├── index.html                   # Entry HTML for both P1 Host (?screen=p1) and P2 Companion (?screen=p2)
├── styles.css                   # Hub dashboard, P2 companion preview, Xbox button glyphs, pause overlay
├── README.txt                   # User-facing game list & controls
├── GAME_DEV_GUIDE.md            # This document
├── core/
│   ├── hub.js                   # Main 60fps loop, game registry (GAMES array), Hub UI, Pause menu
│   ├── input.js                 # Focus-proof 5-player Xbox Gamepad + Keyboard input + rumble
│   ├── sync.js                  # 60fps BroadcastChannel bridge between Monitor 1 & Monitor 2
│   ├── audio.js                 # Shared procedural Web Audio synth (`audio.ctx`, `audio.masterGain`, `audio.muted`)
│   └── ui.js                    # Shared canvas HUD helpers & Xbox button badge renderer
└── games/
    ├── crumbBandits.js          # Asymmetric 1 vs 1-4 bakery heist (+ games/crumbBandits/*)
    ├── inkLantern.js            # 2-4P B&W ink co-op horror (+ games/inkLantern/* + sfx/*.ogg)
    ├── blastDynasty.js          # Deluxe 16-bit Bomberman tribute (+ games/blastDynasty/*)
    ├── pipeBrawl.js             # 8-bit SMB3 NES Battle Mode tribute
    ├── neonDrift.js             # Synthwave top-down racer
    ├── cryptCrawlers.js         # 16-bit twin-stick co-op dungeon
    ├── shadowOps.js             # Noir fog-of-war stealth duel
    ├── blueprintTanks.js        # Hand-drawn blueprint ricochet tanks
    ├── starfireWing.js          # CRT dual-sector co-op space shooter
    └── hyperPuck.js             # 180° mirrored cyber air hockey
```

> **Modularity Convention:** Simple games can be a single `games/myGame.js`. Larger, high-craft games **must** split cleanly into `games/myGame.js` plus helper modules in `games/myGame/` (e.g. `map.js`, `art.js`, `audio.js`, `ai.js`, and optional `sfx/`).

---

## 3. How Dual-Monitor Sync Works (CRITICAL RULES)

Couch Arcade runs **two browser windows** in the same profile synced over `BroadcastChannel('couch-arcade-dual-v1')`:

1. **Monitor 1 (`?screen=p1` — Host):**
   - Polls all connected Xbox controllers (and merges remote controller reads forwarded from Monitor 2 so **window focus never breaks controls**).
   - Runs `activeGame.update(state, pads, dt, api)` at 60fps.
   - Broadcasts `state` every frame to Monitor 2 via `sync.send('frame_state', { gameId, state, swappedMonitors })`.
   - Calls `activeGame.render(ctx, width, height, state, viewPlayer, isDual)`.
2. **Monitor 2 (`?screen=p2` — Companion):**
   - **NEVER runs `update()`.** It ONLY receives `state` snapshots and calls `activeGame.render(ctx, width, height, state, viewPlayer, true)`.
   - Continuously forwards its own `navigator.getGamepads()` reads to Host so controls keep working even if someone clicks Monitor 2.

### Non-Negotiable `state` Rules (Structured-Clone Safe!)
Because `state` is sent over `BroadcastChannel.postMessage()` 60 times per second:
- **ONLY store plain JSON-cloneable data in `state`:** numbers, booleans, strings, plain objects, and arrays.
- **NEVER store in `state`:** `HTMLCanvasElement`, `CanvasRenderingContext2D`, `Image`, `Audio`, functions, class instances with methods, `Set`/`Map` (prefer plain arrays/objects), or circular references.
- **Keep `state` compact:** Avoid giant 10,000-element arrays per frame. Pre-bake static tilemaps, textures, and sprites inside module-level caches (e.g., `let cachedCanvas = null;`) so **both** Monitor 1 and Monitor 2 lazily bake and cache their own offscreen canvases independently!
- **All audio runs on Host (`update()`):** Since `update()` runs only on Monitor 1, audio triggers cleanly once (never doubled across both windows).

### Understanding `viewPlayer` & `isDual` in `render()`
```js
render(ctx, w, h, state, viewPlayer, isDual)
```
- `w`, `h`: CSS pixel dimensions of the current window (HiDPI DPR scaling is already applied by `hub.js` via `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`).
- `isDual`: `true` when Monitor 2 is connected, `false` in single-monitor mode.
- `viewPlayer`:
  - `0` = Render **Monitor 1's view** (Player 1, or swapped if the user hit *Swap Monitors*).
  - `1` = Render **Monitor 2's view** (Player 2, or the Raccoon Crew / Team 2 in asymmetric games).
  - `'single'` = Single-monitor fallback (only 1 window open). **Every game MUST play cleanly in `'single'` mode too** (e.g., split-screen, dynamic zoom-to-fit, or shared arena).

### Best Dual-Monitor Design Patterns
Take full advantage of two separate monitors! Proven patterns in this repo:
- **Asymmetric 1 vs Many** (*Crumb Bandits*): Monitor 1 = Hunter with narrow raycasted flashlight & hidden info; Monitor 2 = Team of 1–4 players sharing an X-ray tactical map.
- **True Fog-of-War / Zero Screen-Peeking** (*Shadow Ops*): Monitor 1 renders ONLY P1's raycasted line of sight; Monitor 2 renders ONLY P2's.
- **Independent Full-Screen Cameras + Private Info** (*The Ink Lantern*, *Neon Drift*, *Crypt Crawlers*): Each monitor tracks its own player at full resolution, and can show **private Secret Agendas, private Hallucinations, or private Voting highlights** that the other monitor cannot see!
- **180° Flipped Personal Perspective** (*Hyper Puck*): Monitor 1 plays bottom-up; Monitor 2 rotates the canvas 180° and flips P2's stick input when `api.dualMonitor === true` so both players shoot UP.
- **Dedicated Side Dashboards + Private Tactical Previews** (*Blast Dynasty*): Both monitors see the full shared arena, while each monitor displays that player's animated portrait, loadout, danger edge vignette, and private bomb blast-range floor tint.

---

## 4. Exact Game Module Interface Contract

Every game file in `games/` must export a game definition object and register it in `GAMES` inside `core/hub.js`.

```js
// games/myAwesomeGame.js
import { drawRoundBanner, drawXboxHintBar, drawScreenBadge } from '../core/ui.js';

export const myAwesomeGame = {
  // === REQUIRED HUB METADATA ===
  id: 'my-awesome-game',           // Unique kebab-case ID
  title: 'MY AWESOME GAME',        // ALL CAPS display title
  mode: 'VERSUS',                  // 'VERSUS' or 'CO-OP'
  styleLabel: '16-BIT ACTION',     // Short style tag shown on hub card
  icon: '🎮',                      // Single emoji icon for hub card & banner
  accent: '#38bdf8',               // Primary hex accent color for selection glow
  cardBg: 'linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)', // Hub card CSS background
  tagline: 'One punchy sentence describing the hook.',
  description: '2-3 crisp sentences explaining gameplay, progression, and win condition.',
  dualPerk: '1-2 sentences explaining what makes this awesome on two monitors.',
  controls: [
    // Valid Xbox button keys for xboxBadge():
    // 'A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'LS', 'RS', 'MENU', 'VIEW'
    { buttons: ['LS'], action: 'Move' },
    { buttons: ['A'], action: 'Jump / Action' },
    { buttons: ['X', 'RT'], action: 'Attack' },
    { buttons: ['B'], action: 'Special' },
  ],

  // === REQUIRED LIFECYCLE METHODS ===
  init({ dualMonitor }) {
    // Return initial structured-cloneable state object.
    // Set `matchOver: false` — when `state.matchOver === true`, hub.js automatically
    // listens for `A` (Rematch) and `B` (Return to Hub)!
    return {
      time: 0,
      matchOver: false,
      winner: null,
    };
  },

  update(state, pads, dt, api) {
    // pads: array of 5 pad objects [pads[0] .. pads[4]]
    // dt: clamped delta time in seconds (0.001 .. 0.05)
    // api: { audio, rumble(pIdx, durMs, weak, strong), dualMonitor, justPressed(pIdx, btn), returnToHub, restart }
  },

  render(ctx, w, h, state, viewPlayer, isDual) {
    // Draw full game frame at CSS dimensions (w x h).
    // Include drawXboxHintBar(ctx, w, h, [...]) at the bottom and drawScreenBadge when isDual.
  },

  // === OPTIONAL LIFECYCLE HOOKS (REQUIRED IF GAME HAS LOOPING MUSIC/AUDIO!) ===
  onPause(paused) {
    // Pause/resume any game-specific looping music or <audio> elements!
  },

  cleanup() {
    // Stop and reset all game-specific intervals, music sequencers, or <audio> elements
    // when exiting to the Hub or restarting!
  },
};
```

### Registering Your Game in `core/hub.js`
1. Import it at the top of `core/hub.js`.
2. Add it to the `GAMES` array (index `0` puts it front-and-center when Couch Arcade launches).
3. Update `README.txt` with a one-line summary.

---

## 5. Input System (`core/input.js`)

`update(state, pads, dt, api)` receives `pads` with **5 slots (`pads[0]` through `pads[4]`)**.

Each `pad` object has:
| Field | Type / Range | Xbox Control |
|---|---|---|
| `lx`, `ly` | `-1..1` (deadzoned 0.18) | Left Stick |
| `rx`, `ry` | `-1..1` (deadzoned 0.22) | Right Stick |
| `lt`, `rt` | `0..1` analog | Left / Right Trigger |
| `a`, `b`, `x`, `y` | `boolean` | A (Green), B (Red), X (Blue), Y (Yellow) |
| `lb`, `rb` | `boolean` | Left / Right Bumper |
| `up`, `down`, `left`, `right` | `boolean` | D-Pad |
| `view`, `menu` | `boolean` | View (`⧉`) / Menu (`☰`, reserved by Hub for Pause) |
| `ls`, `rs` | `boolean` | Stick Clicks |
| `connected` | `boolean` | `true` if a physical gamepad is plugged into this slot |

### Input Best Practices
- **Use `api.justPressed(playerIdx, 'a')`** for discrete presses (jumping, planting bombs, toggling menus, interacting) so holding a button doesn't fire 60 times per second.
- **Avoid stealing `menu` (`☰`):** `hub.js` reserves `menu` (`Escape` on keyboard) for the Pause Menu.
- **Always support D-Pad alongside Left Stick** for menu/grid/platformer controls (check `Math.abs(pad.lx) > 0.12 ? pad.lx : (pad.right ? 1 : 0) - (pad.left ? 1 : 0)`).
- **Keyboard fallback** is automatically merged into `pads[0]` (`WASD` + `Space`/`F`/`E`/`Q`/`R`/`C`) and `pads[1]` (`Arrows` + `Enter`/`RShift`/`'`/`;`/`,`), so always ensure core gameplay works even without a right stick (fallback aim to movement direction when `Math.hypot(pad.rx, pad.ry) < 0.22`).
- **Use Xbox Rumble (`api.rumble(playerIdx, durationMs, weak, strong)`)** for impacts, catches, explosions, scares, and wins!

---

## 6. Audio System (`core/audio.js` & Custom Soundtracks)

- Import `{ audio } from '../core/audio.js'` (or `../../core/audio.js` inside a subfolder).
- **Shared primitives:**
  - `audio.tone(freq, dur, type, vol, freqEnd, delay)` — Web Audio oscillator with clean attack/decay.
  - `audio.noise(dur, vol, cutoff, delay)` — filtered white-noise burst for impacts, clatters, explosions.
  - `audio.play(presetName)` — built-in menu & arcade SFX (`menuMove`, `menuSelect`, `go`, `hit`, `explode`, `pickup`, `win`, `lose`, etc.).
- **Custom Soundtracks & Real Audio Files:**
  - Always check `if (audio.muted) return;` before triggering sound!
  - Use `audio.ctx` and `audio.masterGain` for custom Web Audio sequencers or stereo panners (see `games/blastDynasty/music.js` and `games/crumbBandits/audio.js`).
  - For real audio files (`.ogg` / `.mp3` / `.wav`), store them locally inside `games/<gameName>/sfx/` so the game stays **100% offline**, stream them with `new Audio('./games/<gameName>/sfx/file.ogg')`, and **ALWAYS** stop/pause them in `onPause(paused)` and `cleanup()` (see `games/inkLantern/audio.js`).

---

## 7. Shared UI Helpers (`core/ui.js`)

- `drawRoundBanner(ctx, w, h, title, subtitle, accent)` — Full-width announcement ribbon for countdowns, round starts, and victory screens.
- `drawXboxHintBar(ctx, w, h, hints, bg)` — Bottom 34px bar displaying Xbox-colored button pills (`A` green, `B` red, `X` blue, `Y` yellow, bumpers/sticks gray). Leave ~38px bottom clearance in your camera/HUD layout for this bar!
- `drawScreenBadge(ctx, w, playerLabel, color)` — Top-right pill showing `PLAYER 1` / `PLAYER 2` / role name in Dual-Monitor mode.

---

## 8. Visual & Gameplay Quality Bar ("Impress the Player!")

The user explicitly values **high-craft, distinct, lovingly made games**—NOT flat "placeholder HTML5 rectangle" prototypes! Every new game should aim for the craft level of **Blast Dynasty**, **The Ink Lantern**, and **Crumb Bandits**:

1. **Pre-Baked Procedural Art & Texture Depth:**
   - Bake offscreen floor tiles, wood planks, stone flagstones, cross-hatched parchment, or architectural patterns once and cache them (never redraw 500 floor rectangles every frame).
   - Add **2.5D depth**: top bevels, front skirts, soft elliptical ground shadows under characters, cast shadows below walls/pillars, and Y-sorted draw order.
   - Give every game its **own unmistakable art direction** (e.g., 16-bit SNES, hand-inked B&W with rare vivid color, cozy storybook cartoon, cyanotype blueprint, CRT vector, neon synthwave).
2. **Game Feel ("Juice"):**
   - Expressive animated characters (squash & stretch, directional eyes, panic/stunned faces, wagging tails, dust puffs, recoil).
   - Forgiving controls (e.g., Hudson-style corner-sliding in grid games, variable jump height in platformers, clear interaction radiuses & on-screen `[A]`/`[B]` prompts).
   - Tactile feedback: brief hit-stop freezes on big hits, camera shake, particle bursts, floating comic popups, Xbox rumble, and dynamic music that responds to tension!
3. **In-Game Lobby / Setup When Needed:**
   - For multi-stage or 2–5 player games, include a fast, controller-driven **in-game Lobby / Stage Select** (`phase: 'lobby' | 'select'`) so players can pick player count (2–4+ players), stages, or modes right on the couch without touching a mouse.
4. **Clean Win / Rematch Flow:**
   - When a match finishes, set `state.matchOver = true` and show `"Press A for Rematch · Press B for Hub"` — `core/hub.js` automatically handles `A` (restart) and `B` (return to Hub). Set `matchOver` when the results screen appears: the Hub drops every button press for the next 1.5 seconds so nobody skips it by accident.

---

## 9. Quick Pre-Flight Checklist Before Shipping a New Game

- [ ] Registered in `core/hub.js` (`import` + `GAMES` array) and listed in `README.txt`.
- [ ] `state` contains **zero** non-cloneable objects (works cleanly at 60fps over `BroadcastChannel`).
- [ ] Tested mentally/visually for **Monitor 1 (`viewPlayer === 0`)**, **Monitor 2 (`viewPlayer === 1`)**, AND **Single Monitor (`viewPlayer === 'single'`)**.
- [ ] `onPause(paused)` and `cleanup()` stop all custom music/intervals/`<audio>` tracks.
- [ ] Uses `api.justPressed()` for discrete actions and respects `audio.muted`.
- [ ] Displays clear Xbox button glyphs (`drawXboxHintBar`) and supports keyboard fallback (`pads[0]` / `pads[1]`).
- [ ] Zero external CDN/network dependencies at runtime (all assets live inside `D:\AI Projects\Games\CouchArcade\`).
