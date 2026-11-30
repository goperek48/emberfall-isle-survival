// Deterministic screenshot scenes for Emberfall Isle. Each scene plays the
// real rules forward from a fresh world (or stages a rich state directly),
// so every screenshot is a frame a real game actually reaches.
import { mulberry32 } from './rng.js';
import { placeStructure, STRUCTURE_CAMPFIRE, STRUCTURE_SIGNAL, STRUCTURE_TORCH, STRUCTURE_WALL, nearestNode } from './world.js';
import { addLoot } from './crafting.js';
import { createEnemy, WOLF } from './enemies.js';
import { swingAxe } from './player.js';

function giveStarterKit(game) {
  addLoot(game.player.inventory, { wood: 14, stone: 9, berries: 6, fibre: 5, meat: 1 });
  game.player.gatherCount = 7;
}

function buildCamp(game) {
  const p = game.player;
  placeStructure(game.world, STRUCTURE_CAMPFIRE, p.x + 130, p.y - 40);
  placeStructure(game.world, STRUCTURE_TORCH, p.x + 90, p.y + 80);
}

/** Stage the named scene on a fresh game; returns the screen to show. */
export function stageShot(name, game) {
  const rng = mulberry32(game.seed.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 11));
  game.screen = 'play';
  game.craftOpen = false;
  if (name === 'night') {
    // Mid-night: campfire blazing, torch lit, three wolves closing in.
    game.day = 2;
    game.cycleT = 0.8;
    game.isNight = true;
    giveStarterKit(game);
    buildCamp(game);
    game.player.hasTorch = true;
    game.player.torchOn = true;
    game.player.hunger = 62;
    const p = game.player;
    for (let i = 0; i < 3; i += 1) {
      const a = -0.6 + i * 0.7;
      game.enemies.push(createEnemy(WOLF, p.x + Math.cos(a) * 260, p.y + Math.sin(a) * 190));
    }
    game.objective = 'Night 2 — stay by the fire, the wolves are hunting';
    return 'play';
  }
  if (name === 'craft') {
    // Bright day with the crafting menu open, campfire + wall already built.
    game.day = 3;
    game.cycleT = 0.3;
    game.isNight = false;
    giveStarterKit(game);
    buildCamp(game);
    placeStructure(game.world, STRUCTURE_WALL, game.player.x + 190, game.player.y - 90);
    placeStructure(game.world, STRUCTURE_WALL, game.player.x + 190, game.player.y - 30);
    game.player.hasAxe = true;
    game.player.hasTorch = true;
    game.craftOpen = true;
    game.objective = 'Day 3 — craft an axe, a torch, a signal fire';
    return 'play';
  }
  if (name === 'win') {
    // Day 5, midday: the signal fire roars beside the survivor, rescue coming.
    // Staged on the play screen (not the end screen) so the fire stays visible.
    game.day = 5;
    game.cycleT = 0.5;
    game.isNight = false;
    giveStarterKit(game);
    buildCamp(game);
    placeStructure(game.world, STRUCTURE_SIGNAL, game.player.x + 150, game.player.y - 60);
    game.player.hasAxe = true;
    game.player.hasTorch = true;
    game.player.kills = 4;
    game.player.gatherCount = 21;
    game.player.health = 88;
    game.player.hunger = 71;
    game.signalLit = true;
    game.banner = { title: 'SIGNAL FIRE LIT!', sub: 'Dawn of Day 5 — the rescue ship is coming!' };
    game.bannerT = 999;
    game.objective = 'Day 5 — the signal fire is lit. Rescue is coming!';
    return 'play';
  }
  // Default: 'day' — midday, gathering by a campfire, a lone wolf prowling.
  game.day = 1;
  game.cycleT = 0.3;
  game.isNight = false;
  giveStarterKit(game);
  buildCamp(game);
  game.player.hasAxe = true;
  const p = game.player;
  // Swing once at a nearby tree so chips fly in the frame.
  const node = nearestNode(game.world, p.x, p.y, 260);
  if (node) {
    p.x = node.x - 70;
    p.y = node.y + 10;
    swingAxe(game, node.x, node.y);
  }
  game.enemies.push(createEnemy(WOLF, p.x + 330, p.y - 150));
  game.objective = 'Day 1 — gather wood & stone, build a campfire before night';
  return 'play';
}
