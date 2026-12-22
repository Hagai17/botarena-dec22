// The built-in bot strategies. A bot is a plain object with a bid(state)
// function: it receives only the visible state (order size, price ceiling,
// its own capacity left, orders left, its seat) and returns an integer bid
// or null to pass. Every bot here is deterministic for a given seed.

import { botRandomFor } from './seeded-rng-and-orders.js';

/** The visible state handed to bid(state); see developer page for the contract. */
export function visibleStateFor({ seed, order, ordersLeft, capacityLeft, seat }) {
  return {
    seed,
    orderIndex: order.index,
    ordersLeft,
    size: order.size,
    ceiling: order.ceiling,
    cost: order.cost,
    capacityLeft,
    seat,
    seatPriority: 'A',
  };
}

function canBid(state) {
  return state.capacityLeft >= state.size && state.ceiling > state.cost;
}
function clampBid(state, bid) {
  if (!canBid(state)) return null;
  const rounded = Math.round(bid);
  if (rounded <= state.cost) return state.cost + 1 <= state.ceiling ? state.cost + 1 : null;
  return Math.min(rounded, state.ceiling);
}

/** Sprint: bids just above cost to win volume before its capacity runs out. */
export function makeSprintBot(headroomShare = 0.32) {
  return function sprintBid(state) {
    if (!canBid(state)) return null;
    const headroom = state.ceiling - state.cost;
    return clampBid(state, state.cost + Math.max(2, Math.round(headroom * headroomShare)));
  };
}

/** Marge: bids for margin, keeping a fixed share of the ceiling headroom. */
export function makeMargeBot(headroomShare = 0.72) {
  return function margeBid(state) {
    if (!canBid(state)) return null;
    const headroom = state.ceiling - state.cost;
    if (headroom < 2) return null;
    return clampBid(state, state.cost + Math.max(1, Math.ceil(headroom * headroomShare)));
  };
}

/** Taktik: adapts to remaining capacity and orders left; saves scarce units. */
export function makeTaktikBot({ passDensity = 0.8, aggression = 0.5 } = {}) {
  return function taktikBid(state) {
    if (!canBid(state)) return null;
    const headroom = state.ceiling - state.cost;
    const marginPerUnit = headroom / state.size;
    const capacityPerOrderLeft = state.capacityLeft / Math.max(1, state.ordersLeft);
    // Endgame: capacity that would expire unused is spent cheaply.
    if (state.ordersLeft <= 4 && state.capacityLeft >= state.size * state.ordersLeft * 0.6) {
      return clampBid(state, state.cost + 1);
    }
    // Scarce capacity is saved for orders that pay well per unit.
    if (marginPerUnit < passDensity && state.ordersLeft > 8 && capacityPerOrderLeft < 1.6) return null;
    const pressure = Math.min(1, state.capacityLeft / Math.max(1, state.ordersLeft * 2.2));
    const share = 0.78 - aggression * pressure;
    return clampBid(state, state.cost + Math.max(1, Math.round(headroom * share)));
  };
}

/** Zufall-fix: seeded pseudo-random bids; same seed, same bids, every time. */
export function makeZufallFixBot(botId = 'zufall-fix', passChance = 0.15) {
  return function zufallFixBid(state) {
    if (!canBid(state)) return null;
    const roll = botRandomFor(state.seed, botId, state.orderIndex, state.seat);
    if (roll < passChance) return null;
    const span = state.ceiling - state.cost;
    return state.cost + 1 + Math.floor(((roll - passChance) / (1 - passChance)) * span);
  };
}

/** Kapitaen: ranks orders by margin per capacity unit and bids in tiers. */
export function makeKapitaenBot() {
  return function kapitaenBid(state) {
    if (!canBid(state)) return null;
    const headroom = state.ceiling - state.cost;
    const density = headroom / state.size;
    if (density >= 3) return clampBid(state, state.cost + Math.ceil(headroom * 0.42));
    if (density >= 1.6) return clampBid(state, state.cost + Math.ceil(headroom * 0.6));
    if (state.ordersLeft <= 6) return clampBid(state, state.cost + Math.ceil(headroom * 0.8));
    return null;
  };
}

/** Sparfuchs: passes almost everything, pounces only on rich small orders. */
export function makeSparfuchsBot(minHeadroom = 6) {
  return function sparfuchsBid(state) {
    if (!canBid(state)) return null;
    const headroom = state.ceiling - state.cost;
    const late = state.ordersLeft <= 5;
    if (!late && (headroom < minHeadroom || state.size > 3)) return null;
    return clampBid(state, state.ceiling - 1);
  };
}

function defineBot(id, name, style, color, description, bid) {
  return { id, name, style, color, description, bid };
}

