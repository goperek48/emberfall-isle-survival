// Emberfall Isle — main loop, input, day/night clock, win/lose rules, and the
// ?shot= / ?selftest=1 hooks used for screenshots and verification.
import { createWorld, regrowNodes, placeStructure, nearestStructure, STRUCTURE_CAMPFIRE, STRUCTURE_SIGNAL, STRUCTURE_TORCH, STRUCTURE_WALL, worldPixelSize } from './world.js';
import { createPlayer, movePlayer, swingAxe, eatFood, useBandage, updateVitals } from './player.js';
import { spawnNightPack, spawnDayWolf, updateEnemies, clearNightEnemies } from './enemies.js';
import { RECIPES, canCraft, spendCost } from './crafting.js';
import { render, VIEW_W, VIEW_H } from './render.js';
import { stageShot } from './shots.js';
import { hashSeed, mulberry32, clamp } from './rng.js';
import { ensureAudio, setMuted, playCraft, playPickup, playWin, playLose, playDawn, playHowl, playCrackle, startAmbience } from './audio.js';

const DAY_LEN = 75; // seconds of daylight per day
const NIGHT_LEN = 45; // seconds of night per day
const CYCLE_LEN = DAY_LEN + NIGHT_LEN;
const WIN_DAY = 5;

const params = new URLSearchParams(window.location.search);
const seedText = params.get('seed') || 'emberfall-1';
const shotName = params.get('shot') || '';
const selftest = params.get('selftest') === '1';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const game = {
  ctx, seed: seedText,
  world: null, player: null,
  enemies: [], particles: [], floaters: [],
  day: 1, cycleT: 0.25, isNight: false, time: 0,
  screen: 'title', craftOpen: false, craftRects: [],
  objective: 'Day 1 — gather wood & stone, build a campfire before night',
  toast: '', toastT: 0, signalLit: false, winT: 0, banner: null, bannerT: 0,
  nightSpawned: false, dayWolfSpawned: false, keys: {},
};

function showToast(text) {
  game.toast = text;
  game.toastT = 2.6;
}

function resetGame() {
  game.world = createWorld(seedText);
  const size = worldPixelSize();
  game.player = createPlayer(size.w / 2, size.h / 2);
  game.enemies = [];
  game.particles = [];
  game.floaters = [];
  game.day = 1;
  game.cycleT = 0.22;
  game.isNight = false;
  game.time = 0;
  game.screen = 'play';
  game.craftOpen = false;
  game.objective = 'Day 1 — gather wood & stone, build a campfire before night';
  game.toast = '';
  game.toastT = 0;
  game.banner = null;
  game.bannerT = 0;
  game.signalLit = false;
  game.winT = 0;
  game.nightSpawned = false;
  game.dayWolfSpawned = false;
  showToast('Shipwrecked on Emberfall Isle — gather before nightfall!');
}

/** Try to craft recipe `r`: pay, apply, and place structures in the world. */
function craftRecipe(r) {
  const p = game.player;
  if (!canCraft(p.inventory, r)) {
    showToast(`Not enough for ${r.name} — keep gathering!`);
    return false;
  }
  if (r.id === 'bandage' && p.health >= p.maxHealth) {
    showToast('Already at full health — save the bandage.');
    return false;
  }
  spendCost(p.inventory, r);
  playCraft();
  if (r.id === 'torch') {
    p.hasTorch = true;
    p.torchOn = true;
    showToast('Torch crafted — press F to raise or lower it.');
  } else if (r.id === 'axe') {
    p.hasAxe = true;
    showToast('Stone Axe crafted — gather twice as fast!');
  } else if (r.id === 'bandage') {
    useBandage(game);
    showToast('Bandage used — +35 health.');
  } else if (r.structure) {
    const s = placeStructure(game.world, r.structure, p.x + 70 * p.face, p.y + 46);
    if (r.id === 'signal') {
      game.signalLit = true;
      showToast('Signal fire lit! Survive to dawn of Day 5 to be rescued.');
    } else if (r.id === 'campfire') {
      showToast('Campfire built — warmth, light, safety.');
    } else {
      showToast(`${r.name} built.`);
    }
    return true;
  }
  return true;
}

