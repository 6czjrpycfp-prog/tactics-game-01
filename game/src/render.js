// ASHBANNER renderer: every pixel is drawn in code on one 1280x720 canvas —
// terrain, unit silhouettes per class, intent arrows, range overlays, the
// initiative strip, forecast panel, campaign map and result screen.

import { GRID_W, GRID_H, TERRAIN, ABILITIES, HEROES, ENEMIES, MISSIONS, UPGRADES, STATUS_INFO } from './data.js';
import { terrainAt, tileChar, unitAt, alive, currentUnit, reachableTiles, attackTiles, dist, gateTile } from './engine.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const BOARD = { x: 24, y: 108, tile: 56 };
export const PANEL = { x: 712, y: 108, w: 544, h: 504 };

const INK = '#f4ead8';
const DIM = '#c9b896';
const GOLD = '#ffd166';
const TEAL = '#2ec4b6';
const RUST = '#ff7b54';

export function tileCenter(x, y) {
  return { px: BOARD.x + x * BOARD.tile + BOARD.tile / 2, py: BOARD.y + y * BOARD.tile + BOARD.tile / 2 };
}
export function pixelToTile(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H ? { x, y } : null;
}

function hash2(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(24,20,32,0.92)', stroke = 'rgba(255,209,102,0.35)') {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
}

function text(ctx, str, x, y, size = 14, color = INK, align = 'left', weight = '600') {
  ctx.font = weight + ' ' + size + 'px Georgia, "Times New Roman", serif';
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, size = 13, color = DIM, lineH = 17, align = 'left') {
  ctx.font = '600 ' + size + 'px Georgia, serif';
  const words = String(str).split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, yy, size, color, align);
      line = word; yy += lineH;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, color, align);
  return yy + lineH;
}

function button(ctx, view, id, x, y, w, h, label, opts = {}) {
  const hover = view.mouse && view.mouse.x >= x && view.mouse.x <= x + w && view.mouse.y >= y && view.mouse.y <= y + h;
  rr(ctx, x, y, w, h, 9);
  ctx.fillStyle = opts.disabled ? 'rgba(60,56,70,0.85)' : opts.primary ? (hover ? '#e0a83c' : '#c98f2d') : hover ? 'rgba(88,72,110,0.95)' : 'rgba(46,40,64,0.95)';
  ctx.fill();
  ctx.strokeStyle = opts.primary ? GOLD : 'rgba(255,209,102,0.45)';
  ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 15, opts.disabled ? '#8d8577' : opts.primary ? '#2a1c08' : INK, 'center', '700');
  if (!opts.disabled) view.buttons.push({ id, x, y, w, h });
}

