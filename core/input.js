// core/input.js — Focus-proof 4-Player Xbox Gamepad + Keyboard Input Manager with Rumble

const DEADZONE_L = 0.18;
const DEADZONE_R = 0.22;
const MAX_PLAYERS = 5;

function emptyPad() {
  return {
    lx: 0, ly: 0,
    rx: 0, ry: 0,
    lt: 0, rt: 0,
    a: false, b: false, x: false, y: false,
    lb: false, rb: false,
    view: false, menu: false,
    ls: false, rs: false,
    up: false, down: false, left: false, right: false,
    connected: false,
    name: '',
    source: 'none',
  };
}

function applyDeadzone(x, y, dz) {
  const mag = Math.hypot(x, y);
  if (mag < dz) return [0, 0];
  const scaled = Math.min(1, (mag - dz) / (1 - dz));
  return [(x / mag) * scaled, (y / mag) * scaled];
}

function padActivity(p) {
  if (!p) return 0;
  return (
    Math.abs(p.lx) + Math.abs(p.ly) + Math.abs(p.rx) + Math.abs(p.ry) +
    p.lt + p.rt +
    (p.a || p.b || p.x || p.y || p.lb || p.rb || p.menu || p.view || p.up || p.down || p.left || p.right ? 1 : 0)
  );
}

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.swapped = false;
    this.prev = Array.from({ length: MAX_PLAYERS }, emptyPad);
    this.curr = Array.from({ length: MAX_PLAYERS }, emptyPad);
    this.remote = null;
    this.remoteTs = 0;
    this.connectedCount = 0;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
  }

  swapControllers() {
    this.swapped = !this.swapped;
    // Buttons held during the swap change slots. Count them as already held in both slots,
    // so the press that triggered the swap is not read again as a fresh press.
    const [p, q] = this.curr;
    for (const key of Object.keys(p)) {
      if (key === 'connected') continue;
      if (typeof p[key] === 'boolean') p[key] = q[key] = p[key] || q[key];
      else if (typeof p[key] === 'number') p[key] = q[key] = Math.abs(p[key]) > Math.abs(q[key]) ? p[key] : q[key];
    }
    return this.swapped;
  }

  receiveRemote(payload) {
    if (!payload) return;
    this.remote = payload;
    this.remoteTs = performance.now();
  }

  // This window's gamepads in physical order plus its held keys. Swapping is left to the Host
  // (see resolvePads), so reads from both monitors always agree on who is who.
  readLocalRaw() {
    const rawPads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    const pads = Array.from({ length: MAX_PLAYERS }, emptyPad);

    for (let i = 0; i < Math.min(MAX_PLAYERS, rawPads.length); i++) {
      const gp = rawPads[i];
      const p = pads[i];
      const b = gp.buttons || [];
      const a = gp.axes || [];
      const [lx, ly] = applyDeadzone(a[0] || 0, a[1] || 0, DEADZONE_L);
      const [rx, ry] = applyDeadzone(a[2] || 0, a[3] || 0, DEADZONE_R);

      p.lx = lx;
      p.ly = ly;
      p.rx = rx;
      p.ry = ry;
      p.a = !!b[0]?.pressed;
      p.b = !!b[1]?.pressed;
      p.x = !!b[2]?.pressed;
      p.y = !!b[3]?.pressed;
      p.lb = !!b[4]?.pressed;
      p.rb = !!b[5]?.pressed;
      p.lt = b[6] ? b[6].value : 0;
      p.rt = b[7] ? b[7].value : 0;
      p.view = !!b[8]?.pressed;
      p.menu = !!b[9]?.pressed;
      p.ls = !!b[10]?.pressed;
      p.rs = !!b[11]?.pressed;
      p.up = !!b[12]?.pressed;
      p.down = !!b[13]?.pressed;
      p.left = !!b[14]?.pressed;
      p.right = !!b[15]?.pressed;
      p.connected = true;
      p.name = gp.id || 'Xbox Controller';
      p.source = 'gamepad';
    }

    return {
      pads,
      keys: [...this.keys],
      gamepadCount: rawPads.length,
      focused: document.hasFocus(),
    };
  }

  // Turn one window's raw reads into player slots: apply the swap, then merge the keyboard fallback
  resolvePads(raw) {
    const pads = raw.pads.map((p) => ({ ...p }));
    if (this.swapped) [pads[0], pads[1]] = [pads[1], pads[0]];
    const keys = new Set(raw.keys);
    this.mergeKeyboard(pads[0], 0, keys);
    this.mergeKeyboard(pads[1], 1, keys);
    return pads;
  }

  mergeKeyboard(p, playerIdx, k) {
    if (playerIdx === 0) {
      const kx = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
      const ky = (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0);
      if (kx !== 0 || ky !== 0) {
        const len = Math.hypot(kx, ky) || 1;
        p.lx = kx / len;
        p.ly = ky / len;
        if (k.has('KeyW')) p.up = true;
        if (k.has('KeyS')) p.down = true;
        if (k.has('KeyA')) p.left = true;
        if (k.has('KeyD')) p.right = true;
      }
      if (k.has('Space') || k.has('KeyF')) { p.a = true; p.rt = 1; }
      if (k.has('ShiftLeft') || k.has('KeyE')) { p.b = true; p.lb = true; }
      if (k.has('KeyQ')) p.x = true;
      if (k.has('KeyR')) { p.y = true; p.rb = true; }
      if (k.has('KeyC')) p.lt = 1;
      if (k.has('Escape')) p.menu = true;
      if (k.has('Tab')) p.view = true;
    } else if (playerIdx === 1) {
      const kx = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
      const ky = (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0);
      if (kx !== 0 || ky !== 0) {
        const len = Math.hypot(kx, ky) || 1;
        p.lx = kx / len;
        p.ly = ky / len;
        if (k.has('ArrowUp')) p.up = true;
        if (k.has('ArrowDown')) p.down = true;
        if (k.has('ArrowLeft')) p.left = true;
        if (k.has('ArrowRight')) p.right = true;
      }
      if (k.has('Enter') || k.has('Slash') || k.has('Numpad0')) { p.a = true; p.rt = 1; }
      if (k.has('ShiftRight') || k.has('Period')) { p.b = true; p.lb = true; }
      if (k.has('Quote') || k.has('Numpad1')) p.x = true;
      if (k.has('Semicolon') || k.has('Numpad2')) { p.y = true; p.rb = true; }
      if (k.has('Comma')) p.lt = 1;
      if (k.has('Backspace')) p.menu = true;
    }
  }

  poll() {
    this.prev = this.curr.map((p) => ({ ...p }));
    const local = this.readLocalRaw();
    const remoteFresh = this.remote && (performance.now() - this.remoteTs < 350);

    const localPads = this.resolvePads(local);
    let chosen = localPads;
    let count = local.gamepadCount;

    if (remoteFresh) {
      count = Math.max(count, this.remote.gamepadCount || 0);
      const remotePads = this.resolvePads(this.remote);
      chosen = localPads.map((lp, idx) => {
        const rp = remotePads[idx];
        const la = padActivity(lp);
        const ra = padActivity(rp);
        if (ra > la) return rp;
        if (!local.focused && this.remote.focused && ra >= la) return rp;
        if (!lp.connected && rp.connected) return rp;
        return lp;
      });
    }

    this.curr = chosen;
    this.connectedCount = count;
    return local;
  }

  get(playerIdx) {
    return this.curr[playerIdx] || emptyPad();
  }

  getAll() {
    return this.curr;
  }

  justPressed(playerIdx, btn) {
    return !!this.curr[playerIdx]?.[btn] && !this.prev[playerIdx]?.[btn];
  }

  anyJustPressed(btn) {
    for (let i = 0; i < MAX_PLAYERS; i++) {
      if (this.justPressed(i, btn)) return true;
    }
    return false;
  }

  navDir(playerIdx) {
    const c = this.curr[playerIdx] || emptyPad();
    const p = this.prev[playerIdx] || emptyPad();
    const up = (c.up || c.ly < -0.55) && !(p.up || p.ly < -0.55);
    const down = (c.down || c.ly > 0.55) && !(p.down || p.ly > 0.55);
    const left = (c.left || c.lx < -0.55) && !(p.left || p.lx < -0.55);
    const right = (c.right || c.lx > 0.55) && !(p.right || p.lx > 0.55);
    return { up, down, left, right };
  }

  rumble(playerIdx, duration = 120, weak = 0.4, strong = 0.5) {
    try {
      const rawPads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      const rawIdx = (this.swapped && playerIdx < 2) ? 1 - playerIdx : playerIdx;
      const gp = rawPads[rawIdx];
      if (gp?.vibrationActuator?.playEffect) {
        gp.vibrationActuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration,
          weakMagnitude: Math.min(1, Math.max(0, weak)),
          strongMagnitude: Math.min(1, Math.max(0, strong)),
        }).catch(() => {});
      }
    } catch {
      // Rumble not supported
    }
  }
}
