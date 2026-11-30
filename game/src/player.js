// The survivor: movement, gathering swings, eating, stamina and vitals.
import { clamp, dist } from './rng.js';
import { isWalkable, blockedByWall, nearestNode, hitNode, TILE } from './world.js';
import { addLoot } from './crafting.js';
import { playChop, playStoneHit, playPickup, playEat } from './audio.js';

export const PLAYER_RADIUS = 16;
export const SWING_RANGE = 78;
export const SWING_ARC = 1.15;

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, face: 1, moving: false,
    health: 100, maxHealth: 100,
    hunger: 100, maxHunger: 100,
    stamina: 100, maxStamina: 100,
    inventory: { wood: 0, stone: 0, berries: 2, fibre: 0, meat: 0 },
    hasAxe: false, hasTorch: false, torchOn: false,
    swing: 0, swingCd: 0, hurtFlash: 0, gatherCount: 0, kills: 0,
  };
}

/** Move the player with a normalised direction; sprint drains stamina. */
export function movePlayer(player, world, dx, dy, dt, sprinting) {
  const speed = sprinting && player.stamina > 1 ? 235 : 165;
  const len = Math.hypot(dx, dy);
  player.moving = len > 0.01;
  if (!player.moving) return;
  if (sprinting && player.stamina > 1) player.stamina = Math.max(0, player.stamina - 26 * dt);
  const nx = player.x + (dx / len) * speed * dt;
  const ny = player.y + (dy / len) * speed * dt;
  if (dx !== 0) player.face = dx > 0 ? 1 : -1;
  if (tryStep(player, world, nx, player.y)) player.x = nx;
  if (tryStep(player, world, player.x, ny)) player.y = ny;
}

function tryStep(player, world, x, y) {
  if (!isWalkable(world, x, y)) return false;
  if (blockedByWall(world, x, y)) return false;
  if (!isWalkable(world, x + PLAYER_RADIUS * Math.sign(x - player.x || 1), y)) return false;
  return true;
}

/** Swing the axe toward (`tx`,`ty`): harvest a node or hit an enemy. */
export function swingAxe(game, tx, ty) {
  const player = game.player;
  if (player.swingCd > 0 || game.screen !== 'play') return false;
  player.swingCd = player.hasAxe ? 0.3 : 0.45;
  player.swing = 0.22;
  const angle = Math.atan2(ty - player.y, tx - player.x);
  player.face = Math.cos(angle) >= 0 ? 1 : -1;
  const damage = player.hasAxe ? 2 : 1;
  const node = nearestNode(game.world, player.x, player.y, SWING_RANGE + 26);
  if (node) {
    const nodeAngle = Math.atan2(node.y - player.y, node.x - player.x);
    let diff = Math.abs(nodeAngle - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < SWING_ARC + 0.5) {
      if (node.kind === 'rock') playStoneHit(); else playChop();
      const loot = hitNode(game.world, node, damage);
      spawnChips(game, node.x, node.y, node.kind);
      if (loot) {
        addLoot(player.inventory, loot);
        player.gatherCount += 1;
        playPickup();
        game.floaters.push({ x: node.x, y: node.y - 20, text: lootText(loot), life: 1.1, color: '#ffe9a8' });
      }
      return true;
    }
  }
  // Otherwise the swing is a weapon: hurt the closest enemy in the arc.
  let best = null;
  let bestD = SWING_RANGE + 30;
  for (const e of game.enemies) {
    const d = dist(e.x, e.y, player.x, player.y);
    if (d > bestD) continue;
    const ea = Math.atan2(e.y - player.y, e.x - player.x);
    let diff = Math.abs(ea - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < SWING_ARC + 0.6) {
      best = e;
      bestD = d;
    }
  }
  if (best) {
    best.hp -= player.hasAxe ? 34 : 20;
    best.flash = 0.18;
    best.x += Math.cos(angle) * 14;
    best.y += Math.sin(angle) * 14;
    spawnChips(game, best.x, best.y, 'hit');
    playStoneHit();
    if (best.hp <= 0) {
      best.dead = true;
      player.kills += 1;
      addLoot(player.inventory, { meat: 2 });
      game.floaters.push({ x: best.x, y: best.y - 18, text: '+2 meat', life: 1.2, color: '#ffb3a0' });
    }
    return true;
  }
  playChop();
  return true;
}

function lootText(loot) {
  return Object.entries(loot).map(([res, n]) => `+${n} ${res}`).join('  ');
}

function spawnChips(game, x, y, kind) {
  const colors = { tree: ['#7a5a2e', '#4d7a35', '#a8d06a'], rock: ['#9aa0a8', '#6b7280'], berry: ['#c0392b', '#e74c3c'], fibre: ['#c9d66b', '#8fae4a'], hit: ['#ff5a4e', '#ffd166'] };
  const palette = colors[kind] || colors.tree;
  for (let i = 0; i < 10; i += 1) {
    game.particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 180, vy: -Math.random() * 140 - 30,
      life: 0.55 + Math.random() * 0.3, maxLife: 0.85,
      size: 2 + Math.random() * 3, color: palette[i % palette.length],
    });
  }
}

/** Eat `food`: berries restore hunger, meat restores more. */
export function eatFood(game, food) {
  const player = game.player;
  if (food === 'berries' && player.inventory.berries > 0) {
    player.inventory.berries -= 1;
    player.hunger = clamp(player.hunger + 26, 0, player.maxHunger);
    playEat();
    game.floaters.push({ x: player.x, y: player.y - 30, text: '+26 food', life: 1, color: '#ff9db1' });
    return true;
  }
  if (food === 'meat' && player.inventory.meat > 0) {
    player.inventory.meat -= 1;
    player.hunger = clamp(player.hunger + 55, 0, player.maxHunger);
    player.health = clamp(player.health + 8, 0, player.maxHealth);
    playEat();
    game.floaters.push({ x: player.x, y: player.y - 30, text: '+55 food', life: 1, color: '#ffb3a0' });
    return true;
  }
  return false;
}

/** Use a bandage from the inventory (heals 35). */
export function useBandage(game) {
  const player = game.player;
  if (player.health >= player.maxHealth) return false;
  player.health = clamp(player.health + 35, 0, player.maxHealth);
  game.floaters.push({ x: player.x, y: player.y - 30, text: '+35 health', life: 1, color: '#7dff9b' });
  return true;
}

/** Drain hunger and stamina over time; starvation hurts. */
export function updateVitals(game, dt) {
  const player = game.player;
  player.hunger = Math.max(0, player.hunger - dt * 0.55);
  if (!player.moving) player.stamina = clamp(player.stamina + 14 * dt, 0, player.maxStamina);
  if (player.hunger <= 0) {
    player.health = Math.max(0, player.health - dt * 2.2);
  } else if (player.hunger > 55 && player.health < player.maxHealth) {
    const nearFire = game.world.structures.some((s) => (s.kind === 'campfire' || s.kind === 'signal') && dist(s.x, s.y, player.x, player.y) < 190);
    player.health = clamp(player.health + dt * (nearFire ? 3.2 : 1.1), 0, player.maxHealth);
  }
  if (player.swingCd > 0) player.swingCd -= dt;
  if (player.swing > 0) player.swing -= dt;
  if (player.hurtFlash > 0) player.hurtFlash -= dt;
}

/** Damage the player (wolf bite, starvation is handled in updateVitals). */
export function hurtPlayer(game, amount) {
  const player = game.player;
  if (player.hurtFlash > 0.4) return;
  player.health = Math.max(0, player.health - amount);
  player.hurtFlash = 0.6;
}