/** One fixed update step. */
function update(dt) {
  game.time += dt;
  if (game.screen !== 'play') return;
  // Day/night clock.
  const prevCycle = game.cycleT;
  game.cycleT += dt / CYCLE_LEN;
  if (game.cycleT >= 1) {
    game.cycleT -= 1;
    game.day += 1;
    game.nightSpawned = false;
    game.dayWolfSpawned = false;
    regrowNodes(game.world, mulberry32(hashSeed(seedText + ':dawn' + game.day)));
    playDawn();
    if (game.day >= WIN_DAY && game.signalLit) {
      game.screen = 'win';
      playWin();
      return;
    }
    showToast(`Day ${game.day} dawns — ${game.day >= WIN_DAY ? 'the rescue ship passes today!' : 'keep gathering, keep building.'}`);
  }
  const wasNight = game.isNight;
  game.isNight = game.cycleT >= DAY_LEN / CYCLE_LEN;
  if (game.isNight && !wasNight) {
    playHowl();
    showToast('Night falls — wolves hunt. Stay near firelight!');
    if (!game.nightSpawned) {
      spawnNightPack(game, 2 + Math.min(3, game.day));
      game.nightSpawned = true;
    }
  }
  if (!game.isNight && wasNight) {
    clearNightEnemies(game);
    showToast('Dawn breaks — the pack retreats. Gather while it is light.');
  }
  if (!game.isNight && !game.dayWolfSpawned && game.cycleT > 0.4 && game.day >= 2) {
    spawnDayWolf(game);
    game.dayWolfSpawned = true;
  }
  // Movement.
  const k = game.keys;
  let dx = (k['arrowright'] || k['d'] ? 1 : 0) - (k['arrowleft'] || k['a'] ? 1 : 0);
  let dy = (k['arrowdown'] || k['s'] ? 1 : 0) - (k['arrowup'] || k['w'] ? 1 : 0);
  movePlayer(game.player, game.world, dx, dy, dt, !!(k['shift']));
  updateVitals(game, dt);
  updateEnemies(game, dt);
  // Campfire crackle ambience.
  if (Math.random() < dt * 0.7) {
    const near = nearestStructure(game.world, STRUCTURE_CAMPFIRE, game.player.x, game.player.y, 260);
    if (near) playCrackle();
  }
  // Particles and floaters.
  for (const pt of game.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 320 * dt;
    pt.life -= dt;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
  for (const f of game.floaters) {
    f.y -= 26 * dt;
    f.life -= dt;
  }
  game.floaters = game.floaters.filter((f) => f.life > 0);
  if (game.toastT > 0) game.toastT -= dt;
  if (game.bannerT > 0 && game.bannerT < 900) game.bannerT -= dt;
  // Cook meat near a lit campfire: raw meat becomes a hearty meal over time.
  const fire = nearestStructure(game.world, STRUCTURE_CAMPFIRE, game.player.x, game.player.y, 150);
  if (fire && game.player.inventory.meat > 0 && Math.random() < dt * 0.2) {
    game.player.hunger = clamp(game.player.hunger + 1, 0, 100);
  }
  // Lose conditions.
  if (game.player.health <= 0) {
    game.screen = 'over';
    playLose();
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.craftOpen || game.screen !== 'play') update(dt);
  else {
    game.time += dt;
    if (game.toastT > 0) game.toastT -= dt;
  }
  render(game);
  requestAnimationFrame(frame);
}

// ---- Input ----
const keyName = (e) => e.key.toLowerCase();

window.addEventListener('keydown', (e) => {
  const k = keyName(e);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  ensureAudio();
  game.keys[k] = true;
  if (k === 'enter' && game.screen === 'title') {
    resetGame();
    startAmbience();
    return;
  }
  if (k === 'r' && (game.screen === 'over' || game.screen === 'win')) {
    resetGame();
    return;
  }
  if (k === 'p' || k === 'escape') {
    if (game.screen === 'play') {
      game.craftOpen = false;
      game.screen = 'pause';
    } else if (game.screen === 'pause') game.screen = 'play';
    return;
  }
  if (k === 'm') {
    setMuted(!document.body.dataset.muted);
    document.body.dataset.muted = document.body.dataset.muted === 'true' ? 'false' : 'true';
    return;
  }
  if (game.screen !== 'play') return;
  if (k === 'c') {
    game.craftOpen = !game.craftOpen;
    return;
  }
  if (game.craftOpen) {
    const r = RECIPES.find((rec) => rec.key === k);
    if (r) craftRecipe(r);
    return;
  }
  if (k === ' ') {
    swingAxe(game, game.player.x + game.player.face * 60, game.player.y);
  } else if (k === 'e') {
    const node = game.world.nodes.find((n) => n.hp > 0 && Math.hypot(n.x - game.player.x, n.y - game.player.y) < 90);
    if (node) swingAxe(game, node.x, node.y);
    else showToast('Nothing to gather here — walk up to a tree, rock, bush or grass.');
  } else if (k === '1') eatFood(game, 'berries');
  else if (k === '2') eatFood(game, 'meat');
  else if (k === '3') {
    craftRecipe(RECIPES.find((rec) => rec.id === 'bandage'));
  } else if (k === 'f' && game.player.hasTorch) {
    game.player.torchOn = !game.player.torchOn;
    showToast(game.player.torchOn ? 'Torch raised.' : 'Torch lowered.');
  }
});

window.addEventListener('keyup', (e) => {
  game.keys[keyName(e)] = false;
});

canvas.addEventListener('mousedown', (e) => {
  ensureAudio();
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (VIEW_W / rect.width);
  const my = (e.clientY - rect.top) * (VIEW_H / rect.height);
  if (game.screen === 'title') {
    resetGame();
    startAmbience();
    return;
  }
  if (game.screen === 'over' || game.screen === 'win') {
    resetGame();
    return;
  }
  if (game.screen === 'pause') {
    game.screen = 'play';
    return;
  }
  if (game.craftOpen) {
    for (const r of game.craftRects) {
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
        craftRecipe(r.recipe);
        return;
      }
    }
    game.craftOpen = false;
    return;
  }
  // Click in the world: swing toward that point.
  const cam = game.cam || { x: 0, y: 0 };
  swingAxe(game, mx + cam.x, my + cam.y);
});

