// Developer surface: the bot interface contract, a parameter-built custom
// bot (no eval needed), and JSON export / import of a full duel log with
// hash verification on the way back in.

import { playDuel } from './duel-engine.js';
import { botById } from './built-in-bots.js';

/**
 * The bot interface. A bot is a JavaScript function or module:
 *
 *   export function bid(state) {
 *     // state = { seed, orderIndex, ordersLeft, size, ceiling, cost,
 *     //           capacityLeft, seat, seatPriority }
 *     // Return an integer bid above state.cost and at or below
 *     // state.ceiling, or null to pass. Lowest valid bid wins.
 *     if (state.capacityLeft < state.size) return null;
 *     return state.cost + 2;
 *   }
 *
 * Bots see only their own visible state: order size, price ceiling and
 * their own remaining capacity (plus orders left and seat). The opponent's
 * bid, capacity and score stay hidden until the order is revealed.
 */
export const BOT_INTERFACE_EXAMPLE = [
  'export function bid(state) {',
  '  // state: { seed, orderIndex, ordersLeft, size, ceiling,',
  '  //          cost, capacityLeft, seat, seatPriority }',
  '  if (state.capacityLeft < state.size) return null; // pass',
  '  if (state.ceiling - state.cost < 3) return null;  // too thin',
  '  return state.cost + 2; // integer bid, lowest valid wins',
  '}',
].join('\n');

export const VISIBLE_STATE_FIELDS = [
  ['seed', 'duel seed; seed your own RNG from it to stay deterministic'],
  ['orderIndex / ordersLeft', 'which of the 30 orders this is, and how many remain'],
  ['size / ceiling / cost', 'capacity units needed, max points paid, cost = 3 × size'],
  ['capacityLeft', 'your own remaining capacity (starts at 24 each playing)'],
  ['seat / seatPriority', 'your seat A or B; seat A wins equal bids (fixed)'],
];

/** Build a playable custom bot from developer-page parameters, no eval. */
export function makeCustomBot({ name, headroomShare = 0.5, minMarginPerUnit = 0.5, endgameSpend = true }) {
  const cleanName = String(name || 'My Bot').trim().slice(0, 24) || 'My Bot';
  return {
    id: `custom-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: cleanName,
    style: 'custom parameters',
    color: '#38bdf8',
    description: `Custom bot: keeps ${Math.round(headroomShare * 100)}% of headroom, needs ${minMarginPerUnit} pts/unit.`,
    bid(state) {
      if (state.capacityLeft < state.size || state.ceiling <= state.cost) return null;
      const headroom = state.ceiling - state.cost;
      if (endgameSpend && state.ordersLeft <= 3) return state.cost + 1;
      if (headroom / state.size < minMarginPerUnit && state.ordersLeft > 6) return null;
      return Math.min(state.ceiling, state.cost + Math.max(1, Math.round(headroom * headroomShare)));
    },
  };
}

/** Full duel log as portable JSON: seed, bots, both playings, hash. */
export function exportDuelLogJson(duel) {
  return JSON.stringify({
    format: 'botarena-duel-log/v1',
    seed: duel.seed,
    hash: duel.hash,
    seatPriority: duel.seatPriority,
    botA: duel.botA, botB: duel.botB,
    totalA: duel.totalA, totalB: duel.totalB,
    winnerBotId: duel.winnerBotId,
    orders: duel.orders,
    halves: duel.halves.map((half) => ({
      half: half.half, seatA: half.seatA, seatB: half.seatB,
      scoreA: half.scoreA, scoreB: half.scoreB,
      entries: half.entries.map((e) => ({
        index: e.index, size: e.size, ceiling: e.ceiling, cost: e.cost,
        bidA: e.bidA, bidB: e.bidB, winnerSeat: e.winnerSeat,
        winnerBotId: e.winnerBotId, profit: e.profit,
        capacityA: e.capacityA, capacityB: e.capacityB,
        scoreA: e.scoreA, scoreB: e.scoreB, explanation: e.explanation,
      })),
    })),
  }, null, 2);
}

/**
 * Import a duel log: parse it, then re-run the duel from its seed and bots
 * and verify the hash matches. A tampered or stale log is reported, never
 * silently trusted. Returns { duel, verified, message }.
 */
export function importDuelLogJson(text, extraBots = []) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { duel: null, verified: false, message: 'Not valid JSON.' }; }
  if (parsed.format !== 'botarena-duel-log/v1') {
    return { duel: null, verified: false, message: 'Unknown format — expected botarena-duel-log/v1.' };
  }
  const botA = botById(parsed.botA?.id, extraBots);
  const botB = botById(parsed.botB?.id, extraBots);
  const duel = playDuel(botA, botB, parsed.seed);
  const verified = duel.hash === parsed.hash && duel.totalA === parsed.totalA && duel.totalB === parsed.totalB;
  return {
    duel, verified,
    message: verified
      ? `Verified: re-running seed ${duel.seed} reproduces hash ${duel.hash} exactly.`
      : `Hash mismatch: log says ${parsed.hash}, re-running seed ${duel.seed} gives ${duel.hash}. Showing the re-run.`,
  };
}
