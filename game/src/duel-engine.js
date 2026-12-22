// The sealed-bid duel engine. Rules, exactly as briefed:
// 30 orders, size 1-5, ceiling 8-28, each bot starts with 24 capacity, cost
// is 3 points per unit, a bid is valid only above cost, at or below the
// ceiling, with enough capacity left; lowest valid bid wins, seat A has the
// fixed tie priority, winner spends capacity and earns bid - cost. The same
// order sequence is played twice with seats swapped; higher total wins.

import { generateOrderSequence, normalizeSeed, shortHash, START_CAPACITY } from './seeded-rng-and-orders.js';
import { visibleStateFor } from './built-in-bots.js';

export const SEAT_PRIORITY = 'A'; // fixed: seat A wins equal bids, shown in the UI

/** Why a bid counts or not: 'valid', 'pass', 'at-or-below-cost', 'above-ceiling', 'no-capacity'. */
export function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'not-an-integer' };
  if (capacityLeft < order.size) return { valid: false, reason: 'no-capacity' };
  if (bid <= order.cost) return { valid: false, reason: 'at-or-below-cost' };
  if (bid > order.ceiling) return { valid: false, reason: 'above-ceiling' };
  return { valid: true, reason: 'valid' };
}

const REASON_TEXT = {
  pass: 'passed',
  'not-an-integer': 'bid was not a whole number',
  'no-capacity': 'not enough capacity left',
  'at-or-below-cost': 'bid not above cost',
  'above-ceiling': 'bid above the ceiling',
};

/** Human explanation of why an order was won or lost, for replay. */
export function explainOrder(entry, nameA, nameB) {
  const bidText = (bid, check) => (check.valid ? `bid ${bid}` : `${bid === null ? 'pass' : `bid ${bid}`} (${REASON_TEXT[check.reason]})`);
  if (!entry.winnerSeat) {
    return `No valid bid — ${nameA} ${bidText(entry.bidA, entry.checkA)}, ${nameB} ${bidText(entry.bidB, entry.checkB)}. Order goes to nobody.`;
  }
  const winnerName = entry.winnerSeat === 'A' ? nameA : nameB;
  const loserName = entry.winnerSeat === 'A' ? nameB : nameA;
  const winnerBid = entry.winnerSeat === 'A' ? entry.bidA : entry.bidB;
  const loserBid = entry.winnerSeat === 'A' ? entry.bidB : entry.bidA;
  const loserCheck = entry.winnerSeat === 'A' ? entry.checkB : entry.checkA;
  if (loserCheck.valid && loserBid === winnerBid) {
    return `Equal bids ${winnerBid} — fixed seat priority gives the order to seat ${SEAT_PRIORITY} (${winnerName}), +${entry.profit} pts (${winnerBid} − ${entry.cost} cost).`;
  }
  if (!loserCheck.valid) {
    return `${winnerName} wins unopposed: ${loserName} ${bidText(loserBid, loserCheck)}. +${entry.profit} pts (${winnerBid} − ${entry.cost} cost).`;
  }
  return `${winnerName} bid ${winnerBid} beats ${loserName} bid ${loserBid} — lowest valid bid wins, +${entry.profit} pts (${winnerBid} − ${entry.cost} cost).`;
}

