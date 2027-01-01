// core/hub.js — Main Couch Arcade Controller, Dual-Monitor Orchestrator & Game Registry

import { InputManager } from './input.js';
import { DualMonitorSync } from './sync.js';
import { audio } from './audio.js';
import { xboxBadge } from './ui.js';

import { goldFront } from '../games/goldFront.js';
import { neonDerelict } from '../games/neonDerelict.js';
import { crumbBandits } from '../games/crumbBandits.js';
import { inkLantern } from '../games/inkLantern.js';
import { blastDynasty } from '../games/blastDynasty.js';
import { pipeBrawl } from '../games/pipeBrawl.js';
import { neonDrift } from '../games/neonDrift.js';
import { cryptCrawlers } from '../games/cryptCrawlers.js';
import { shadowOps } from '../games/shadowOps.js';
import { blueprintTanks } from '../games/blueprintTanks.js';
import { starfireWing } from '../games/starfireWing.js';
import { hyperPuck } from '../games/hyperPuck.js';

const GAMES = [
  goldFront,
  neonDerelict,
  crumbBandits,
  inkLantern,
  blastDynasty,
  pipeBrawl,
  neonDrift,
  cryptCrawlers,
  shadowOps,
  blueprintTanks,
  starfireWing,
  hyperPuck,
];

const params = new URLSearchParams(window.location.search);
const ROLE = params.get('screen') === 'p2' ? 'p2' : 'p1';
document.title = ROLE === 'p2' ? 'Couch Arcade - P2 Screen' : 'Couch Arcade - P1 Screen';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const hubScreen = document.getElementById('hubScreen');
const p2HubScreen = document.getElementById('p2HubScreen');
const pauseOverlay = document.getElementById('pauseOverlay');

const input = new InputManager();
const sync = new DualMonitorSync(ROLE);

const app = {
  role: ROLE,
  selectedIdx: 0,
  mode: 'hub', // 'hub' | 'game'
  paused: false,
  pauseIdx: 0,
  swappedMonitors: false,
  activeGame: null,
  gameState: null,
  p2Snapshot: null,
  p2Popup: null,
  resultsAt: null, // when the current match's results appeared
  lastTime: performance.now(),
  frameCount: 0,
};

// A finished match ignores every button for this long, so mashing can't skip the results
const RESULTS_HOLD_MS = 1500;
function resultsHeld() {
  return !!app.gameState?.matchOver && (app.resultsAt === null || performance.now() - app.resultsAt < RESULTS_HOLD_MS);
}

const PAUSE_OPTIONS = [
  { id: 'resume', label: 'Resume Game' },
  { id: 'restart', label: 'Restart Match' },
  { id: 'swapPads', label: 'Swap P1 ↔ P2 Controllers' },
  { id: 'swapMonitors', label: 'Swap P1 ↔ P2 Monitors' },
  { id: 'mute', label: 'Toggle Sound' },
  { id: 'hub', label: 'Return to Game Hub' },
];

// Resize canvas cleanly to device pixel ratio
function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

// ============================================================================
// HOST (P1) HUB UI SETUP
// ============================================================================
function renderHubCards() {
  const grid = document.getElementById('gameGrid');
  if (!grid) return;
  grid.innerHTML = '';

  GAMES.forEach((g, idx) => {
    const card = document.createElement('div');
    card.className = 'game-card' + (idx === app.selectedIdx ? ' selected' : '');
    card.style.setProperty('--card-accent', g.accent);
    card.innerHTML = `
      <div class="card-art" style="background:${g.cardBg}"></div>
      <div class="card-vignette"></div>
      <div class="card-icon">${g.icon}</div>
      <div class="card-content">
        <div class="card-badges">
          <span class="tag ${g.mode === 'CO-OP' ? 'tag-coop' : 'tag-versus'}">${g.mode}</span>
          <span class="tag tag-style">${g.styleLabel}</span>
        </div>
        <div class="card-title">${g.title}</div>
        <div class="card-tagline">${g.tagline}</div>
      </div>
    `;
    card.addEventListener('mouseenter', () => {
      if (app.selectedIdx !== idx) {
        app.selectedIdx = idx;
        audio.play('menuMove');
        updateHubSelection();
      }
    });
    card.addEventListener('click', () => {
      app.selectedIdx = idx;
      launchGame(idx);
    });
    grid.appendChild(card);
  });

  updateHubSelection();
}