/** Six deterministic reference bots shipped with the app. */
export const BUILT_IN_BOTS = [
  defineBot('sprint', 'Sprint', 'low bid · volume', '#22d3ee',
    'Bids about a third of the headroom to win volume before capacity runs out.', makeSprintBot(0.32)),
  defineBot('marge', 'Marge', 'margin first', '#f59e0b',
    'Keeps about 72% of the headroom above cost; wins fewer, richer orders.', makeMargeBot(0.72)),
  defineBot('taktik', 'Taktik', 'adaptive capacity', '#a78bfa',
    'Adapts to capacity left and orders left; saves scarce units, spends late.', makeTaktikBot()),
  defineBot('zufall-fix', 'Zufall-fix', 'seeded pseudo-random', '#34d399',
    'Pseudo-random bids from the duel seed — wild, but perfectly replayable.', makeZufallFixBot()),
  defineBot('kapitaen', 'Kapitän', 'margin per unit', '#f472b6',
    'Tiers bids by margin per capacity unit; passes thin orders early.', makeKapitaenBot()),
  defineBot('sparfuchs', 'Sparfuchs', 'patient sniper', '#facc15',
    'Passes unless a small order pays richly, then bids just under ceiling.', makeSparfuchsBot(6)),
];

/**
 * Two versions of every bot for the version-comparison screen. Version 2 is
 * the same idea with one tuned knob, so changed orders are easy to explain.
 */
export const BOT_VERSIONS = {
  sprint: [
    defineBot('sprint-v1', 'Sprint v1', '32% of headroom', '#22d3ee', 'Original: bids 32% of headroom for volume.', makeSprintBot(0.32)),
    defineBot('sprint-v2', 'Sprint v2', '45% of headroom', '#67e8f9', 'Tuned: volume alone does not pay; keeps more margin.', makeSprintBot(0.45)),
  ],
  marge: [
    defineBot('marge-v1', 'Marge v1', '72% of headroom', '#f59e0b', 'Original: keeps 72% of headroom.', makeMargeBot(0.72)),
    defineBot('marge-v2', 'Marge v2', '85% of headroom', '#fbbf24', 'Tuned: keeps 85% of headroom; fewer wins, richer ones.', makeMargeBot(0.85)),
  ],
  taktik: [
    defineBot('taktik-v1', 'Taktik v1', 'adaptive, cautious', '#a78bfa', 'Original adaptive bidder.', makeTaktikBot({ passDensity: 0.8, aggression: 0.5 })),
    defineBot('taktik-v2', 'Taktik v2', 'adaptive, patient', '#c4b5fd', 'Tuned: passes thin orders, keeps more margin when it bids.', makeTaktikBot({ passDensity: 1.2, aggression: 0.3 })),
  ],
  'zufall-fix': [
    defineBot('zufall-fix-v1', 'Zufall-fix v1', '15% pass', '#34d399', 'Original seeded random bidder.', makeZufallFixBot('zufall-fix-v1', 0.15)),
    defineBot('zufall-fix-v2', 'Zufall-fix v2', '25% pass', '#6ee7b7', 'Tuned: passes a quarter of orders, saving capacity.', makeZufallFixBot('zufall-fix-v2', 0.25)),
  ],
  kapitaen: [
    defineBot('kapitaen-v1', 'Kapitän v1', 'density tiers', '#f472b6', 'Original margin-per-unit tiers.', makeKapitaenBot()),
    defineBot('kapitaen-v2', 'Kapitän v2', 'density tiers, richer', '#f9a8d4', 'Tuned: keeps a tier more margin on rich orders.', (state) => {
      if (!canBid(state)) return null;
      const headroom = state.ceiling - state.cost;
      const density = headroom / state.size;
      if (density >= 3) return clampBid(state, state.cost + Math.ceil(headroom * 0.55));
      if (density >= 1.4) return clampBid(state, state.cost + Math.ceil(headroom * 0.75));
      if (state.ordersLeft <= 8) return clampBid(state, state.cost + Math.ceil(headroom * 0.9));
      return null;
    }),
  ],
  sparfuchs: [
    defineBot('sparfuchs-v1', 'Sparfuchs v1', 'headroom 6+', '#facc15', 'Original patient sniper.', makeSparfuchsBot(6)),
    defineBot('sparfuchs-v2', 'Sparfuchs v2', 'headroom 8+', '#fde047', 'Tuned: even pickier; only headroom 8+ small orders.', makeSparfuchsBot(8)),
  ],
};

export function botById(id, extraBots = []) {
  return [...BUILT_IN_BOTS, ...Object.values(BOT_VERSIONS).flat(), ...extraBots]
    .find((bot) => bot.id === id) || BUILT_IN_BOTS[0];
}
export function versionsOf(baseId) {
  return BOT_VERSIONS[baseId] || BOT_VERSIONS.taktik;
}
