// The island of Emberfall Isle: tile ground, a lake, and the gatherable nodes
// (trees, rocks, berry bushes, fibre grass) plus player-built structures.
import { clamp, dist, mulberry32 } from './rng.js';

export const TILE = 48;
export const WORLD_W = 64;
export const WORLD_H = 42;

export const TILE_GRASS = 0;
export const TILE_SAND = 1;
export const TILE_WATER = 2;
export const TILE_FOREST = 3;
export const TILE_ROCKGROUND = 4;

export const NODE_TREE = 'tree';
export const NODE_ROCK = 'rock';
export const NODE_BERRY = 'berry';
export const NODE_FIBRE = 'fibre';

export const STRUCTURE_CAMPFIRE = 'campfire';
export const STRUCTURE_WALL = 'wall';
export const STRUCTURE_SIGNAL = 'signal';
export const STRUCTURE_TORCH = 'torchpost';

/** Build a fresh island from `seedText`. */
export function createWorld(seedText) {
  const rng = mulberry32(seedText.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7));
  const tiles = new Uint8Array(WORLD_W * WORLD_H);
  const shade = new Float32Array(WORLD_W * WORLD_H);
  for (let y = 0; y < WORLD_H; y += 1) {
    for (let x = 0; x < WORLD_W; x += 1) {
      const edge = Math.min(x, y, WORLD_W - 1 - x, WORLD_H - 1 - y);
      let t = TILE_GRASS;
      if (edge <= 1) t = TILE_SAND;
      if (edge === 0) t = TILE_WATER;
      // The lake in the north-west quarter.
      const dx = x - 14;
      const dy = y - 10;
      if (dx * dx + dy * dy < 42) t = TILE_WATER;
      if (t === TILE_GRASS && rng() < 0.16) t = TILE_FOREST;
      if (t === TILE_GRASS && rng() < 0.05) t = TILE_ROCKGROUND;
      tiles[y * WORLD_W + x] = t;
      shade[y * WORLD_W + x] = rng();
    }
  }
  const world = { tiles, shade, nodes: [], structures: [], seedText };
  // Scatter gatherable nodes, keeping the spawn clearing free.
  const spawnX = WORLD_W * TILE / 2;
  const spawnY = WORLD_H * TILE / 2;
  const scatter = (kind, count, minEdge) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard += 1;
      const x = Math.floor(rng() * (WORLD_W - 2 * minEdge)) + minEdge;
      const y = Math.floor(rng() * (WORLD_H - 2 * minEdge)) + minEdge;
      const px = x * TILE + TILE / 2;
      const py = y * TILE + TILE / 2;
      if (tileAt(world, px, py) === TILE_WATER) continue;
      if (dist(px, py, spawnX, spawnY) < 190) continue;
      if (world.nodes.some((n) => dist(n.x, n.y, px, py) < 56)) continue;
      world.nodes.push({ kind, x: px, y: py, hp: kind === NODE_ROCK ? 4 : 3, maxHp: kind === NODE_ROCK ? 4 : 3, sway: rng() * Math.PI * 2 });
      placed += 1;
    }
  };
  scatter(NODE_TREE, 90, 2);
  scatter(NODE_ROCK, 46, 2);
  scatter(NODE_BERRY, 34, 2);
  scatter(NODE_FIBRE, 40, 2);
  return world;
}

/** Tile id at pixel coordinates (water outside the island). */
export function tileAt(world, px, py) {
  const tx = Math.floor(px / TILE);
  const ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return TILE_WATER;
  return world.tiles[ty * WORLD_W + tx];
}

/** True when pixel coordinates are walkable ground (not water). */
export function isWalkable(world, px, py) {
  return tileAt(world, px, py) !== TILE_WATER;
}

/** True when a wall structure blocks the given pixel point. */
export function blockedByWall(world, px, py) {
  return world.structures.some((s) => s.kind === STRUCTURE_WALL && Math.abs(s.x - px) < 26 && Math.abs(s.y - py) < 26);
}

/** All living nodes within `radius` of a point, nearest first. */
export function nodesNear(world, px, py, radius) {
  return world.nodes
    .filter((n) => n.hp > 0 && dist(n.x, n.y, px, py) <= radius)
    .sort((a, b) => dist(a.x, a.y, px, py) - dist(b.x, b.y, px, py));
}

/** The nearest living node of any kind within `radius`, or null. */
export function nearestNode(world, px, py, radius) {
  const near = nodesNear(world, px, py, radius);
  return near.length > 0 ? near[0] : null;
}

/** Damage a node; returns the resource it yields, or null when it survives. */
export function hitNode(world, node, damage) {
  node.hp -= damage;
  if (node.hp > 0) return null;
  const yields = {
    [NODE_TREE]: { wood: 3 },
    [NODE_ROCK]: { stone: 3 },
    [NODE_BERRY]: { berries: 4 },
    [NODE_FIBRE]: { fibre: 3 },
  };
  return yields[node.kind] || null;
}

/** Regrow a few nodes each dawn so the island never runs dry. */
export function regrowNodes(world, rng) {
  const living = world.nodes.filter((n) => n.hp > 0).length;
  if (living > 150) return;
  const kinds = [NODE_TREE, NODE_TREE, NODE_ROCK, NODE_BERRY, NODE_FIBRE];
  for (let i = 0; i < 6; i += 1) {
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const x = (4 + rng() * (WORLD_W - 8)) * TILE;
    const y = (4 + rng() * (WORLD_H - 8)) * TILE;
    if (tileAt(world, x, y) === TILE_WATER) continue;
    if (world.nodes.some((n) => n.hp > 0 && dist(n.x, n.y, x, y) < 60)) continue;
    world.nodes.push({ kind, x, y, hp: 3, maxHp: 3, sway: rng() * Math.PI * 2 });
  }
}

/** Place a player-built structure; returns the structure record. */
export function placeStructure(world, kind, x, y) {
  const s = { kind, x, y, lit: kind !== STRUCTURE_WALL, age: 0 };
  world.structures.push(s);
  return s;
}

/** Find the nearest structure of `kind` within `radius` of a point. */
export function nearestStructure(world, kind, px, py, radius) {
  let best = null;
  let bestD = radius;
  for (const s of world.structures) {
    if (s.kind !== kind) continue;
    const d = dist(s.x, s.y, px, py);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/** All light sources: campfires, signal fire, torch posts (with radius). */
export function lightSources(world) {
  const out = [];
  for (const s of world.structures) {
    if (s.kind === STRUCTURE_CAMPFIRE) out.push({ x: s.x, y: s.y, r: 210, warm: 1 });
    if (s.kind === STRUCTURE_SIGNAL) out.push({ x: s.x, y: s.y, r: 300, warm: 1 });
    if (s.kind === STRUCTURE_TORCH) out.push({ x: s.x, y: s.y, r: 150, warm: 0 });
  }
  return out;
}

/** World pixel size. */
export function worldPixelSize() {
  return { w: WORLD_W * TILE, h: WORLD_H * TILE };
}