// ---- Boot ----
resetGame();
if (shotName) {
  // Deterministic staged scene for screenshots: the real rules, a fixed frame.
  game.screen = 'title';
  resetGame();
  stageShot(shotName, game);
  render(game);
} else {
  game.screen = 'title';
}
requestAnimationFrame(frame);

// ---- Self-test hook (?selftest=1): run 600 simulated ticks, report in title. ----
if (selftest) {
  try {
    resetGame();
    game.screen = 'play';
    const before = { x: game.player.x, y: game.player.y, day: game.day };
    game.keys['d'] = true;
    for (let i = 0; i < 600; i += 1) {
      update(1 / 60);
      if (i === 300) game.keys['d'] = false;
      if (i === 200) swingAxe(game, game.player.x + 60, game.player.y);
      if (i === 400) eatFood(game, 'berries');
    }
    const moved = Math.abs(game.player.x - before.x) > 5;
    const ok = moved && game.player.health > 0 && game.day >= 1 && game.time > 0;
    document.title = ok ? `SELFTEST PASS moved=${moved} hp=${Math.round(game.player.health)} day=${game.day}` : 'SELFTEST FAIL';
    document.body.dataset.selftest = document.title;
  } catch (err) {
    document.title = `SELFTEST FAIL ${err.message}`;
    document.body.dataset.selftest = document.title;
  }
}
