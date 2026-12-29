// core/ui.js — Xbox controller button glyphs & shared canvas HUD drawing helpers

export function xboxBadge(btn) {
  const map = {
    A: '<span class="xb xb-a">A</span>',
    B: '<span class="xb xb-b">B</span>',
    X: '<span class="xb xb-x">X</span>',
    Y: '<span class="xb xb-y">Y</span>',
    LB: '<span class="xb xb-bumper">LB</span>',
    RB: '<span class="xb xb-bumper">RB</span>',
    LT: '<span class="xb xb-bumper">LT</span>',
    RT: '<span class="xb xb-bumper">RT</span>',
    LS: '<span class="xb xb-stick">LS</span>',
    RS: '<span class="xb xb-stick">RS</span>',
    MENU: '<span class="xb xb-menu">☰</span>',
    VIEW: '<span class="xb xb-menu">⧉</span>',
  };
  return map[btn] || `<span class="xb">${btn}</span>`;
}

export function drawRoundBanner(ctx, w, h, title, subtitle, accent = '#38bdf8') {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 7, 16, 0.72)';
  ctx.fillRect(0, h * 0.34, w, h * 0.32);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.34);
  ctx.lineTo(w, h * 0.34);
  ctx.moveTo(0, h * 0.66);
  ctx.lineTo(w, h * 0.66);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(Math.min(w, h) * 0.085)}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText(title, w / 2, h * 0.465);

  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.font = `700 ${Math.round(Math.min(w, h) * 0.032)}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(subtitle, w / 2, h * 0.565);
  }
  ctx.restore();
}

export function drawXboxHintBar(ctx, w, h, hints, bg = 'rgba(8, 12, 24, 0.72)') {
  ctx.save();
  const barH = 34;
  ctx.fillStyle = bg;
  ctx.fillRect(0, h - barH, w, barH);
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  const colors = { A: '#22c55e', B: '#ef4444', X: '#3b82f6', Y: '#eab308' };
  let totalW = 0;
  const items = hints.map((item) => {
    const labelW = ctx.measureText(item.label).width;
    const itemW = 24 + labelW + 22;
    totalW += itemW;
    return { ...item, itemW };
  });

  let x = (w - totalW) / 2;
  const cy = h - barH / 2;

  for (const it of items) {
    const col = colors[it.btn];
    if (col) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x + 10, cy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#081018';
      ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(it.btn, x + 10, cy + 0.5);
    } else {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(x - 2, cy - 9, 26, 18, 5);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(it.btn, x + 11, cy + 0.5);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(it.label, x + 28, cy + 0.5);
    x += it.itemW;
  }
  ctx.restore();
}

export function drawScreenBadge(ctx, w, playerLabel, color) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
  ctx.beginPath();
  ctx.roundRect(w - 134, 14, 120, 28, 14);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(w - 118, 28, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(playerLabel, w - 106, 28.5);
  ctx.restore();
}