function formatControlLine(ctrl) {
  const btns = ctrl.buttons.map((b) => xboxBadge(b)).join('');
  return `<li>${btns} <strong>${ctrl.action}</strong></li>`;
}

function updateHubSelection() {
  const g = GAMES[app.selectedIdx];
  const cards = document.querySelectorAll('.game-card');
  cards.forEach((c, i) => {
    const active = i === app.selectedIdx;
    c.classList.toggle('selected', active);
    if (active) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  const banner = document.getElementById('detailBanner');
  if (banner) {
    banner.style.background = g.cardBg;
    banner.innerHTML = `<span style="font-size:44px;filter:drop-shadow(0 6px 16px rgba(0,0,0,0.6))">${g.icon}</span>`;
  }
  const modeEl = document.getElementById('detailMode');
  if (modeEl) {
    modeEl.textContent = g.mode;
    modeEl.className = 'tag ' + (g.mode === 'CO-OP' ? 'tag-coop' : 'tag-versus');
  }
  const styleEl = document.getElementById('detailStyle');
  if (styleEl) styleEl.textContent = g.styleLabel;
  const titleEl = document.getElementById('detailTitle');
  if (titleEl) titleEl.textContent = g.title;
  const descEl = document.getElementById('detailDesc');
  if (descEl) descEl.textContent = g.description;
  const perkEl = document.getElementById('detailDualPerk');
  if (perkEl) perkEl.textContent = g.dualPerk;

  const listEl = document.getElementById('detailControls');
  if (listEl) listEl.innerHTML = g.controls.map(formatControlLine).join('');

  if (ROLE === 'p1') {
    sync.send('hub_preview', {
      idx: app.selectedIdx,
      swappedMonitors: app.swappedMonitors,
    });
  }
}

function updateP2Preview(idx, swappedMonitors) {
  const g = GAMES[idx] || GAMES[0];
  app.swappedMonitors = !!swappedMonitors;
  const tag = document.getElementById('p2ScreenTitle');
  if (tag) {
    tag.textContent = app.swappedMonitors
      ? 'MONITOR 2 — PLAYER 1 DISPLAY (SWAPPED)'
      : 'MONITOR 2 — PLAYER 2 DISPLAY';
  }
  const hero = document.getElementById('p2HeroCard');
  if (hero) hero.style.borderColor = g.accent;
  const title = document.getElementById('p2GameTitle');
  if (title) title.textContent = `${g.icon}  ${g.title}`;
  const mode = document.getElementById('p2GameMode');
  if (mode) {
    mode.textContent = g.mode;
    mode.className = 'tag ' + (g.mode === 'CO-OP' ? 'tag-coop' : 'tag-versus');
  }
  const style = document.getElementById('p2GameStyle');
  if (style) style.textContent = g.styleLabel;
  const perk = document.getElementById('p2GamePerk');
  if (perk) perk.textContent = g.dualPerk;
  const list = document.getElementById('p2ControlsList');
  if (list) list.innerHTML = g.controls.map(formatControlLine).join('');
}

async function openP2Window() {
  audio.unlock();
  const btn = document.getElementById('openP2Btn');
  if (btn) btn.textContent = 'Opening P2...';

  // Prefer native Windows launcher endpoint (bypasses browser popup blockers & auto-snaps to Monitor 2!)
  try {
    const res = await fetch('/api/open-p2', { method: 'POST' });
    if (res.ok) {
      setTimeout(() => {
        sync.send('hub_preview', { idx: app.selectedIdx, swappedMonitors: app.swappedMonitors });
        if (btn && !sync.peerConnected) btn.textContent = 'Open P2 Screen';
      }, 2200);
      return;
    }
  } catch {
    // Fallback to browser window.open below
  }

  const url = `${window.location.origin}${window.location.pathname}?screen=p2`;
  app.p2Popup = window.open(url, 'CouchArcadeP2', 'width=1280,height=720');
  if (!app.p2Popup) {
    window.open(url, '_blank');
  }
  setTimeout(() => {
    sync.send('hub_preview', { idx: app.selectedIdx, swappedMonitors: app.swappedMonitors });
    if (btn && !sync.peerConnected) btn.textContent = 'Open P2 Screen';
  }, 1000);
}

function renderPauseMenu() {
  const list = document.getElementById('pauseMenuList');
  const title = document.getElementById('pauseGameTitle');
  if (title && app.activeGame) title.textContent = app.activeGame.title;
  if (!list) return;
  list.innerHTML = '';
  PAUSE_OPTIONS.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = 'pause-item' + (i === app.pauseIdx ? ' selected' : '');
    let label = opt.label;
    if (opt.id === 'mute') label = audio.muted ? 'Unmute Sound 🔇' : 'Mute Sound 🔊';
    if (opt.id === 'swapPads') label = `Swap Controllers (${input.swapped ? 'Swapped' : 'Default'})`;
    if (opt.id === 'swapMonitors') label = `Swap Monitors (${app.swappedMonitors ? 'P2 / P1' : 'P1 / P2'})`;
    btn.textContent = label;
    btn.addEventListener('mouseenter', () => {
      app.pauseIdx = i;
      renderPauseMenu();
    });
    btn.addEventListener('click', () => executePauseOption(opt.id));
    list.appendChild(btn);
  });
}

