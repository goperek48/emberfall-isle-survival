// The night's threats: grey wolves that hunt in packs and cave spiders that
// lunge from the dark. They spawn at dusk, chase the survivor, and melt away
// at dawn — unless the survivor ends them first.
import { clamp, dist, mulberry32 } from './rng.js';
import { TILE, WORLD_W, WORLD_H, isWalkable, blockedByWall } from './world.js';
import { hurtPlayer } from './player.js';
import { playBite, playHowl } from './audio.js';

export const WOLF = 'wolf';
export const SPIDER = 'spider';

export function createEnemy(kind, x, y) {
  const base = {
    kind, x, y, vx: 0, vy: 0, flash: 0, biteCd: 0, dead: false,
    wander: Math.random() * Math.PI * 2, wanderT: 0,
  };
  if (kind === WOLF) return { ...base, hp: 60, maxHp: 60, speed: 128, damage: 11, radius: 15 };
  return { ...base, hp: 40, maxHp: 40, speed: 96, damage: 8, radius: 13 };
}

/** Spawn the night's pack near (but not on top of) the player. */
export function spawnNightPack(game, count) {
  const rng = mulberry32((game.seed + ':night' + game.day).split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 3));
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const r = 420 + rng() * 260;
    let x = clamp(game.player.x + Math.cos(angle) * r, 60, WORLD_W * TILE - 60);
    let y = clamp(game.player.y + Math.sin(angle) * r, 60, WORLD_H * TILE - 60);
    if (!isWalkable(game.world, x, y)) {
      x = game.player.x + 380;
      y = game.player.y;
    }
    const kind = rng() < 0.72 ? WOLF : SPIDER;
    game.enemies.push(createEnemy(kind, x, y));
  }
  playHowl();
}

/** A lone wolf that prowls even in daylight (keeps the day dangerous). */
export function spawnDayWolf(game) {
  const x = clamp(game.player.x + 320, 60, WORLD_W * TILE - 60);
  const y = clamp(game.player.y + 120, 60, WORLD_H * TILE - 60);
  game.enemies.push(createEnemy(WOLF, x, y));
}

function fireNearby(game, x, y) {
  return game.world.structures.some((s) => (s.kind === 'campfire' || s.kind === 'signal' || s.kind === 'torchpost') && dist(s.x, s.y, x, y) < 170);
}

/** Chase, wander, bite. Wolves shy away from firelight; spiders do not care. */
export function updateEnemies(game, dt) {
  const player = game.player;
  for (const e of game.enemies) {
    if (e.dead) continue;
    if (e.flash > 0) e.flash -= dt;
    if (e.biteCd > 0) e.biteCd -= dt;
    const d = dist(e.x, e.y, player.x, player.y);
    const seesPlayer = d < 520;
    let mx = 0;
    let my = 0;
    if (seesPlayer && !(e.kind === WOLF && fireNearby(game, e.x, e.y) && d > 130)) {
      mx = (player.x - e.x) / d;
      my = (player.y - e.y) / d;
      // Spiders lunge in bursts.
      const speed = e.kind === SPIDER ? e.speed * (Math.sin(game.time * 3 + e.wander) > 0.4 ? 1.7 : 0.55) : e.speed;
      e.x += mx * speed * dt;
      e.y += my * speed * dt;
    } else {
      e.wanderT -= dt;
      if (e.wanderT <= 0) {
        e.wander = Math.random() * Math.PI * 2;
        e.wanderT = 1 + Math.random() * 2;
      }
      e.x += Math.cos(e.wander) * e.speed * 0.35 * dt;
      e.y += Math.sin(e.wander) * e.speed * 0.35 * dt;
    }
    if (!isWalkable(game.world, e.x, e.y) || blockedByWall(game.world, e.x, e.y)) {
      e.x -= mx * e.speed * dt * 2;
      e.y -= my * e.speed * dt * 2;
      e.wander = Math.random() * Math.PI * 2;
    }
    e.x = clamp(e.x, 24, WORLD_W * TILE - 24);
    e.y = clamp(e.y, 24, WORLD_H * TILE - 24);
    if (d < 30 && e.biteCd <= 0) {
      hurtPlayer(game, e.damage);
      e.biteCd = 0.9;
      playBite();
      game.floaters.push({ x: player.x, y: player.y - 34, text: `-${e.damage} HP`, life: 0.9, color: '#ff6b5e' });
    }
  }
  game.enemies = game.enemies.filter((e) => !e.dead);
}

/** At dawn the pack gives up and slips back into the treeline. */
export function clearNightEnemies(game) {
  game.enemies = [];
}