function backdrop(ctx, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0b2e3d');
  grad.addColorStop(0.55, '#123a4a');
  grad.addColorStop(1, '#081c2c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting embers.
  for (let i = 0; i < 70; i++) {
    const x = (hash2(i, 3) * VIEW_W + t * (6 + hash2(i, 5) * 14)) % VIEW_W;
    const y = (hash2(i, 7) * VIEW_H - t * (10 + hash2(i, 11) * 22)) % VIEW_H;
    ctx.fillStyle = 'rgba(255,' + (140 + Math.floor(hash2(i, 13) * 80)) + ',60,' + (0.25 + hash2(i, 17) * 0.5) + ')';
    ctx.beginPath();
    ctx.arc(x, y < 0 ? y + VIEW_H : y, 1 + hash2(i, 19) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const vig = ctx.createRadialGradient(640, 340, 380, 640, 360, 820);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// ---- terrain ----------------------------------------------------------
const TILE_COLORS = {
  '.': ['#4e7d8c', '#598b9b'], F: ['#2e7d4f', '#37965e'], H: ['#c2a15c', '#d4b36a'],
  '~': ['#1b7fa8', '#2298c4'], R: ['#8a93a6', '#9aa3b8'], E: ['#7a2410', '#8f2f14'],
  B: ['#a9743f', '#bc8449'], '#': ['#5a6478', '#68738a'], G: ['#b8860b', '#d9a514'],
};

function drawTile(ctx, state, x, y, t) {
  const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile, s = BOARD.tile;
  const ch = tileChar(state, x, y);
  const colors = TILE_COLORS[ch] || TILE_COLORS['.'];
  ctx.fillStyle = colors[(x + y) % 2];
  ctx.fillRect(px, py, s, s);
  const r1 = hash2(x, y, 1), r2 = hash2(x, y, 2), r3 = hash2(x, y, 3);
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, s, s); ctx.clip();
  if (ch === '.') {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + hash2(x, y, i + 4) * s, py + hash2(x, y, i + 9) * s, 5, 2);
    ctx.strokeStyle = 'rgba(190,170,130,0.25)';
    ctx.beginPath(); ctx.moveTo(px + 8 + r1 * 30, py + s - 8); ctx.lineTo(px + 14 + r1 * 30, py + s - 18); ctx.stroke();
  } else if (ch === 'F') {
    for (let i = 0; i < 3; i++) {
      const tx = px + 12 + hash2(x, y, i + 20) * 32, ty = py + 14 + hash2(x, y, i + 30) * 26;
      ctx.fillStyle = '#4a3220'; ctx.fillRect(tx - 2, ty + 8, 4, 10);
      ctx.fillStyle = i % 2 ? '#1f6f4a' : '#27875a';
      ctx.beginPath(); ctx.moveTo(tx, ty - 14); ctx.lineTo(tx - 11, ty + 10); ctx.lineTo(tx + 11, ty + 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,150,60,0.8)';
      ctx.beginPath(); ctx.arc(tx + 4, ty - 2, 2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ch === 'H') {
    ctx.strokeStyle = 'rgba(255,230,190,0.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + s / 2, py + s + 6, 14 + i * 11, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.fillStyle = GOLD; ctx.font = '700 13px Georgia, serif'; ctx.textAlign = 'right';
    ctx.fillText('▲', px + s - 5, py + 12);
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(160,225,255,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 12 + i * 16 + Math.sin(t * 2 + x + i) * 2;
      ctx.beginPath();
      for (let wx = 0; wx <= s; wx += 8) ctx.lineTo(px + wx, wy + Math.sin(wx / 7 + t * 3 + y) * 2.5);
      ctx.stroke();
    }
  } else if (ch === 'R') {
    ctx.fillStyle = '#8d8574';
    ctx.fillRect(px + 8, py + 10, 7, 34); ctx.fillRect(px + s - 15, py + 16, 7, 28);
    ctx.fillRect(px + 5, py + 6, 13, 5); ctx.fillRect(px + s - 18, py + 12, 13, 5);
    ctx.fillStyle = 'rgba(149,213,178,0.85)';
    ctx.font = '700 14px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('✚', px + s / 2, py + s / 2 + 2);
  } else if (ch === 'E') {
    const glow = 0.65 + Math.sin(t * 4 + x * 2 + y) * 0.3;
    ctx.strokeStyle = 'rgba(255,' + Math.floor(90 + glow * 90) + ',20,' + glow + ')';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 14 + r1 * 20);
    ctx.lineTo(px + 20, py + 24 + r2 * 12);
    ctx.lineTo(px + 34, py + 16 + r3 * 16);
    ctx.lineTo(px + s - 4, py + 30 + r1 * 14);
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(px + 20, py + 26); ctx.lineTo(px + 26, py + s - 6); ctx.stroke();
    ctx.fillStyle = 'rgba(255,170,40,0.9)';
    ctx.beginPath(); ctx.arc(px + 20, py + 25, 3, 0, Math.PI * 2); ctx.fill();
  } else if (ch === 'B') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px, py + 6 + i * 14, s, 2.5);
    ctx.fillStyle = '#5d4326';
    ctx.fillRect(px + 3, py, 4, s); ctx.fillRect(px + s - 7, py, 4, s);
  } else if (ch === '#') {
    ctx.fillStyle = '#55525f';
    ctx.fillRect(px + 3, py + 6, s - 6, s - 10);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + 3, py + 6 + i * 12); ctx.lineTo(px + s - 3, py + 6 + i * 12); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(px + s / 2, py + 6); ctx.lineTo(px + s / 2, py + s - 4); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(px + 3, py + 6, s - 6, 5);
  } else if (ch === 'G') {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.strokeRect(px + 5, py + 5, s - 10, s - 10);
    ctx.fillStyle = GOLD; ctx.font = '700 22px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('⚑', px + s / 2, py + s / 2 + 1);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(10,8,16,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
}

// ---- units ------------------------------------------------------------
function drawUnitFigure(ctx, u, cx, cy, scale = 1, t = 0) {
  const s = scale;
  const bob = Math.sin(t * 3 + u.id * 1.7) * 1.2 * s;
  cy += bob;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  // Shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 17, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? TEAL : RUST;
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(0, 16, 16, 6, 0, 0, Math.PI * 2); ctx.stroke();
  const body = u.color, accent = u.accent || GOLD;
  const cloak = () => {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(11, 15); ctx.lineTo(-11, 15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(11, 15); ctx.lineTo(0, 15); ctx.closePath(); ctx.fill();
  };
  const head = (skin = '#f2c99a') => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, -17, 7, 0, Math.PI * 2); ctx.fill();
  };
  switch (u.kind) {
    case 'mira': { // Banneret: tall banner pole with teal flag
      cloak(); head();
      ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(10, 16); ctx.lineTo(10, -30); ctx.stroke();
      ctx.fillStyle = TEAL;
      ctx.beginPath(); ctx.moveTo(10, -30); ctx.lineTo(27, -25 + Math.sin(t * 5) * 2); ctx.lineTo(10, -18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = GOLD; ctx.font = '700 10px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('✦', 16, -23);
      break;
    }
    case 'fen': { // Archer: hood + bow arc
      cloak(); head('#e8b98a');
      ctx.fillStyle = '#1f6f4a';
      ctx.beginPath(); ctx.arc(0, -18, 8.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(13, -4, 15, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2;
      const bx = 13 + Math.cos(1.25) * 15, by = Math.sin(1.25) * 15;
      ctx.beginPath(); ctx.moveTo(bx, -4 - by); ctx.lineTo(bx, -4 + by); ctx.stroke();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(24, -4); ctx.stroke();
      break;
    }
    case 'sella': { // Tide Caller: wave staff
      cloak(); head();
      ctx.strokeStyle = '#7a5c38'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-12, 16); ctx.lineTo(-12, -24); ctx.stroke();
      ctx.strokeStyle = '#4cc9f0'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(-12, -27, 7, Math.PI * 0.2, Math.PI * 1.7); ctx.stroke();
      ctx.fillStyle = '#caf0f8';
      ctx.beginPath(); ctx.arc(-12, -27, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'bram': { // Stone Warden: huge shield
      ctx.fillStyle = '#6d6875';
      ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(15, -10); ctx.lineTo(13, 16); ctx.lineTo(-13, 16); ctx.lineTo(-15, -10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = body;
      rr(ctx, -12, -14, 24, 27, 5); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; rr(ctx, -12, -14, 24, 27, 5); ctx.stroke();
      ctx.fillStyle = GOLD; ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('⛨', 0, 1);
      head('#d9a066');
      ctx.fillStyle = '#55525f'; ctx.fillRect(-8, -26, 16, 6);
      break;
    }
    case 'kael': { // Gale Duelist: twin curved blades, scarf
      cloak(); head('#f2c99a');
      ctx.strokeStyle = '#e0aaff'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(-6, -12); ctx.quadraticCurveTo(-20, -8 + Math.sin(t * 6) * 3, -24, 2); ctx.stroke();
      ctx.strokeStyle = '#e9ecef'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(8, -2); ctx.quadraticCurveTo(20, -12, 24, -22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(-19, 4, -23, -4); ctx.stroke();
      break;
    }
    case 'piri': { // Spark Alchemist: flask + goggles
      cloak(); head('#f7d7a0');
      ctx.fillStyle = '#fb8500';
      ctx.beginPath(); ctx.arc(13, 2, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(10, -12, 6, 7);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(11, 0, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(-4, -18, 4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(5, -18, 4, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case 'pilgrim': {
      cloak(); head('#e8c39a');
      ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(11, 16); ctx.lineTo(13, -14); ctx.stroke();
      ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(13, -17, 4.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'wolf': { // quadruped
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(0, 4, 17, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(15, -4, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(10, -10); ctx.lineTo(13, -19); ctx.lineTo(17, -11); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = body; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-15, 2); ctx.quadraticCurveTo(-24, -6, -22, -14); ctx.stroke();
      ctx.lineWidth = 3.4;
      for (const lx of [-10, -4, 7, 12]) { ctx.beginPath(); ctx.moveTo(lx, 10); ctx.lineTo(lx, 17); ctx.stroke(); }
      ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(18, -5, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,120,30,0.85)';
      ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(0, -14); ctx.lineTo(5, -4); ctx.closePath(); ctx.fill();
      break;
    }
    case 'brute': {
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(17, -8); ctx.lineTo(15, 16); ctx.lineTo(-15, 16); ctx.lineTo(-17, -8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(17, -8); ctx.lineTo(15, 16); ctx.lineTo(0, 16); ctx.closePath(); ctx.fill();
      head('#c98a5a');
      ctx.fillStyle = '#3c3a46';
      ctx.beginPath(); ctx.moveTo(-14, -14); ctx.lineTo(-22, -24); ctx.lineTo(-8, -20); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(14, -14); ctx.lineTo(22, -24); ctx.lineTo(8, -20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5400'; ctx.font = '700 14px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('♜', 0, 4);
      break;
    }
    case 'wraith': {
      ctx.fillStyle = 'rgba(206,212,218,0.88)';
      ctx.beginPath();
      ctx.moveTo(0, -22); ctx.quadraticCurveTo(14, -18, 12, 4);
      ctx.lineTo(7, 16); ctx.lineTo(2, 8); ctx.lineTo(-3, 16); ctx.lineTo(-8, 8); ctx.lineTo(-12, 14);
      ctx.quadraticCurveTo(-14, -18, 0, -22); ctx.fill();
      ctx.fillStyle = '#212529';
      ctx.beginPath(); ctx.arc(-4.5, -12, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4.5, -12, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#90e0ef'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-14, -2); ctx.lineTo(-20, 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, -2); ctx.lineTo(20, 6); ctx.stroke();
      break;
    }
    case 'cinderKing': {
      ctx.fillStyle = '#5c1a06';
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(19, 17); ctx.lineTo(-19, 17); ctx.closePath(); ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(13, 17); ctx.lineTo(-13, 17); ctx.closePath(); ctx.fill();
      head('#e0a370');
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(-11, -24); ctx.lineTo(-11, -34); ctx.lineTo(-5, -27); ctx.lineTo(0, -37);
      ctx.lineTo(5, -27); ctx.lineTo(11, -34); ctx.lineTo(11, -24); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ff5400'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(16, 17); ctx.lineTo(16, -26); ctx.stroke();
      ctx.fillStyle = '#ffb703';
      ctx.beginPath(); ctx.arc(16, -30, 6 + Math.sin(t * 6) * 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3b0'; ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('♚', 0, 2);
      break;
    }
    default: { // raider / crossbow / hexer / sapper
      cloak(); head('#d9a066');
      ctx.fillStyle = accent; ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText(u.glyph, 0, 3);
      if (u.kind === 'crossbow') {
        ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(4, -6); ctx.lineTo(22, -6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(18, -15); ctx.lineTo(18, 3); ctx.stroke();
      } else if (u.kind === 'sapper') {
        ctx.fillStyle = '#212529';
        ctx.beginPath(); ctx.arc(13, 6, 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(13, -2); ctx.quadraticCurveTo(18, -9, 22, -8); ctx.stroke();
        ctx.fillStyle = '#ff7b00'; ctx.beginPath(); ctx.arc(22, -8, 2.4, 0, Math.PI * 2); ctx.fill();
      } else if (u.kind === 'hexer') {
        ctx.fillStyle = '#3c2a56';
        ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(11, -16); ctx.lineTo(-11, -16); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e0aaff'; ctx.font = '700 13px Georgia, serif';
        ctx.fillText('☾', 0, -19);
      } else {
        ctx.strokeStyle = '#ced4da'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(21, -14); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawUnit(ctx, state, u, view, t) {
  const { px, py } = tileCenter(u.x, u.y);
  const active = currentUnit(state);
  const isActive = active && active.id === u.id;
  const isSelected = view.selectedId === u.id;
  if (isActive || isSelected) {
    ctx.strokeStyle = isActive ? GOLD : '#ffffff';
    ctx.lineWidth = 3;
    const pulse = 2 + Math.sin(t * 5) * 1.5;
    rr(ctx, BOARD.x + u.x * BOARD.tile + 3 - pulse / 2, BOARD.y + u.y * BOARD.tile + 3 - pulse / 2, BOARD.tile - 6 + pulse, BOARD.tile - 6 + pulse, 8);
    ctx.stroke();
  }
  drawUnitFigure(ctx, u, px, py + 2, u.boss ? 1.38 : u.kind === 'brute' ? 1.3 : 1.22, t);
  // HP bar + shield segment.
  const bw = 50, bx = px - bw / 2, by = BOARD.y + u.y * BOARD.tile + 3;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; rr(ctx, bx - 1, by - 1, bw + 2, 8, 3); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = u.side === 'hero' ? (frac > 0.35 ? '#51cf66' : '#ff6b6b') : (frac > 0.35 ? '#ff8787' : '#c92a2a');
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 6, 3); ctx.fill(); }
  if (u.shield > 0) {
    ctx.fillStyle = '#a5d8ff';
    rr(ctx, bx, by, Math.min(bw, bw * (u.shield / u.maxHp)), 3, 2); ctx.fill();
  }
  text(ctx, u.hp + '', px, by + 3.5, 9, '#ffffff', 'center', '700');
  // Status pips.
  const statuses = Object.keys(u.status).filter((k) => u.status[k] > 0);
  statuses.forEach((k, i) => {
    const info = STATUS_INFO[k];
    if (!info) return;
    const sx = px - 18 + i * 13, sy = BOARD.y + u.y * BOARD.tile + BOARD.tile - 9;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.beginPath(); ctx.arc(sx, sy, 6.5, 0, Math.PI * 2); ctx.fill();
    text(ctx, info.icon, sx, sy + 0.5, 10, info.color, 'center', '700');
  });
  if (u.shield > 0) text(ctx, '⛨' + u.shield, px + 19, BOARD.y + u.y * BOARD.tile + BOARD.tile - 9, 10, '#a5d8ff', 'center', '700');
  // Name plate.
  const short = u.boss ? 'CINDER KING' : u.name.split(' ').pop();
  ctx.font = '700 10px Georgia, serif';
  const nw = ctx.measureText(short).width + 8;
  ctx.fillStyle = 'rgba(10,8,16,0.72)';
  rr(ctx, px - nw / 2, BOARD.y + (u.y + 1) * BOARD.tile - 12, nw, 11, 4); ctx.fill();
  text(ctx, short, px, BOARD.y + (u.y + 1) * BOARD.tile - 6.5, 10, u.side === 'hero' ? '#b2f2e8' : '#ffc9b8', 'center', '700');
}

// ---- battle -----------------------------------------------------------
function drawIntentArrows(ctx, state, t) {
  for (const u of alive(state, 'enemy')) {
    if (!u.intent || u.intent.label === 'STAGGERED' || u.intent.label === 'FLEEING') continue;
    const from = tileCenter(u.x, u.y);
    const to = tileCenter(u.intent.x, u.intent.y);
    if (from.px === to.px && from.py === to.py) continue;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,80,60,0.75)';
    ctx.fillStyle = 'rgba(255,80,60,0.9)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -t * 26;
    const mx = (from.px + to.px) / 2, my = Math.min(from.py, to.py) - 26;
    ctx.beginPath();
    ctx.moveTo(from.px, from.py - 14);
    ctx.quadraticCurveTo(mx, my, to.px, to.py - 10);
    ctx.stroke();
    ctx.setLineDash([]);
    const ang = Math.atan2(to.py - 10 - my, to.px - mx);
    ctx.beginPath();
    ctx.moveTo(to.px, to.py - 10);
    ctx.lineTo(to.px - Math.cos(ang - 0.45) * 11, to.py - 10 - Math.sin(ang - 0.45) * 11);
    ctx.lineTo(to.px - Math.cos(ang + 0.45) * 11, to.py - 10 - Math.sin(ang + 0.45) * 11);
    ctx.closePath(); ctx.fill();
    // Target tile marker.
    ctx.strokeStyle = 'rgba(255,80,60,0.9)';
    ctx.lineWidth = 2.4;
    const tx = BOARD.x + u.intent.x * BOARD.tile, ty = BOARD.y + u.intent.y * BOARD.tile;
    const c = 11;
    for (const [cx, cy, dx, dy] of [[tx, ty, 1, 1], [tx + BOARD.tile, ty, -1, 1], [tx, ty + BOARD.tile, 1, -1], [tx + BOARD.tile, ty + BOARD.tile, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * c); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawIntentLabels(ctx, state) {
  for (const u of alive(state, 'enemy')) {
    if (!u.intent) continue;
    const { px } = tileCenter(u.x, u.y);
    const label = u.intent.label;
    ctx.font = '700 9px Georgia, serif';
    const w = ctx.measureText(label).width + 10;
    const ly = BOARD.y + u.y * BOARD.tile - 8;
    ctx.fillStyle = label === 'STAGGERED' ? 'rgba(120,90,10,0.92)' : 'rgba(90,22,16,0.92)';
    rr(ctx, px - w / 2, ly - 7, w, 13, 6); ctx.fill();
    text(ctx, label, px, ly, 9, label === 'STAGGERED' ? '#ffe66d' : '#ffd8cc', 'center', '700');
  }
}

function drawOverlays(ctx, state, view, t) {
  const active = currentUnit(state);
  const sel = state.units.find((u) => u.id === view.selectedId) || active;
  if (!sel || sel.hp <= 0 || state.over) return;
  const showFor = view.mode === 'inspect' ? sel : active;
  if (!showFor || showFor.side !== 'hero') return;
  if (!showFor.moved && view.mode !== 'ability') {
    const reach = reachableTiles(state, showFor);
    for (const tile of reach.values()) {
      if (tile.x === showFor.x && tile.y === showFor.y) continue;
      ctx.fillStyle = 'rgba(64,156,255,0.25)';
      ctx.fillRect(BOARD.x + tile.x * BOARD.tile + 2, BOARD.y + tile.y * BOARD.tile + 2, BOARD.tile - 4, BOARD.tile - 4);
      ctx.strokeStyle = 'rgba(140,200,255,0.65)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(BOARD.x + tile.x * BOARD.tile + 2.5, BOARD.y + tile.y * BOARD.tile + 2.5, BOARD.tile - 5, BOARD.tile - 5);
    }
  }
  if (!showFor.acted) {
    const ab = view.abilityId ? ABILITIES[view.abilityId] : null;
    const range = ab ? (ab.range || showFor.range) : showFor.range;
    for (const tile of attackTiles(state, showFor, range)) {
      const occ = unitAt(state, tile.x, tile.y);
      const relevant = ab && (ab.kind === 'heal' || ab.kind === 'swap')
        ? occ && (ab.kind === 'swap' || occ.side === 'hero')
        : occ && occ.side === 'enemy';
      ctx.fillStyle = relevant ? 'rgba(255,60,50,0.42)' : 'rgba(255,90,70,0.16)';
      ctx.fillRect(BOARD.x + tile.x * BOARD.tile + 2, BOARD.y + tile.y * BOARD.tile + 2, BOARD.tile - 4, BOARD.tile - 4);
      if (relevant) {
        ctx.strokeStyle = 'rgba(255,120,100,0.95)';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(BOARD.x + tile.x * BOARD.tile + 3, BOARD.y + tile.y * BOARD.tile + 3, BOARD.tile - 6, BOARD.tile - 6);
      }
    }
  }
  // Ability area preview (blast 3x3 / volley line).
  if (view.abilityId && view.hover) {
    const ab = ABILITIES[view.abilityId];
    if (ab && ab.kind === 'blast') {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = view.hover.x + dx, y = view.hover.y + dy;
        if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) continue;
        ctx.fillStyle = 'rgba(255,150,30,0.5)';
        ctx.fillRect(BOARD.x + x * BOARD.tile + 1, BOARD.y + y * BOARD.tile + 1, BOARD.tile - 2, BOARD.tile - 2);
        ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2;
        ctx.strokeRect(BOARD.x + x * BOARD.tile + 2, BOARD.y + y * BOARD.tile + 2, BOARD.tile - 4, BOARD.tile - 4);
      }
    } else if (ab && ab.kind === 'volley') {
      const dx = Math.sign(view.hover.x - showFor.x), dy = Math.sign(view.hover.y - showFor.y);
      if ((dx || dy) && !(dx && dy)) {
        for (let i = 1; i <= ab.range; i++) {
          const x = showFor.x + dx * i, y = showFor.y + dy * i;
          if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) break;
          ctx.fillStyle = 'rgba(255,150,30,0.45)';
          ctx.fillRect(BOARD.x + x * BOARD.tile + 2, BOARD.y + y * BOARD.tile + 2, BOARD.tile - 4, BOARD.tile - 4);
        }
      }
    } else if (ab && ab.kind === 'chain' && view.hover) {
      const target = unitAt(state, view.hover.x, view.hover.y);
      if (target && target.side === 'enemy') {
        ctx.strokeStyle = '#ffe66d'; ctx.lineWidth = 2.6;
        let from = tileCenter(showFor.x, showFor.y);
        let cur = target; const seen = new Set();
        for (let jump = 0; jump <= ab.jumps && cur; jump++) {
          seen.add(cur.id);
          const to = tileCenter(cur.x, cur.y);
          ctx.beginPath(); ctx.moveTo(from.px, from.py - 12);
          ctx.lineTo((from.px + to.px) / 2 + 8, (from.py + to.py) / 2 - 22);
          ctx.lineTo(to.px, to.py - 12); ctx.stroke();
          from = to;
          cur = alive(state, 'enemy').filter((e) => !seen.has(e.id) && dist(e, cur) <= 2)
            .sort((a, b) => dist(a, cur) - dist(b, cur))[0] || null;
        }
      }
    }
  }
  // Path preview to hovered move tile.
  if (view.hover && !showFor.moved && view.mode !== 'ability') {
    const reach = reachableTiles(state, showFor);
    let node = reach.get(view.hover.x + ',' + view.hover.y);
    if (node && (node.x !== showFor.x || node.y !== showFor.y)) {
      const path = [];
      while (node) { path.unshift(node); node = node.from ? reach.get(node.from) : null; }
      ctx.fillStyle = '#ffffff';
      for (const p of path.slice(1)) {
        const c = tileCenter(p.x, p.y);
        ctx.beginPath(); ctx.arc(c.px, c.py, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(30,90,180,0.9)'; ctx.lineWidth = 1.6; ctx.stroke();
      }
      const end = tileCenter(view.hover.x, view.hover.y);
      text(ctx, 'MOVE', end.px, end.py - 20, 11, '#ffffff', 'center', '700');
    }
  }
}

function drawPushGhost(ctx, view) {
  if (view.forecast && view.forecast.push && view.forecast.push.moved) {
    const p = view.forecast.push;
    const c = tileCenter(p.x, p.y);
    ctx.strokeStyle = '#ffe66d'; ctx.lineWidth = 3;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(BOARD.x + p.x * BOARD.tile + 5, BOARD.y + p.y * BOARD.tile + 5, BOARD.tile - 10, BOARD.tile - 10);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(10,8,16,0.82)';
    rr(ctx, c.px - 42, c.py + 30, 84, 16, 5); ctx.fill();
    text(ctx, 'SHOVED HERE', c.px, c.py + 38, 10.5, '#ffe66d', 'center', '700');
  }
}

function drawBannerObject(ctx, state, t) {
  if (!state.banner) return;
  const { px, py } = tileCenter(state.banner.x, state.banner.y);
  ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(px, py + 22); ctx.lineTo(px, py - 34); ctx.stroke();
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.moveTo(px, py - 34);
  ctx.lineTo(px + 34, py - 27 + Math.sin(t * 5) * 3);
  ctx.lineTo(px, py - 17);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = GOLD; ctx.font = '700 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('✦', px + 13, py - 25);
  const bw = 48;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; rr(ctx, px - bw / 2 - 1, py + 24, bw + 2, 9, 3); ctx.fill();
  ctx.fillStyle = GOLD;
  rr(ctx, px - bw / 2, py + 25, bw * Math.max(0, state.banner.hp / state.banner.maxHp), 7, 3); ctx.fill();
  text(ctx, 'BANNER ' + Math.max(0, state.banner.hp), px, py + 28.5, 9, '#2a1c08', 'center', '700');
}

function drawBombs(ctx, state, t) {
  for (const bomb of state.bombs) {
    const { px, py } = tileCenter(bomb.x, bomb.y);
    ctx.strokeStyle = 'rgba(255,150,30,' + (0.4 + Math.sin(t * 7) * 0.25) + ')';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([9, 7]);
    ctx.strokeRect(BOARD.x + (bomb.x - 1) * BOARD.tile + 3, BOARD.y + (bomb.y - 1) * BOARD.tile + 3, BOARD.tile * 3 - 6, BOARD.tile * 3 - 6);
    ctx.setLineDash([]);
    ctx.fillStyle = '#212529';
    ctx.beginPath(); ctx.arc(px + 16, py + 14, 10, 0, Math.PI * 2); ctx.fill();
    text(ctx, '💣', px + 16, py + 14, 14, '#fff', 'center');
  }
}

function drawTurnStrip(ctx, state, view, t) {
  panel(ctx, 24, 58, 1232, 42, 'rgba(20,16,30,0.9)');
  text(ctx, 'TURN ORDER', 40, 79, 12, GOLD, 'left', '700');
  text(ctx, 'speed →', 40, 93, 10, DIM, 'left');
  const order = state.order
    .map((id) => state.units.find((u) => u.id === id))
    .filter(Boolean);
  const active = currentUnit(state);
  let x = 140;
  order.forEach((u, i) => {
    const isActive = active && u.id === active.id;
    const done = i < state.turnIdx;
    const cx = x + 26, cy = 79;
    if (isActive) {
      ctx.fillStyle = 'rgba(255,209,102,0.25)';
      rr(ctx, x, 62, 52, 34, 9); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2; rr(ctx, x, 62, 52, 34, 9); ctx.stroke();
    }
    ctx.globalAlpha = u.hp <= 0 ? 0.25 : done ? 0.45 : 1;
    ctx.fillStyle = u.color;
    ctx.beginPath(); ctx.arc(cx - 8, cy, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = u.side === 'hero' ? TEAL : RUST; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx - 8, cy, 13, 0, Math.PI * 2); ctx.stroke();
    text(ctx, u.glyph, cx - 8, cy + 1, 14, '#ffffff', 'center', '700');
    text(ctx, u.hp > 0 ? u.hp + '' : '✝', cx + 13, cy - 6, 11, u.hp > 0 ? INK : '#ff6b6b', 'center', '700');
    text(ctx, 'sp' + u.speed, cx + 13, cy + 8, 9, DIM, 'center');
    ctx.globalAlpha = 1;
    if (i < order.length - 1) text(ctx, '›', x + 55, cy, 15, DIM, 'center');
    x += 62;
    if (x > 1180) return;
  });
}

function statChip(ctx, x, y, label, value, color = INK) {
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  rr(ctx, x, y, 78, 34, 7); ctx.fill();
  text(ctx, label, x + 39, y + 10, 9.5, DIM, 'center', '700');
  text(ctx, value, x + 39, y + 24, 15, color, 'center', '700');
}

function drawSidePanel(ctx, state, view, t) {
  const { x, y, w } = PANEL;
  panel(ctx, x, y, w, PANEL.h);
  const active = currentUnit(state);
  const sel = state.units.find((u) => u.id === view.selectedId) || active;
  let cy = y + 14;
  if (sel) {
    // Portrait + identity.
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    rr(ctx, x + 14, cy, 92, 92, 12); ctx.fill();
    ctx.strokeStyle = sel.side === 'hero' ? TEAL : RUST; ctx.lineWidth = 2;
    rr(ctx, x + 14, cy, 92, 92, 12); ctx.stroke();
    drawUnitFigure(ctx, sel, x + 60, cy + 52, 1.55, t);
    const title = sel.side === 'hero' ? sel.name + ' · ' + sel.title : sel.name;
    text(ctx, title, x + 120, cy + 16, sel.boss ? 21 : 23, sel.side === 'hero' ? '#b2f2e8' : '#ffc9b8', 'left', '700');
    const terr = terrainAt(state, sel.x, sel.y);
    const where = terr.name + (terr.high ? ' ▲ +1 dmg, +range feel' : '') + (terr.cover ? ' · cover vs ranged ' + terr.cover : '') + (terr.heal ? ' · heals 2' : '') + (terr.hazard ? ' · HAZARD ' + terr.hazard : '');
    text(ctx, 'Standing on: ' + where, x + 120, cy + 40, 13.5, DIM);
    const statuses = Object.keys(sel.status).filter((k) => sel.status[k] > 0)
      .map((k) => STATUS_INFO[k].icon + ' ' + STATUS_INFO[k].name + ' ' + sel.status[k]).join('   ');
    text(ctx, statuses || (sel.intent ? 'Intent: ' + sel.intent.label : sel.side === 'hero' ? (active && active.id === sel.id ? '★ Your move — blue = move, red = strike' : 'Waiting in the turn order') : ''), x + 120, cy + 60, 13.5, statuses ? '#ffe66d' : GOLD);
    // HP bar.
    const bw = w - 134;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, x + 120, cy + 74, bw, 14, 5); ctx.fill();
    ctx.fillStyle = sel.side === 'hero' ? '#51cf66' : '#ff8787';
    if (sel.hp > 0) { rr(ctx, x + 120, cy + 74, bw * Math.max(0, sel.hp / sel.maxHp), 14, 5); ctx.fill(); }
    if (sel.shield > 0) { ctx.fillStyle = '#a5d8ff'; rr(ctx, x + 120, cy + 74, Math.min(bw, bw * sel.shield / sel.maxHp), 6, 3); ctx.fill(); }
    text(ctx, 'HP ' + Math.max(0, sel.hp) + ' / ' + sel.maxHp + (sel.shield ? '   ⛨ ' + sel.shield : ''), x + 120 + bw / 2, cy + 81, 12, '#10131c', 'center', '700');
    cy += 104;
    const chips = [
      ['ATK', sel.atk + (sel.rallyAtk ? '+' + sel.rallyAtk : '')],
      ['MOVE', sel.move + (sel.rallyMove ? '+' + sel.rallyMove : '')],
      ['RANGE', sel.range],
      ['SPEED', sel.speed],
      ['SHOVE', sel.push ? sel.push + ' tile' + (sel.push > 1 ? 's' : '') : '—'],
      ['SIDE', sel.side === 'hero' ? 'BANNER' : 'ASH'],
    ];
    chips.forEach(([label, value], i) => statChip(ctx, x + 14 + i * 86, cy, label, String(value), i === 4 && sel.push ? '#ffe66d' : INK));
    cy += 44;
  }
  // Ability buttons for the active hero.
  if (active && active.side === 'hero' && !state.over) {
    text(ctx, active.acted ? 'Action spent — move or End Turn' : 'Choose: strike (click red foe) or an ability', x + 14, cy + 8, 13, GOLD, 'left', '700');
    cy += 20;
    active.abilities.forEach((id, i) => {
      const ab = ABILITIES[id];
      const cd = active.cds[id] || 0;
      const bx = x + 14 + i * 262;
      const selected = view.abilityId === id;
      rr(ctx, bx, cy, 254, 52, 10);
      ctx.fillStyle = selected ? 'rgba(255,183,3,0.3)' : 'rgba(255,255,255,0.07)';
      ctx.fill();
      ctx.strokeStyle = selected ? GOLD : 'rgba(255,209,102,0.4)';
      ctx.lineWidth = selected ? 2.6 : 1.4; ctx.stroke();
      text(ctx, ab.icon + '  ' + ab.name + (cd ? '  (cd ' + cd + ')' : ''), bx + 12, cy + 15, 16, cd ? '#8d8577' : INK, 'left', '700');
      text(ctx, (i + 1) + '', bx + 240, cy + 15, 12, DIM, 'center', '700');
      wrap(ctx, ab.desc, bx + 12, cy + 36, 232, 11.5, DIM, 14);
      if (!cd && !active.acted) view.buttons.push({ id: 'ability:' + id, x: bx, y: cy, w: 254, h: 52 });
    });
    cy += 60;
    button(ctx, view, 'wait', x + 14, cy, 160, 38, 'Wait  (Space)', { size: 14 });
    button(ctx, view, 'undo', x + 186, cy, 160, 38, 'Undo move  (U)', { size: 14, disabled: !view.undo });
    button(ctx, view, 'endturn', x + 358, cy, 172, 38, 'End Turn  (E) ▸', { size: 15, primary: true });
    cy += 48;
  } else if (active && active.side === 'enemy' && !state.over) {
    panel(ctx, x + 14, cy, w - 28, 44, 'rgba(90,22,16,0.55)', 'rgba(255,123,84,0.6)');
    text(ctx, '⚔ ' + active.name + ' is ' + (active.intent ? active.intent.label : 'moving') + '…', x + w / 2, cy + 22, 17, '#ffd8cc', 'center', '700');
    cy += 54;
  }
  // Forecast panel.
  if (view.forecast) {
    const f = view.forecast;
    panel(ctx, x + 14, cy, w - 28, 118, 'rgba(46,32,12,0.95)', GOLD);
    text(ctx, '⚔ FORECAST — ' + f.attacker.name + (f.ability ? ' · ' + f.ability.name : ' strikes') + ' → ' + f.defender.name, x + 28, cy + 18, 16, GOLD, 'left', '700');
    const lines = [
      'Hit ' + f.hit + '%   ·   Damage ' + f.dmg + (f.notes.length ? '  (' + f.notes.join(' · ') + ')' : '') + '   ·   Crit ' + f.crit + '%',
      f.push ? 'Shove: ' + f.push.text + (f.push.extra ? '  — total ' + f.total + ' dmg' : '') : 'No shove on this attack',
      f.kills ? '☠ LETHAL — ' + f.defender.name + ' falls, no counterattack' : 'Target HP ' + f.defender.hp + ' → ' + Math.max(0, f.defender.hp + f.defender.shield - f.total) + (f.counter ? '   ·   Counter: ' + f.counter.dmg + ' dmg at ' + f.counter.hit + '%' + (f.counter.kills ? ' ☠' : '') : '   ·   No counter'),
      f.status ? 'Applies ' + f.status.toUpperCase() : 'Click the foe to confirm · Esc cancels',
    ];
    lines.forEach((line, i) => {
      text(ctx, line, x + 28, cy + 44 + i * 20, 14.5, i === 2 && f.kills ? '#ff8787' : INK, 'left', i === 1 ? '700' : '600');
    });
    cy += 128;
  }
  // Battle log.
  text(ctx, 'BATTLE LOG', x + 14, cy + 8, 11.5, GOLD, 'left', '700');
  cy += 20;
  const maxLines = Math.max(2, Math.floor((PANEL.y + PANEL.h - cy - 6) / 17));
  state.log.slice(0, maxLines).forEach((line, i) => {
    ctx.globalAlpha = 1 - i * 0.13;
    const shown = line.length > 72 ? line.slice(0, 71) + '…' : line;
    text(ctx, '· ' + shown, x + 14, cy + i * 17, 12.5, i === 0 ? INK : DIM);
  });
  ctx.globalAlpha = 1;
}

function drawBattle(ctx, view, t) {
  const state = view.battle;
  // Top bar: mission + objective + story clock.
  panel(ctx, 24, 10, 1232, 42, 'rgba(20,16,30,0.92)');
  const m = state.mission;
  text(ctx, '⛓ SHOVECHAIN', 40, 31, 19, GOLD, 'left', '700');
  const roundText = m.rounds ? 'Turn ' + Math.min(state.round, m.rounds) + ' / ' + m.rounds : 'Turn ' + state.round;
  text(ctx, 'Mission ' + (m.id || '★') + ' — ' + m.name + '   ·   ' + m.goalText + '   ·   ' + roundText, 640, 31, 17, INK, 'center', '700');
  button(ctx, view, 'pause', 1086, 16, 76, 30, '❚❚ Pause', { size: 13 });
  button(ctx, view, 'mute', 1170, 16, 72, 30, view.muted ? '🔇 Mute' : '🔊 Sound', { size: 13 });
  drawTurnStrip(ctx, state, view, t);
  // Board frame + tiles.
  ctx.save();
  if (view.shake > 0) ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
  panel(ctx, BOARD.x - 6, BOARD.y - 6, GRID_W * BOARD.tile + 12, GRID_H * BOARD.tile + 12, 'rgba(16,12,24,0.95)', 'rgba(255,209,102,0.5)');
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) drawTile(ctx, state, x, y, t);
  drawOverlays(ctx, state, view, t);
  drawBombs(ctx, state, t);
  drawBannerObject(ctx, state, t);
  const gate = gateTile(state);
  if (gate && state.mission.objective === 'escort') {
    const c = tileCenter(gate.x, gate.y);
    text(ctx, 'PILGRIM →', c.px, c.py - 34, 11, GOLD, 'center', '700');
  }
  drawIntentArrows(ctx, state, t);
  const sorted = alive(state).slice().sort((a, b) => a.y - b.y);
  for (const u of sorted) drawUnit(ctx, state, u, view, t);
  drawIntentLabels(ctx, state);
  drawPushGhost(ctx, view);
  // Hover tile frame.
  if (view.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(BOARD.x + view.hover.x * BOARD.tile + 2, BOARD.y + view.hover.y * BOARD.tile + 2, BOARD.tile - 4, BOARD.tile - 4);
  }
  drawFx(ctx, view, t);
  ctx.restore();
  drawSidePanel(ctx, state, view, t);
  // Bottom hint bar.
  panel(ctx, 24, 624, 1232, 84, 'rgba(20,16,30,0.9)');
  const active = currentUnit(state);
  const hint = view.message || (active && active.side === 'hero'
    ? active.name + ' to act: click a blue tile to move, a red foe to see the forecast, then click again to strike. Shove foes into fissures, rivers, walls and each other — a shove spoils their telegraphed attack.'
    : 'Enemy turn — watch the red intent arrows. A shove cancels a telegraphed attack.');
  wrap(ctx, hint, 44, 646, 900, 14.5, INK, 20);
  text(ctx, 'Tab cycle · 1/2 ability · Space wait · E end · U undo · P pause · M mute', 44, 692, 12.5, DIM);
  const heroesLeft = alive(state, 'hero').filter((u) => !u.pilgrim).length;
  const foesLeft = alive(state, 'enemy').length;
  text(ctx, '⚑ ' + heroesLeft + ' heroes standing', 1236, 646, 15, TEAL, 'right', '700');
  text(ctx, '♟ ' + foesLeft + ' foes remain · ' + state.kills + ' felled', 1236, 672, 15, RUST, 'right', '700');
  text(ctx, '⛓ SHOVE CHAIN ×' + (state.chain || 0) + ' (best ×' + (state.chainBest || 0) + ', ' + (state.spoiled || 0) + ' intents spoiled) · Party Lv ' + state.party.level + ' · XP ' + state.party.xp, 1236, 694, 13, GOLD, 'right', '700');
}

function drawFx(ctx, view, t) {
  for (const p of view.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const s of view.strikes) {
    ctx.globalAlpha = Math.max(0, s.life);
    ctx.strokeStyle = s.crit ? '#ffe66d' : '#ffffff';
    ctx.lineWidth = s.crit ? 4 : 2.6;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo((s.x1 + s.x2) / 2 + 10, (s.y1 + s.y2) / 2 - 16);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const f of view.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = '700 ' + (f.big ? 26 : 19) + 'px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,8,16,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  if (view.bannerText && view.bannerLife > 0) {
    ctx.globalAlpha = Math.min(1, view.bannerLife);
    ctx.fillStyle = 'rgba(10,8,16,0.55)';
    ctx.fillRect(0, 300, VIEW_W, 92);
    text(ctx, view.bannerText, 640, 346, 44, GOLD, 'center', '700');
    ctx.globalAlpha = 1;
  }
}

// ---- menu / campaign map / result -------------------------------------
function drawMenu(ctx, view, t) {
  text(ctx, '⚑', 640, 92, 54, GOLD, 'center', '700');
  text(ctx, 'SHOVECHAIN', 640, 152, 76, INK, 'center', '700');
  text(ctx, 'every hit shoves — chain them, spoil their plans', 640, 196, 21, DIM, 'center');
  wrap(ctx, 'Six heroes. One banner. Every strike shoves — into fissures, rivers, walls and each other. Read the red intent arrows, spoil their plans, and hold the Ember Gate.', 640, 232, 760, 16, INK, 23, 'center');
  // Hero parade.
  HEROES.forEach((def, i) => {
    const x = 340 + i * 120;
    const fake = { ...def, kind: def.id, side: 'hero', id: i + 1, glyph: def.glyph };
    drawUnitFigure(ctx, fake, x, 318, 1.5, t + i);
    text(ctx, def.name, x, 356, 15, '#b2f2e8', 'center', '700');
    text(ctx, def.title, x, 374, 11.5, DIM, 'center');
  });
  const party = view.party;
  button(ctx, view, 'campaign', 490, 404, 300, 54, '⚑  Campaign — ' + (party.cleared.length ? party.cleared.length + '/8 missions cleared' : 'begin'), { primary: true, size: 18 });
  button(ctx, view, 'skirmish', 490, 470, 146, 46, 'Skirmish', { size: 16 });
  button(ctx, view, 'endless', 644, 470, 146, 46, 'Endless waves', { size: 16 });
  button(ctx, view, 'help', 490, 528, 300, 42, 'How to play', { size: 15 });
  text(ctx, 'Party level ' + party.level + ' · ' + party.upgrades.length + ' upgrades drafted · progress saves in your browser', 640, 600, 13.5, DIM, 'center');
  text(ctx, 'Keyboard + mouse · Tab cycle · 1/2 abilities · Space wait · E end turn · U undo · P pause · M mute', 640, 626, 13, DIM, 'center');
  text(ctx, 'An original tactics game — push & position is the whole art.', 640, 668, 13, 'rgba(201,184,150,0.7)', 'center');
}

function drawMissions(ctx, view, t) {
  const party = view.party;
  text(ctx, '⛓ SHOVECHAIN — 8-MISSION CAMPAIGN + SKIRMISH + ENDLESS', 44, 44, 27, INK, 'left', '700');
  text(ctx, 'Party Lv ' + party.level + ' · XP ' + party.xp + ' / ' + party.level * 60 + ' · ' + party.upgrades.length + ' upgrades', 1236, 44, 15, GOLD, 'right', '700');
  button(ctx, view, 'menu', 44, 66, 110, 34, '‹ Menu', { size: 14 });
  // Campaign map: a winding road of eight mission nodes.
  panel(ctx, 44, 112, 620, 392);
  text(ctx, 'CAMPAIGN MAP — 8 MISSIONS, 6 OBJECTIVES', 66, 136, 13, GOLD, 'left', '700');
  const nodes = MISSIONS.map((m, i) => ({
    m, x: 122 + (i % 4) * 152 + (Math.floor(i / 4) ? 30 : 0), y: 216 + Math.floor(i / 4) * 168,
  }));
  ctx.strokeStyle = 'rgba(255,209,102,0.5)';
  ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
  ctx.beginPath();
  nodes.forEach((n, i) => { if (i === 0) ctx.moveTo(n.x, n.y); else ctx.lineTo(n.x, n.y); });
  ctx.stroke(); ctx.setLineDash([]);
  for (const n of nodes) {
    const cleared = party.cleared.includes(n.m.id);
    const unlocked = n.m.id <= party.unlocked;
    const selected = view.selectedMission === n.m.id;
    ctx.fillStyle = cleared ? '#2a9d8f' : unlocked ? '#c98f2d' : '#3c3a46';
    ctx.beginPath(); ctx.arc(n.x, n.y, selected ? 40 : 34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = selected ? '#ffffff' : GOLD; ctx.lineWidth = selected ? 3.4 : 2;
    ctx.beginPath(); ctx.arc(n.x, n.y, selected ? 40 : 34, 0, Math.PI * 2); ctx.stroke();
    text(ctx, cleared ? '✓' : unlocked ? String(n.m.id) : '🔒', n.x, n.y + 1, 24, '#ffffff', 'center', '700');
    text(ctx, n.m.name, n.x, n.y + 56, 15, unlocked ? INK : DIM, 'center', '700');
    text(ctx, n.m.objective.toUpperCase() + (n.m.rounds ? ' · ' + n.m.rounds + ' turns' : ''), n.x, n.y + 75, 11.5, DIM, 'center');
    if (unlocked) view.buttons.push({ id: 'mission:' + n.m.id, x: n.x - 52, y: n.y - 44, w: 104, h: 128 });
  }
  const mission = MISSIONS.find((m) => m.id === view.selectedMission) || MISSIONS[0];
  panel(ctx, 44, 516, 620, 168);
  text(ctx, 'Mission ' + mission.id + ' — ' + mission.name, 66, 542, 21, INK, 'left', '700');
  text(ctx, mission.place + '  ·  ' + mission.goalText, 66, 566, 13.5, GOLD);
  wrap(ctx, mission.story, 66, 590, 420, 14, DIM, 19);
  const foeKinds = [...new Set(mission.enemies.map((e) => e[0]))].map((k) => ENEMIES[k].name).join(' · ');
  wrap(ctx, 'Foes: ' + foeKinds, 66, 632, 420, 12.5, '#ffc9b8', 17);
  button(ctx, view, 'start:' + mission.id, 506, 596, 140, 52, '⚔ March', { primary: true, size: 18 });
  // Roster cards.
  panel(ctx, 684, 112, 552, 392);
  text(ctx, 'SIX HEROES · 12 ABILITIES · EVERY HIT SHOVES', 706, 136, 13, GOLD, 'left', '700');
  HEROES.forEach((def, i) => {
    const cx = 696 + (i % 2) * 272, cy = 150 + Math.floor(i / 2) * 116;
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    rr(ctx, cx, cy, 264, 108, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(46,196,182,0.4)'; ctx.lineWidth = 1.3;
    rr(ctx, cx, cy, 264, 108, 10); ctx.stroke();
    drawUnitFigure(ctx, { ...def, kind: def.id, side: 'hero', id: i + 1 }, cx + 36, cy + 48, 1.25, t + i);
    text(ctx, def.name + ' · ' + def.title, cx + 74, cy + 18, 15.5, '#b2f2e8', 'left', '700');
    text(ctx, 'HP ' + (def.hp + party.bonusHp) + ' ATK ' + (def.atk + party.bonusAtk) + ' MOV ' + (def.move + party.bonusMove) + ' RNG ' + def.range + ' SPD ' + def.speed + (def.push ? ' SHV ' + def.push : ''), cx + 74, cy + 38, 11.5, INK);
    def.abilities.forEach((id, j) => {
      const ab = ABILITIES[id];
      text(ctx, ab.icon + ' ' + ab.name, cx + 74, cy + 58 + j * 19, 12.5, GOLD, 'left', '700');
    });
    wrap(ctx, def.blurb, cx + 14, cy + 96, 240, 11, DIM, 13);
  });
  // Upgrade draft / owned upgrades.
  panel(ctx, 684, 516, 552, 168);
  if (view.draft && view.draft.length) {
    text(ctx, '✦ UPGRADE DRAFT — 1 OF 3 FROM 24 (2,024 COMBOS)', 706, 540, 15, GOLD, 'left', '700');
    view.draft.forEach((id, i) => {
      const up = UPGRADES.find((u) => u.id === id);
      const cx = 696 + i * 180;
      ctx.fillStyle = 'rgba(255,183,3,0.13)';
      rr(ctx, cx, 556, 172, 112, 11); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8;
      rr(ctx, cx, 556, 172, 112, 11); ctx.stroke();
      text(ctx, up.icon, cx + 86, 582, 26, GOLD, 'center', '700');
      text(ctx, up.name, cx + 86, 610, 14.5, INK, 'center', '700');
      wrap(ctx, up.desc, cx + 86, 632, 154, 11.5, DIM, 15, 'center');
      view.buttons.push({ id: 'draft:' + id, x: cx, y: 556, w: 172, h: 112 });
    });
  } else {
    text(ctx, '✦ PARTY UPGRADES', 706, 540, 15, GOLD, 'left', '700');
    if (!party.upgrades.length) {
      wrap(ctx, 'Win a mission to draft 1 of 3 party upgrades — heavier slams, gale boots, cinder thorns and more. Levels raise every hero.', 706, 568, 500, 13.5, DIM, 19);
    } else {
      party.upgrades.forEach((id, i) => {
        const up = UPGRADES.find((u) => u.id === id);
        const cx = 706 + (i % 4) * 134, cy = 566 + Math.floor(i / 4) * 54;
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        rr(ctx, cx, cy, 126, 46, 8); ctx.fill();
        text(ctx, up.icon + ' ' + up.name, cx + 63, cy + 23, 12, INK, 'center', '700');
      });
    }
    button(ctx, view, 'skirmish', 706, 632, 160, 38, 'Skirmish', { size: 14 });
    button(ctx, view, 'endless', 878, 632, 160, 38, 'Endless waves', { size: 14 });
    button(ctx, view, 'reset', 1050, 632, 160, 38, 'Reset campaign', { size: 14 });
  }
}

function drawResult(ctx, view, t) {
  const r = view.result;
  const state = view.battle;
  text(ctx, r.win ? '⚑ VICTORY' : '✝ DEFEAT', 640, 96, 58, r.win ? GOLD : '#ff8787', 'center', '700');
  text(ctx, r.why, 640, 140, 19, INK, 'center');
  text(ctx, state.mission.name + ' · ' + state.mission.place, 640, 168, 14.5, DIM, 'center');
  // Grade medallion.
  ctx.fillStyle = r.win ? '#c98f2d' : '#3c3a46';
  ctx.beginPath(); ctx.arc(430, 300, 78, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(430, 300, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(430, 300, 64, 0, Math.PI * 2); ctx.stroke();
  text(ctx, r.grade, 430, 300, 72, '#ffffff', 'center', '700');
  text(ctx, 'GRADE', 430, 396, 13, GOLD, 'center', '700');
  const heroes = alive(state, 'hero').filter((u) => !u.pilgrim);
  const stats = [
    ['Turns taken', state.round],
    ['Foes felled', state.kills],
    ['Heroes standing', heroes.length + ' / 6'],
    ['Heroes downed', state.heroesDown],
    ['XP earned', '+' + r.xp + (r.leveled ? '  ·  LEVEL UP! Lv ' + view.party.level : '')],
    ['Best shove chain', '×' + (state.chainBest || 0)],
    ['Intents spoiled', state.spoiled || 0],
    ['Campaign', view.party.cleared.length + ' / 8 missions cleared'],
  ];
  panel(ctx, 560, 212, 470, 280);
  stats.forEach(([label, value], i) => {
    const y = 242 + i * 32;
    text(ctx, label, 592, y, 15.5, DIM);
    text(ctx, String(value), 998, y, 16.5, INK, 'right', '700');
    if (i < stats.length - 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(592, y + 16); ctx.lineTo(998, y + 16); ctx.stroke();
    }
  });
  // Standing heroes parade.
  heroes.forEach((u, i) => {
    drawUnitFigure(ctx, u, 255 + i * 52, 468, 1.05, t + i);
    text(ctx, u.hp + '', 255 + i * 52, 500, 12, '#b2f2e8', 'center', '700');
  });
  if (view.draft && view.draft.length) {
    text(ctx, '✦ CHOOSE YOUR UPGRADE — 1 OF 3', 640, 540, 17, GOLD, 'center', '700');
    view.draft.forEach((id, i) => {
      const up = UPGRADES.find((u) => u.id === id);
      const cx = 340 + i * 210;
      ctx.fillStyle = 'rgba(255,183,3,0.13)';
      rr(ctx, cx, 560, 196, 104, 12); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
      rr(ctx, cx, 560, 196, 104, 12); ctx.stroke();
      text(ctx, up.icon + '  ' + up.name, cx + 98, 586, 16, INK, 'center', '700');
      wrap(ctx, up.desc, cx + 98, 612, 176, 12.5, DIM, 16, 'center');
      view.buttons.push({ id: 'draft:' + id, x: cx, y: 560, w: 196, h: 104 });
    });
  } else {
    button(ctx, view, 'campaign', 430, 576, 200, 50, '⚑ Campaign map', { primary: true, size: 16 });
    button(ctx, view, 'retry', 650, 576, 200, 50, r.win ? 'Play again' : 'Retry mission', { size: 16 });
  }
}

function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(8,6,14,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 240, 56, 800, 608);
  text(ctx, 'HOW TO PLAY — PUSH & POSITION', 640, 96, 27, GOLD, 'center', '700');
  const lines = [
    ['Shove chain', 'Every hero shove that moves, slams or spoils a foe builds the SHOVE CHAIN: hero strikes hit +1 harder per link (cap +4) until the round ends. Chain shoves across heroes, then cash in. Best chain and spoiled intents feed your grade.'],
    ['The one art', 'Almost every strike SHOVES its target. Shove foes into ember fissures (+6), rivers (+5), walls, trees and each other (collision +3, may STUN). A shove also cancels the foe\'s telegraphed attack — watch the red intent arrows and spoil the plan.'],
    ['Turn order', 'Initiative is interleaved by SPEED: wolves and Kael act early, brutes late, whichever side they are on. The strip at the top is the whole round. Each activation: move (blue tiles) and one action, in any order. Undo a move with U before acting.'],
    ['Positioning', 'FLANK +2 when an ally stands opposite the foe. HIGH GROUND ▲ +1 damage. Forest cover −2 vs ranged. Ruins ✚ heal neighbours. The forecast panel shows hit %, damage, shove result, counterattack and ☠ lethal before you commit.'],
    ['Abilities', 'Each hero has a shove and a signature: rally, volley, mending rain, shield wall, swapstep, blast flask, chain spark. Keys 1 and 2, or click. Cooldowns tick on that hero\'s own turn.'],
    ['Enemies think', 'HUNTING, AIMING, CHARGING, FLEEING, MENDING, PLANTING bombs, STALKING the wounded — the label over each foe is its real plan. Sappers plant bombs that burst next round; hexers mend their own; the Cinder King ignites at half health.'],
    ['Campaign', 'Eight missions: rout, seize, escort, defend the banner 8 turns, survive the ashfall, slay the King, break the pike line, hold the last light. XP levels the party; after each win draft 1 of 3 from 24 upgrades. Skirmish is a seeded arena; Endless throws growing waves.'],
    ['Controls', 'Mouse: select / move / strike / abilities. Tab cycle hero · Space wait · E end turn · U undo · Esc cancel · P pause · M mute.'],
  ];
  let y = 132;
  for (const [head, body] of lines) {
    text(ctx, head, 286, y, 16, TEAL, 'left', '700');
    y = wrap(ctx, body, 286, y + 22, 708, 13.5, INK, 18) + 10;
  }
  button(ctx, view, 'closehelp', 540, 612, 200, 40, 'Close', { primary: true, size: 16 });
}

function drawPause(ctx, view) {
  ctx.fillStyle = 'rgba(8,6,14,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 440, 200, 400, 320);
  text(ctx, '❚❚ PAUSED', 640, 252, 34, GOLD, 'center', '700');
  text(ctx, view.battle ? view.battle.mission.name + ' · Turn ' + view.battle.round : '', 640, 288, 15, DIM, 'center');
  button(ctx, view, 'resume', 520, 316, 240, 46, 'Resume', { primary: true, size: 17 });
  button(ctx, view, 'help', 520, 374, 240, 42, 'How to play', { size: 15 });
  button(ctx, view, 'campaign', 520, 428, 240, 42, 'Abandon to campaign map', { size: 15 });
}

export function drawGame(ctx, view, t) {
  view.buttons = [];
  backdrop(ctx, t);
  if (view.screen === 'menu') drawMenu(ctx, view, t);
  else if (view.screen === 'missions') drawMissions(ctx, view, t);
  else if (view.screen === 'result') drawResult(ctx, view, t);
  else drawBattle(ctx, view, t);
  if (view.help) drawHelp(ctx, view);
  else if (view.paused && view.screen === 'battle') drawPause(ctx, view);
}
