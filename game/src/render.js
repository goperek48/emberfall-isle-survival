// Rendering for Emberfall Isle: the island, its creatures, the firelight and
// the whole HUD, all drawn on one canvas with a camera that follows the player.
import { TILE, WORLD_W, WORLD_H, TILE_WATER, TILE_SAND, TILE_FOREST, TILE_ROCKGROUND, lightSources } from './world.js';
import { RECIPES, canCraft, costText } from './crafting.js';
import { clamp } from './rng.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;

const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW_W;
lightCanvas.height = VIEW_H;
const lightCtx = lightCanvas.getContext('2d');

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(12,18,26,0.78)') {
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,150,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0.01) {
    rr(ctx, x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4, 4);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
}

/** Camera: keep the player centred, clamped to the island. */
export function cameraFor(game) {
  const w = WORLD_W * TILE;
  const h = WORLD_H * TILE;
  return {
    x: clamp(game.player.x - VIEW_W / 2, 0, Math.max(0, w - VIEW_W)),
    y: clamp(game.player.y - VIEW_H / 2, 0, Math.max(0, h - VIEW_H)),
  };
}

/** Sky tint and darkness for the current time of day (0..1 through the cycle). */
export function daylight(game) {
  const t = game.cycleT; // 0 = dawn, 0.62 = dusk, 1 = next dawn
  if (t < 0.08) return { sky: '#ffd9a0', dark: 0.08 };
  if (t < 0.55) return { sky: '#bfe3ff', dark: 0 };
  if (t < 0.66) return { sky: '#ff9a5c', dark: 0.22 };
  if (t < 0.95) return { sky: '#0a1030', dark: 0.66 };
  return { sky: '#ffb37a', dark: 0.3 };
}

export function render(game) {
  const ctx = game.ctx;
  const cam = cameraFor(game);
  game.cam = cam;
  const day = daylight(game);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawGround(game, ctx, cam, day);
  drawStructures(game, ctx, cam);
  drawNodes(game, ctx, cam);
  drawEnemies(game, ctx, cam);
  drawPlayer(game, ctx, cam);
  drawParticles(game, ctx, cam);
  drawFloaters(game, ctx, cam);
  drawLighting(game, ctx, cam, day);
  drawHud(game, ctx, day);
  if (game.bannerT > 0 && game.banner) drawBanner(game, ctx);
  if (game.craftOpen) drawCraftPanel(game, ctx);
  if (game.screen === 'title') drawTitle(game, ctx);
  if (game.screen === 'pause') drawPause(game, ctx);
  if (game.screen === 'over') drawEndScreen(game, ctx, false);
  if (game.screen === 'win') drawEndScreen(game, ctx, true);
  if (game.toastT > 0) drawToast(game, ctx);
}