function setPaused(val) {
  app.paused = val;
  app.pauseIdx = 0;
  pauseOverlay.classList.toggle('hidden', !val);
  app.activeGame?.onPause?.(val);
  if (val) {
    renderPauseMenu();
    audio.play('menuBack');
  } else {
    audio.play('menuSelect');
  }
  sync.send('pause_state', { paused: val, gameTitle: app.activeGame?.title || '' });
}

function executePauseOption(id) {
  switch (id) {
    case 'resume':
      setPaused(false);
      break;
    case 'restart':
      setPaused(false);
      launchGame(app.selectedIdx);
      break;
    case 'swapPads':
      input.swapControllers();
      audio.play('menuSelect');
      renderPauseMenu();
      break;
    case 'swapMonitors':
      app.swappedMonitors = !app.swappedMonitors;
      audio.play('menuSelect');
      renderPauseMenu();
      sync.send('hub_preview', { idx: app.selectedIdx, swappedMonitors: app.swappedMonitors });
      break;
    case 'mute':
      audio.toggleMute();
      const muteBtn = document.getElementById('muteBtn');
      if (muteBtn) muteBtn.textContent = audio.muted ? '🔇' : '🔊';
      renderPauseMenu();
      break;
    case 'hub':
      returnToHub();
      break;
  }
}

function launchGame(idx) {
  app.activeGame?.cleanup?.();
  audio.unlock();
  audio.play('menuSelect');
  app.selectedIdx = idx;
  app.activeGame = GAMES[idx];
  app.mode = 'game';
  app.paused = false;
  app.resultsAt = null;
  pauseOverlay.classList.add('hidden');
  hubScreen.classList.add('hidden');
  canvas.classList.remove('hidden');
  resizeCanvas();

  app.gameState = app.activeGame.init({
    dualMonitor: sync.peerConnected,
  });

  sync.send('game_start', {
    gameId: app.activeGame.id,
    swappedMonitors: app.swappedMonitors,
  });
}

function returnToHub() {
  app.activeGame?.cleanup?.();
  audio.play('menuBack');
  app.mode = 'hub';
  app.paused = false;
  app.activeGame = null;
  app.gameState = null;
  pauseOverlay.classList.add('hidden');
  canvas.classList.add('hidden');
  if (ROLE === 'p1') {
    hubScreen.classList.remove('hidden');
    updateHubSelection();
  } else {
    p2HubScreen.classList.remove('hidden');
  }
  sync.send('game_exit', { idx: app.selectedIdx, swappedMonitors: app.swappedMonitors });
}

// ============================================================================
// UI EVENT BINDINGS
// ============================================================================
if (ROLE === 'p1') {
  hubScreen.classList.remove('hidden');
  p2HubScreen.classList.add('hidden');
  renderHubCards();

  document.getElementById('playSelectedBtn')?.addEventListener('click', () => launchGame(app.selectedIdx));
  document.getElementById('openP2Btn')?.addEventListener('click', openP2Window);
  document.getElementById('swapPadsBtn')?.addEventListener('click', () => {
    input.swapControllers();
    audio.play('menuMove');
  });
  document.getElementById('swapScreensBtn')?.addEventListener('click', () => {
    app.swappedMonitors = !app.swappedMonitors;
    audio.play('menuMove');
    sync.send('hub_preview', { idx: app.selectedIdx, swappedMonitors: app.swappedMonitors });
  });
  document.getElementById('muteBtn')?.addEventListener('click', (e) => {
    const m = audio.toggleMute();
    e.currentTarget.textContent = m ? '🔇' : '🔊';
  });
  document.getElementById('fsBtn')?.addEventListener('click', toggleFullscreen);
} else {
  hubScreen.classList.add('hidden');
  p2HubScreen.classList.remove('hidden');
  updateP2Preview(0, false);
  document.getElementById('p2FsBtn')?.addEventListener('click', toggleFullscreen);
}

