// Crafting for Emberfall Isle: recipes that turn gathered resources into the
// tools and shelter that answer the night.
import { STRUCTURE_CAMPFIRE, STRUCTURE_SIGNAL, STRUCTURE_TORCH, STRUCTURE_WALL } from './world.js';

export const RECIPES = [
  {
    id: 'campfire', name: 'Campfire', key: '1',
    desc: 'Warm light. Heals you nearby, keeps wolves back, cooks meat.',
    cost: { wood: 5, stone: 3 }, structure: STRUCTURE_CAMPFIRE, place: true,
  },
  {
    id: 'torch', name: 'Torch', key: '2',
    desc: 'A hand torch. Carried light that pushes back the dark.',
    cost: { wood: 2, fibre: 1 }, structure: null, place: false, equip: 'torch',
  },
  {
    id: 'axe', name: 'Stone Axe', key: '3',
    desc: 'Sharper edge. Gather twice as fast, hit twice as hard.',
    cost: { wood: 3, stone: 2 }, structure: null, place: false, equip: 'axe',
  },
  {
    id: 'wall', name: 'Palisade Wall', key: '4',
    desc: 'Staked logs. Wolves cannot pass through it.',
    cost: { wood: 8 }, structure: STRUCTURE_WALL, place: true,
  },
  {
    id: 'bandage', name: 'Bandage', key: '5',
    desc: 'Fibre and berries. Restores 35 health at once.',
    cost: { fibre: 2, berries: 1 }, structure: null, place: false, equip: 'bandage',
  },
  {
    id: 'signal', name: 'Signal Fire', key: '6',
    desc: 'The rescue beacon. Light it and survive to dawn of Day 5 to win.',
    cost: { wood: 10, stone: 5, fibre: 3 }, structure: STRUCTURE_SIGNAL, place: true,
  },
];

/** True when the inventory holds every cost of `recipe`. */
export function canCraft(inventory, recipe) {
  return Object.entries(recipe.cost).every(([res, n]) => (inventory[res] || 0) >= n);
}

/** Remove a recipe's cost from the inventory. */
export function spendCost(inventory, recipe) {
  for (const [res, n] of Object.entries(recipe.cost)) inventory[res] -= n;
}

/** Add `loot` ({wood, stone, ...}) into the inventory. */
export function addLoot(inventory, loot) {
  for (const [res, n] of Object.entries(loot)) inventory[res] = (inventory[res] || 0) + n;
}

/** Human-readable cost string, e.g. "5 wood · 3 stone". */
export function costText(recipe) {
  return Object.entries(recipe.cost).map(([res, n]) => `${n} ${res}`).join(' · ');
}
