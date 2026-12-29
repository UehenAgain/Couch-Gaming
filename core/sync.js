// core/sync.js — Zero-latency BroadcastChannel bridge for Dual-Monitor P1/P2 screens

const CHANNEL_NAME = 'couch-arcade-dual-v1';

export class DualMonitorSync {
  constructor(role) {
    this.role = role; // 'p1' (Host) | 'p2' (Companion)
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
    this.peerConnected = false;
    this.lastPeerSeen = 0;
    this.handlers = new Map();
    this.heartbeatTimer = null;

    if (this.channel) {
      this.channel.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || !msg.type) return;
        if (msg.from === this.role) return;

        this.lastPeerSeen = performance.now();
        if (!this.peerConnected) {
          this.peerConnected = true;
          this.emit('connection', true);
        }

        if (msg.type === 'ping') {
          this.send('pong', { ts: msg.ts });
          return;
        }
        if (msg.type === 'pong') return;

        this.emit(msg.type, msg.payload);
      };
    }

    this.heartbeatTimer = setInterval(() => {
      this.send('ping', { ts: Date.now() });
      if (this.peerConnected && performance.now() - this.lastPeerSeen > 2200) {
        this.peerConnected = false;
        this.emit('connection', false);
      }
    }, 550);

    window.addEventListener('beforeunload', () => {
      this.send('bye', {});
    });
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type)?.delete(fn);
  }

  emit(type, payload) {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const fn of set) fn(payload);
  }

  send(type, payload) {
    if (!this.channel) return;
    try {
      this.channel.postMessage({ from: this.role, type, payload });
    } catch {
      // Ignore transient serialization issues
    }
  }

  destroy() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.channel) this.channel.close();
  }
}