// ============================================================================
// SYNC HANDLERS
// ============================================================================
sync.on('connection', (connected) => {
  if (ROLE === 'p1') {
    const badge = document.getElementById('monitorBadge');
    const btn = document.getElementById('openP2Btn');
    if (badge) {
      badge.className = 'pill ' + (connected ? 'pill-on' : 'pill-warn');
      badge.innerHTML = `<span class="dot"></span>${connected ? 'DUAL MONITOR LIVE' : '1 MONITOR'}`;
    }
    if (btn) btn.textContent = connected ? 'P2 Linked ✓' : 'Open P2 Screen';
    if (connected) {
      sync.send('hub_preview', { idx: app.selectedIdx, swappedMonitors: app.swappedMonitors });
      if (app.mode === 'game' && app.activeGame) {
        sync.send('game_start', {
          gameId: app.activeGame.id,
          swappedMonitors: app.swappedMonitors,
        });
      }
    }
  } else {
    const status = document.getElementById('p2LinkStatus');
    if (status) {
      status.className = 'pill ' + (connected ? 'pill-on' : 'pill-warn');
      status.innerHTML = `<span class="dot"></span>${connected ? 'LINKED TO P1 SCREEN' : 'WAITING FOR P1...'}`;
    }
  }
});

if (ROLE === 'p1') {
  sync.on('remote_input', (payload) => {
    input.receiveRemote(payload);
  });
} else {
  sync.on('hub_preview', ({ idx, swappedMonitors }) => {
    updateP2Preview(idx, swappedMonitors);
  });

  sync.on('game_start', ({ gameId, swappedMonitors }) => {
    const g = GAMES.find((x) => x.id === gameId);
    if (!g) return;
    app.activeGame = g;
    app.swappedMonitors = !!swappedMonitors;
    app.mode = 'game';
    app.paused = false;
    p2HubScreen.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    canvas.classList.remove('hidden');
    resizeCanvas();
  });

  sync.on('game_exit', ({ idx, swappedMonitors }) => {
    app.mode = 'hub';
    app.activeGame = null;
    app.p2Snapshot = null;
    canvas.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    p2HubScreen.classList.remove('hidden');
    updateP2Preview(idx || 0, swappedMonitors);
  });

  sync.on('frame_state', (payload) => {
    app.p2Snapshot = payload.state;
    app.swappedMonitors = !!payload.swappedMonitors;
    if (app.mode !== 'game' && payload.gameId) {
      const g = GAMES.find((x) => x.id === payload.gameId);
      if (g) {
        app.activeGame = g;
        app.mode = 'game';
        p2HubScreen.classList.add('hidden');
        canvas.classList.remove('hidden');
        resizeCanvas();
      }
    }
  });

  sync.on('pause_state', ({ paused, gameTitle }) => {
    app.paused = paused;
    if (paused) {
      const t = document.getElementById('pauseGameTitle');
      if (t) t.textContent = `${gameTitle} (Paused on P1)`;
      const list = document.getElementById('pauseMenuList');
      if (list) list.innerHTML = '<div style="color:#94a3b8;padding:12px;">Use either Xbox controller on the pause menu to Resume or Return to Hub.</div>';
    }
    pauseOverlay.classList.toggle('hidden', !paused);
  });
}

// ============================================================================
// STATUS BADGES UPDATE
// ============================================================================
function updatePadBadges() {
  if (ROLE !== 'p1') return;
  const p1 = input.get(0);
  const p2 = input.get(1);
  const b1 = document.getElementById('p1PadBadge');
  const b2 = document.getElementById('p2PadBadge');
  if (b1) {
    b1.className = 'pill ' + (p1.connected ? 'pill-p1' : 'pill-off');
    b1.innerHTML = `<span class="dot"></span>${p1.connected ? 'P1 XBOX' : 'P1 KEYBOARD'}`;
  }
  if (b2) {
    b2.className = 'pill ' + (p2.connected ? 'pill-p2' : 'pill-off');
    b2.innerHTML = `<span class="dot"></span>${p2.connected ? 'P2 XBOX' : 'P2 KEYBOARD'}`;
  }
}