/** One playing of the sequence: botSeatA in seat A (tie priority), botSeatB in seat B. */
export function playHalf(orders, botSeatA, botSeatB, seed, halfIndex) {
  let capacityA = START_CAPACITY;
  let capacityB = START_CAPACITY;
  let scoreA = 0;
  let scoreB = 0;
  const entries = orders.map((order, i) => {
    const ordersLeft = orders.length - i;
    const bidA = botSeatA.bid(visibleStateFor({ seed, order, ordersLeft, capacityLeft: capacityA, seat: 'A' }));
    const bidB = botSeatB.bid(visibleStateFor({ seed, order, ordersLeft, capacityLeft: capacityB, seat: 'B' }));
    const checkA = validateBid(bidA, order, capacityA);
    const checkB = validateBid(bidB, order, capacityB);
    let winnerSeat = null;
    if (checkA.valid && checkB.valid) winnerSeat = bidA <= bidB ? SEAT_PRIORITY : 'B';
    else if (checkA.valid) winnerSeat = 'A';
    else if (checkB.valid) winnerSeat = 'B';
    let profit = 0;
    if (winnerSeat === 'A') { profit = bidA - order.cost; capacityA -= order.size; scoreA += profit; }
    if (winnerSeat === 'B') { profit = bidB - order.cost; capacityB -= order.size; scoreB += profit; }
    const entry = {
      half: halfIndex, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bidA: bidA ?? null, bidB: bidB ?? null, checkA, checkB, winnerSeat,
      winnerBotId: winnerSeat === 'A' ? botSeatA.id : winnerSeat === 'B' ? botSeatB.id : null,
      profit, capacityA, capacityB, scoreA, scoreB,
    };
    entry.explanation = explainOrder(entry, botSeatA.name, botSeatB.name);
    return entry;
  });
  return {
    half: halfIndex, seatA: botSeatA.id, seatB: botSeatB.id,
    seatAName: botSeatA.name, seatBName: botSeatB.name,
    entries, scoreA, scoreB, capacityLeftA: capacityA, capacityLeftB: capacityB,
  };
}

/** Canonical text of a duel log; the short hash is taken over exactly this. */
export function canonicalDuelLog(duel) {
  const halfText = duel.halves.map((half) => half.entries.map((e) =>
    `${e.index}:${e.size}/${e.ceiling}:${e.bidA ?? '-'}:${e.bidB ?? '-'}:${e.winnerSeat ?? '-'}:${e.profit}:${e.capacityA},${e.capacityB}:${e.scoreA},${e.scoreB}`,
  ).join(';')).join('|');
  return `botarena/v1 seed=${duel.seed} a=${duel.botA.id} b=${duel.botB.id} ${halfText} total=${duel.totalA}-${duel.totalB}`;
}
export function duelLogHash(duel) {
  return shortHash(canonicalDuelLog(duel));
}

/**
 * A full duel: the seed's 30 orders played twice, seats swapped, each bot
 * starting each playing with 24 capacity. Higher total wins; equal is a draw.
 */
export function playDuel(botA, botB, seedInput) {
  const seed = normalizeSeed(seedInput);
  const orders = generateOrderSequence(seed);
  const half1 = playHalf(orders, botA, botB, seed, 1);
  const half2 = playHalf(orders, botB, botA, seed, 2); // seats swapped
  const totalA = half1.scoreA + half2.scoreB;
  const totalB = half1.scoreB + half2.scoreA;
  const duel = {
    seed, orders,
    botA: { id: botA.id, name: botA.name, color: botA.color },
    botB: { id: botB.id, name: botB.name, color: botB.color },
    halves: [half1, half2], totalA, totalB,
    winnerBotId: totalA === totalB ? null : totalA > totalB ? botA.id : botB.id,
    isDraw: totalA === totalB,
    seatPriority: SEAT_PRIORITY,
  };
  duel.hash = duelLogHash(duel);
  return duel;
}

/** Running totals after a given step (half 1/2, order index), for live + replay. */
export function totalsAtStep(duel, halfIndex, orderIndex) {
  let totalA = 0;
  let totalB = 0;
  for (const half of duel.halves) {
    for (const entry of half.entries) {
      if (half.half > halfIndex) continue;
      if (half.half === halfIndex && entry.index > orderIndex) continue;
      if (entry.winnerBotId === duel.botA.id) totalA += entry.profit;
      if (entry.winnerBotId === duel.botB.id) totalB += entry.profit;
    }
  }
  return { totalA, totalB };
}