function drawGround(game, ctx, cam, day) {
  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const x1 = Math.min(WORLD_W - 1, Math.ceil((cam.x + VIEW_W) / TILE));
  const y1 = Math.min(WORLD_H - 1, Math.ceil((cam.y + VIEW_H) / TILE));
  const t = game.time;
  for (let ty = y0; ty <= y1; ty += 1) {
    for (let tx = x0; tx <= x1; tx += 1) {
      const tile = game.world.tiles[ty * WORLD_W + tx];
      const shade = game.world.shade[ty * WORLD_W + tx];
      const px = tx * TILE - cam.x;
      const py = ty * TILE - cam.y;
      if (tile === TILE_WATER) {
        const wob = Math.sin(t * 1.6 + tx * 0.9 + ty * 0.7) * 6;
        ctx.fillStyle = '#1d6fb8';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = '#2f8fd6';
        ctx.fillRect(px + 6, py + 10 + wob * 0.3, 26, 3);
        ctx.fillRect(px + 14, py + 30 - wob * 0.3, 20, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(px + 4, py + 20 + wob * 0.5, 12, 2);
      } else if (tile === TILE_SAND) {
        ctx.fillStyle = shade > 0.5 ? '#e3cd8f' : '#d9c184';
        ctx.fillRect(px, py, TILE, TILE);
      } else if (tile === TILE_FOREST) {
        ctx.fillStyle = '#3d6b2f';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = '#335c28';
        ctx.beginPath();
        ctx.arc(px + 12 + shade * 20, py + 14 + shade * 16, 5, 0, Math.PI * 2);
        ctx.arc(px + 30, py + 32, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (tile === TILE_ROCKGROUND) {
        ctx.fillStyle = '#7d7468';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = '#6a6156';
        ctx.beginPath();
        ctx.arc(px + 16, py + 18, 6, 0, Math.PI * 2);
        ctx.arc(px + 34, py + 34, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = shade > 0.66 ? '#69a84f' : shade > 0.33 ? '#5f9c46' : '#548c3e';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(px + 8 + shade * 22, py + 12 + shade * 18, 3, 8);
        ctx.fillRect(px + 30, py + 26, 3, 7);
      }
    }
  }
  // Warm wash at dawn/dusk.
  if (day.dark < 0.35) {
    ctx.fillStyle = day.sky;
    ctx.globalAlpha = 0.07;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.globalAlpha = 1;
  }
}

function drawNodes(game, ctx, cam) {
  const t = game.time;
  for (const n of game.world.nodes) {
    if (n.hp <= 0) continue;
    const x = n.x - cam.x;
    const y = n.y - cam.y;
    if (x < -60 || y < -80 || x > VIEW_W + 60 || y > VIEW_H + 80) continue;
    const sway = Math.sin(t * 1.2 + n.sway) * 2;
    if (n.kind === 'tree') {
      ctx.fillStyle = '#6b4a26';
      ctx.fillRect(x - 5, y - 6, 10, 26);
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.arc(x + sway, y - 26, 24, 0, Math.PI * 2);
      ctx.arc(x - 14 + sway, y - 12, 16, 0, Math.PI * 2);
      ctx.arc(x + 15 + sway, y - 12, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f8a35';
      ctx.beginPath();
      ctx.arc(x - 6 + sway, y - 30, 13, 0, Math.PI * 2);
      ctx.fill();
    } else if (n.kind === 'rock') {
      ctx.fillStyle = '#8d949c';
      ctx.beginPath();
      ctx.moveTo(x - 20, y + 12);
      ctx.lineTo(x - 12, y - 16);
      ctx.lineTo(x + 10, y - 18);
      ctx.lineTo(x + 20, y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#aab1b8';
      ctx.beginPath();
      ctx.moveTo(x - 12, y - 16);
      ctx.lineTo(x + 2, y - 20);
      ctx.lineTo(x + 10, y - 6);
      ctx.closePath();
      ctx.fill();
    } else if (n.kind === 'berry') {
      ctx.fillStyle = '#2c5e26';
      ctx.beginPath();
      ctx.arc(x, y - 4, 20, 0, Math.PI * 2);
      ctx.arc(x - 14, y + 6, 13, 0, Math.PI * 2);
      ctx.arc(x + 14, y + 6, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e33e4f';
      for (let i = 0; i < 6; i += 1) {
        const a = i * 1.05 + n.sway;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 12, y - 2 + Math.sin(a) * 10, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = '#b9c25a';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + i * 6, y + 12);
        ctx.quadraticCurveTo(x + i * 8 + sway, y - 6, x + i * 10 + sway * 2, y - 16 - Math.abs(i) * -2);
        ctx.stroke();
      }
    }
    // Damage cracks: a node close to breaking shows it.
    if (n.hp < n.maxHp) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('×'.repeat(n.maxHp - n.hp), x, y - 44);
    }
  }
}

function flame(ctx, x, y, size, t, seed) {
  const flick = Math.sin(t * 9 + seed) * 0.25 + Math.sin(t * 13 + seed * 2) * 0.15;
  const h = size * (1 + flick * 0.4);
  ctx.fillStyle = '#ff7b1c';
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.quadraticCurveTo(x + size * 0.55, y - h * 0.4, x + size * 0.4, y);
  ctx.quadraticCurveTo(x, y + size * 0.2, x - size * 0.4, y);
  ctx.quadraticCurveTo(x - size * 0.55, y - h * 0.4, x, y - h);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(x, y - h * 0.55);
  ctx.quadraticCurveTo(x + size * 0.3, y - h * 0.2, x + size * 0.2, y);
  ctx.quadraticCurveTo(x, y + size * 0.12, x - size * 0.2, y);
  ctx.quadraticCurveTo(x - size * 0.3, y - h * 0.2, x, y - h * 0.55);
  ctx.fill();
}

function drawStructures(game, ctx, cam) {
  const t = game.time;
  for (const s of game.world.structures) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    if (x < -120 || y < -120 || x > VIEW_W + 120 || y > VIEW_H + 120) continue;
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#7a7f85';
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 22, y + Math.sin(a) * 12, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#5a3a1c';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 12, y + 4);
      ctx.lineTo(x + 12, y - 4);
      ctx.moveTo(x + 12, y + 4);
      ctx.lineTo(x - 12, y - 4);
      ctx.stroke();
      flame(ctx, x, y - 2, 15, t, s.x);
    } else if (s.kind === 'wall') {
      ctx.fillStyle = '#7a5230';
      for (let i = -1; i <= 1; i += 1) {
        ctx.fillRect(x + i * 18 - 6, y - 26, 12, 52);
        ctx.fillStyle = '#8d5f36';
        ctx.beginPath();
        ctx.moveTo(x + i * 18 - 6, y - 26);
        ctx.lineTo(x + i * 18, y - 34);
        ctx.lineTo(x + i * 18 + 6, y - 26);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#7a5230';
      }
      ctx.fillStyle = '#5a3a1c';
      ctx.fillRect(x - 26, y - 8, 52, 5);
    } else if (s.kind === 'signal') {
      ctx.fillStyle = '#6b6f75';
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 34, y + Math.sin(a) * 18, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#5a3a1c';
      ctx.beginPath();
      ctx.moveTo(x - 26, y + 10);
      ctx.lineTo(x, y - 52);
      ctx.lineTo(x + 26, y + 10);
      ctx.closePath();
      ctx.fill();
      flame(ctx, x, y - 6, 30, t, s.x + 5);
      // Smoke column.
      ctx.fillStyle = 'rgba(200,200,200,0.35)';
      for (let i = 0; i < 5; i += 1) {
        const sy = y - 60 - i * 22 - ((t * 22 + i * 13) % 22);
        ctx.beginPath();
        ctx.arc(x + Math.sin(t + i) * 8 + i * 3, sy, 7 + i * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (s.kind === 'torchpost') {
      ctx.fillStyle = '#5a3a1c';
      ctx.fillRect(x - 3, y - 26, 6, 30);
      flame(ctx, x, y - 26, 9, t, s.x);
    }
  }
}

function drawEnemies(game, ctx, cam) {
  const t = game.time;
  for (const e of game.enemies) {
    const x = e.x - cam.x;
    const y = e.y - cam.y;
    if (x < -60 || y < -60 || x > VIEW_W + 60 || y > VIEW_H + 60) continue;
    const bob = Math.sin(t * 10 + e.wander) * 2;
    if (e.kind === 'wolf') {
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#6f7680';
      ctx.beginPath();
      ctx.ellipse(x, y + bob, 22, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + 20, y - 6 + bob, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 14, y - 14 + bob);
      ctx.lineTo(x + 17, y - 24 + bob);
      ctx.lineTo(x + 21, y - 14 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 20, y + bob);
      ctx.quadraticCurveTo(x - 34, y - 8 + bob, x - 30, y - 18 + bob);
      ctx.quadraticCurveTo(x - 24, y - 8 + bob, x - 18, y - 2 + bob);
      ctx.fill();
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      ctx.arc(x + 23, y - 8 + bob, 2.4, 0, Math.PI * 2);
      ctx.fill();
      // Health pip.
      if (e.hp < e.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x - 18, y - 34, 36, 5);
        ctx.fillStyle = '#ff5a4e';
        ctx.fillRect(x - 17, y - 33, 34 * (e.hp / e.maxHp), 3);
      }
    } else {
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#3a2f45';
      ctx.beginPath();
      ctx.arc(x, y + bob, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + 12, y - 2 + bob, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3a2f45';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const a = -0.9 + i * 0.6;
        ctx.beginPath();
        ctx.moveTo(x, y + bob);
        ctx.lineTo(x + Math.cos(a) * 24, y + bob + Math.sin(a) * 16 + 6);
        ctx.moveTo(x, y + bob);
        ctx.lineTo(x - Math.cos(a) * 24, y + bob + Math.sin(a) * 16 + 6);
        ctx.stroke();
      }
      ctx.fillStyle = '#b26bff';
      ctx.beginPath();
      ctx.arc(x + 14, y - 4 + bob, 2, 0, Math.PI * 2);
      ctx.arc(x + 10, y - 4 + bob, 2, 0, Math.PI * 2);
      ctx.fill();
      if (e.hp < e.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x - 15, y - 28, 30, 5);
        ctx.fillStyle = '#ff5a4e';
        ctx.fillRect(x - 14, y - 27, 28 * (e.hp / e.maxHp), 3);
      }
    }
  }
}

function drawPlayer(game, ctx, cam) {
  const p = game.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const t = game.time;
  const walk = p.moving ? Math.sin(t * 11) * 3 : 0;
  ctx.save();
  if (p.hurtFlash > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 30);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.fillStyle = '#3b2d1e';
  ctx.fillRect(x - 8, y + 2 + walk, 6, 14);
  ctx.fillRect(x + 2, y + 2 - walk, 6, 14);
  // Body: green tunic.
  ctx.fillStyle = '#3f7a3a';
  rr(ctx, x - 11, y - 12, 22, 20, 6);
  ctx.fill();
  ctx.fillStyle = '#5a3a1c';
  ctx.fillRect(x - 11, y + 2, 22, 4);
  // Head + hood.
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(x + p.face * 2, y - 20, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2f5e2b';
  ctx.beginPath();
  ctx.arc(x + p.face * 2, y - 22, 11, Math.PI * 0.95, Math.PI * 2.05);
  ctx.lineTo(x + p.face * 2, y - 12);
  ctx.closePath();
  ctx.fill();
  // Axe swing arc.
  if (p.swing > 0) {
    const ang = -0.9 + (0.22 - p.swing) / 0.22 * 2.2;
    const ax = x + Math.cos(ang * p.face) * 26;
    const ay = y - 8 + Math.sin(ang) * 20;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y - 8, 30, -1.2, 1.2);
    ctx.stroke();
    ctx.fillStyle = '#8d949c';
    ctx.beginPath();
    ctx.arc(ax, ay, 7, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + p.face * 10, y - 6);
    ctx.lineTo(x + p.face * 20, y + 8);
    ctx.stroke();
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(x + p.face * 20, y + 8);
    ctx.lineTo(x + p.face * 28, y + 2);
    ctx.lineTo(x + p.face * 24, y + 12);
    ctx.closePath();
    ctx.fill();
  }
  // Torch glow in hand at night.
  if (p.hasTorch && p.torchOn) {
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(x - p.face * 14, y - 14, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(game, ctx, cam) {
  for (const pt of game.particles) {
    const a = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - cam.x - pt.size / 2, pt.y - cam.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(game, ctx, cam) {
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  for (const f of game.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
  }
  ctx.globalAlpha = 1;
}

function drawLighting(game, ctx, cam, day) {
  const dark = day.dark;
  if (dark <= 0.02 && !game.isNight) return;
  const lctx = lightCtx;
  lctx.clearRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(6,10,34,${dark})`;
  lctx.fillRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'destination-out';
  const punch = (x, y, r, strength) => {
    const g = lctx.createRadialGradient(x, y, 8, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, r, 0, Math.PI * 2);
    lctx.fill();
  };
  const p = game.player;
  punch(p.x - cam.x, p.y - cam.y, p.hasTorch && p.torchOn ? 190 : 110, 0.9);
  for (const s of lightSources(game.world)) {
    const flick = 1 + Math.sin(game.time * 7 + s.x) * 0.08;
    punch(s.x - cam.x, s.y - cam.y, s.r * flick, 0.95);
  }
  ctx.drawImage(lightCanvas, 0, 0);
}

function drawHud(game, ctx, day) {
  const p = game.player;
  // Top-left vitals panel.
  panel(ctx, 12, 12, 320, 108);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('EMBERFALL ISLE', 24, 34);
  bar(ctx, 24, 44, 296, 18, p.health / p.maxHealth, '#e74c3c', `HP ${Math.ceil(p.health)}`);
  bar(ctx, 24, 66, 296, 18, p.hunger / p.maxHunger, '#f39c12', `FOOD ${Math.ceil(p.hunger)}`);
  bar(ctx, 24, 88, 296, 14, p.stamina / p.maxStamina, '#2ecc71', `STAMINA ${Math.ceil(p.stamina)}`);
  // Day / time panel top-centre.
  panel(ctx, VIEW_W / 2 - 150, 12, 300, 62);
  const clock = game.isNight ? 'NIGHT' : 'DAY';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${game.day}  ·  ${clock}`, VIEW_W / 2, 33);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(game.objective, VIEW_W / 2, 53);
  // Time-of-day strip.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(VIEW_W / 2 - 130, 64, 260, 4);
  ctx.fillStyle = game.isNight ? '#8fa3ff' : '#ffd23e';
  ctx.fillRect(VIEW_W / 2 - 130, 64, 260 * game.cycleT, 4);
  drawMinimap(game, ctx);
  drawInventory(game, ctx);
  // Controls hint bottom-right.
  ctx.fillStyle = 'rgba(12,18,26,0.7)';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD move · Space/E gather & fight · C craft · P pause', VIEW_W - 14, VIEW_H - 12);
}

function drawMinimap(game, ctx) {
  const mw = 168;
  const mh = 110;
  const mx = VIEW_W - mw - 12;
  const my = 12;
  panel(ctx, mx, my, mw, mh);
  const sx = mw / (WORLD_W * TILE);
  const sy = mh / (WORLD_H * TILE);
  for (let ty = 0; ty < WORLD_H; ty += 1) {
    for (let tx = 0; tx < WORLD_W; tx += 1) {
      const tile = game.world.tiles[ty * WORLD_W + tx];
      ctx.fillStyle = tile === TILE_WATER ? '#1d6fb8' : tile === TILE_SAND ? '#d9c184' : '#4d7a35';
      ctx.fillRect(mx + tx * TILE * sx, my + ty * TILE * sy, TILE * sx + 0.5, TILE * sy + 0.5);
    }
  }
  for (const s of game.world.structures) {
    ctx.fillStyle = s.kind === 'signal' ? '#ffd23e' : '#ff7b1c';
    ctx.beginPath();
    ctx.arc(mx + s.x * sx, my + s.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const e of game.enemies) {
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(mx + e.x * sx, my + e.y * sy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(mx + game.player.x * sx, my + game.player.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.stroke();
}

function drawInventory(game, ctx) {
  const p = game.player;
  const slots = [
    { draw: 'wood', label: 'Wood', n: p.inventory.wood || 0 },
    { draw: 'stone', label: 'Stone', n: p.inventory.stone || 0 },
    { draw: 'berry', label: 'Berries', n: p.inventory.berries || 0 },
    { draw: 'fibre', label: 'Fibre', n: p.inventory.fibre || 0 },
    { draw: 'meat', label: 'Meat', n: p.inventory.meat || 0 },
  ];
  const w = 76;
  const gap = 8;
  const total = slots.length * w + (slots.length - 1) * gap;
  const x0 = (VIEW_W - total) / 2;
  const y0 = VIEW_H - 78;
  slots.forEach((s, i) => {
    const x = x0 + i * (w + gap);
    panel(ctx, x, y0, w, 62, s.n > 0 ? 'rgba(20,32,44,0.85)' : 'rgba(12,18,26,0.6)');
    const cx = x + w / 2;
    const cy = y0 + 18;
    if (s.draw === 'wood') {
      ctx.fillStyle = '#8a5a28';
      ctx.fillRect(cx - 12, cy - 4, 24, 8);
      ctx.fillStyle = '#c9a15a';
      ctx.fillRect(cx - 12, cy - 4, 24, 3);
    } else if (s.draw === 'stone') {
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c3c9cf';
      ctx.beginPath();
      ctx.arc(cx - 3, cy - 3, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.draw === 'berry') {
      ctx.fillStyle = '#e33e4f';
      for (const [ox, oy] of [[-7, 2], [0, -4], [7, 2]]) {
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (s.draw === 'fibre') {
      ctx.strokeStyle = '#b9c25a';
      ctx.lineWidth = 2.5;
      for (let b = -1; b <= 1; b += 1) {
        ctx.beginPath();
        ctx.moveTo(cx + b * 7, cy + 8);
        ctx.lineTo(cx + b * 9, cy - 8);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#e8907a';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 12, 8, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5c6b8';
      ctx.beginPath();
      ctx.ellipse(cx - 2, cy - 2, 7, 4, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(s.n), cx, y0 + 47);
    ctx.fillStyle = '#c8d2dc';
    ctx.font = '11px sans-serif';
    ctx.fillText(s.label, cx, y0 + 58);
  });
  // Hotbar hints.
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('[1] Eat berries    [2] Eat meat    [3] Bandage    [C] Craft    [F] Torch', VIEW_W / 2, VIEW_H - 82);
}

function drawCraftPanel(game, ctx) {
  ctx.fillStyle = 'rgba(4,8,16,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 560;
  const h = 74 + RECIPES.length * 62;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  panel(ctx, x, y, w, h, 'rgba(14,22,34,0.96)');
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CRAFTING', x + 22, y + 36);
  ctx.fillStyle = '#c8d2dc';
  ctx.font = '13px sans-serif';
  ctx.fillText('Click a recipe or press its number key.  [C] close', x + 22, y + 58);
  RECIPES.forEach((r, i) => {
    const ry = y + 70 + i * 62;
    const ok = canCraft(game.player.inventory, r);
    ctx.fillStyle = ok ? 'rgba(46,204,113,0.16)' : 'rgba(255,255,255,0.05)';
    rr(ctx, x + 14, ry, w - 28, 54, 8);
    ctx.fill();
    ctx.strokeStyle = ok ? '#2ecc71' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${r.key}]  ${r.name}`, x + 28, ry + 20);
    ctx.fillStyle = '#c8d2dc';
    ctx.font = '12px sans-serif';
    ctx.fillText(r.desc, x + 28, ry + 39);
    ctx.fillStyle = ok ? '#7dff9b' : '#ff9d9d';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(costText(r), x + w - 28, ry + 20);
    ctx.fillStyle = ok ? '#7dff9b' : '#8a97a3';
    ctx.font = '12px sans-serif';
    ctx.fillText(ok ? '✓ CAN CRAFT' : '✗ need more', x + w - 28, ry + 39);
  });
  // Store button rects for mouse clicks.
  game.craftRects = RECIPES.map((r, i) => ({ recipe: r, x: x + 14, y: y + 70 + i * 62, w: w - 28, h: 54 }));
}

function drawBanner(game, ctx) {
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7dff9b';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(game.banner.title, VIEW_W / 2, 250);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.fillText(game.banner.sub, VIEW_W / 2, 288);
}

function drawToast(game, ctx) {
  ctx.globalAlpha = clamp(game.toastT, 0, 1);
  ctx.font = 'bold 18px sans-serif';
  const tw = ctx.measureText(game.toast).width + 36;
  panel(ctx, (VIEW_W - tw) / 2, 148, tw, 40, 'rgba(12,18,26,0.88)');
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.fillText(game.toast, VIEW_W / 2, 174);
  ctx.globalAlpha = 1;
}

function drawTitle(game, ctx) {
  ctx.fillStyle = 'rgba(6,12,24,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERFALL ISLE', VIEW_W / 2, 210);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('Shipwrecked. Alone. Five days until the rescue ship passes.', VIEW_W / 2, 252);
  ctx.fillStyle = '#fff';
  ctx.font = '17px sans-serif';
  ctx.fillText('Gather wood, stone, berries and fibre by day. Craft a campfire before dark.', VIEW_W / 2, 310);
  ctx.fillText('Wolves hunt at night — fire keeps them back. Build the signal fire and', VIEW_W / 2, 336);
  ctx.fillText('survive to dawn of Day 5 to be rescued.', VIEW_W / 2, 362);
  ctx.fillStyle = '#7dff9b';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('>>  Press ENTER or click to begin', VIEW_W / 2, 430);
  ctx.fillStyle = '#c8d2dc';
  ctx.font = '14px sans-serif';
  ctx.fillText('WASD / arrows — move      Space or click — gather & fight      E — gather      C — craft', VIEW_W / 2, 480);
  ctx.fillText('1 — eat berries    2 — eat meat    3 — bandage    F — torch    P — pause    M — mute', VIEW_W / 2, 504);
  ctx.fillStyle = '#8a97a3';
  ctx.font = '12px sans-serif';
  ctx.fillText('An original survival game · Emberfall Isle · built for make.fun', VIEW_W / 2, 560);
}

function drawPause(game, ctx) {
  ctx.fillStyle = 'rgba(6,12,24,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#c8d2dc';
  ctx.fillText('Press P or click to carry on surviving.', VIEW_W / 2, VIEW_H / 2 + 26);
}

function drawEndScreen(game, ctx, won) {
  ctx.fillStyle = won ? 'rgba(20,50,20,0.78)' : 'rgba(30,8,8,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7dff9b' : '#ff6b5e';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText(won ? 'RESCUED!' : 'YOU DID NOT SURVIVE', VIEW_W / 2, 250);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.fillText(
    won
      ? 'The signal fire blazed through the dawn of Day 5 — the rescue ship saw it.'
      : game.player.health <= 0 && game.player.hunger <= 0
        ? 'Hunger took you in the dark. The island keeps its secrets.'
        : 'The island claimed another survivor.',
    VIEW_W / 2, 300,
  );
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(`Survived ${game.day} day${game.day === 1 ? '' : 's'}  ·  Gathered ${game.player.gatherCount} resources  ·  Defeated ${game.player.kills} creatures`, VIEW_W / 2, 350);
  ctx.fillStyle = '#7dff9b';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Press R or click to play again', VIEW_W / 2, 410);
}