// ============================================================================
// MAIN 60FPS LOOP
// ============================================================================
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (now - app.lastTime) / 1000));
  app.lastTime = now;
  app.frameCount++;

  const localRaw = input.poll();

  // P2 window continuously forwards its local gamepad/keyboard reads so focus NEVER drops controls
  if (ROLE === 'p2') {
    if (localRaw.focused || localRaw.gamepadCount > 0 || input.keys.size > 0) {
      sync.send('remote_input', localRaw);
    }

    if (app.mode === 'game' && app.activeGame && app.p2Snapshot) {
      const viewPlayer = app.swappedMonitors ? 0 : 1;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);
      app.activeGame.render(ctx, w, h, app.p2Snapshot, viewPlayer, true);
    }
    return;
  }

  // HOST (P1) LOGIC
  if (app.frameCount % 10 === 0) updatePadBadges();

  if (app.mode === 'hub') {
    const d0 = input.navDir(0);
    const d1 = input.navDir(1);
    const up = d0.up || d1.up;
    const down = d0.down || d1.down;
    const left = d0.left || d1.left;
    const right = d0.right || d1.right;

    let nextIdx = app.selectedIdx;
    const cols = 3;
    if (right) nextIdx = (app.selectedIdx + 1) % GAMES.length;
    else if (left) nextIdx = (app.selectedIdx - 1 + GAMES.length) % GAMES.length;
    else if (down) nextIdx = Math.min(GAMES.length - 1, app.selectedIdx + cols);
    else if (up) nextIdx = Math.max(0, app.selectedIdx - cols);

    if (nextIdx !== app.selectedIdx) {
      app.selectedIdx = nextIdx;
      audio.unlock();
      audio.play('menuMove');
      updateHubSelection();
    }

    if (input.anyJustPressed('a')) {
      launchGame(app.selectedIdx);
    } else if (input.anyJustPressed('y')) {
      openP2Window();
    } else if (input.anyJustPressed('view')) {
      input.swapControllers();
      audio.play('menuMove');
    }
    return;
  }

  // IN-GAME MODE
  if (input.anyJustPressed('menu') && !resultsHeld()) {
    setPaused(!app.paused);
  }

  if (app.paused) {
    const d0 = input.navDir(0);
    const d1 = input.navDir(1);
    if (d0.down || d1.down) {
      app.pauseIdx = (app.pauseIdx + 1) % PAUSE_OPTIONS.length;
      audio.play('menuMove');
      renderPauseMenu();
    } else if (d0.up || d1.up) {
      app.pauseIdx = (app.pauseIdx - 1 + PAUSE_OPTIONS.length) % PAUSE_OPTIONS.length;
      audio.play('menuMove');
      renderPauseMenu();
    } else if (input.anyJustPressed('a')) {
      executePauseOption(PAUSE_OPTIONS[app.pauseIdx].id);
    } else if (input.anyJustPressed('b')) {
      setPaused(false);
    }
  } else if (app.activeGame && app.gameState) {
    const dual = sync.peerConnected;
    const api = {
      audio,
      rumble: (pIdx, dur, weak, strong) => input.rumble(pIdx, dur, weak, strong),
      dualMonitor: dual,
      justPressed: (pIdx, btn) => !resultsHeld() && input.justPressed(pIdx, btn),
      returnToHub,
      restart: () => launchGame(app.selectedIdx),
    };

    app.activeGame.update(app.gameState, input.getAll(), dt, api);

    // Allow quick Rematch / Hub when a match ends
    if (app.gameState?.matchOver) {
      app.resultsAt ??= performance.now();
      if (resultsHeld()) {
        // Presses during the hold are dropped; a held button has to be let go and pressed again
      } else if (input.anyJustPressed('a')) {
        launchGame(app.selectedIdx);
        return;
      } else if (input.anyJustPressed('b')) {
        returnToHub();
        return;
      }
    }

    // Broadcast render snapshot to Monitor 2
    if (dual) {
      sync.send('frame_state', {
        gameId: app.activeGame.id,
        state: app.gameState,
        swappedMonitors: app.swappedMonitors,
      });
    }
  }

  // Render Host Screen (P1 view if dual monitor, or 'single' unified view if 1 monitor)
  if (app.activeGame && app.gameState) {
    const dual = sync.peerConnected;
    const viewPlayer = dual ? (app.swappedMonitors ? 1 : 0) : 'single';
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    app.activeGame.render(ctx, w, h, app.gameState, viewPlayer, dual);
  }
}

requestAnimationFrame(loop);
