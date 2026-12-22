// Rule-fidelity tests for the BotArena engine: run with `node --test`.
import assert from 'node:assert/strict';
import test from 'node:test';

import { BUILT_IN_BOTS, botById, versionsOf } from '../game/src/built-in-bots.js';
import { playDuel, validateBid } from '../game/src/duel-engine.js';
import { generateOrderSequence } from '../game/src/seeded-rng-and-orders.js';
import { compareBotVersions, roundRobinLeaderboard } from '../game/src/leaderboard-and-compare.js';
import { exportDuelLogJson, importDuelLogJson, makeCustomBot } from '../game/src/bot-interface-and-log-io.js';

test('order sequence: 30 orders, size 1-5, ceiling 8-28, deterministic', () => {
  const a = generateOrderSequence(880);
  const b = generateOrderSequence(880);
  assert.deepEqual(a, b);
  assert.equal(a.length, 30);
  for (const order of a) {
    assert.ok(order.size >= 1 && order.size <= 5);
    assert.ok(order.ceiling >= 8 && order.ceiling <= 28);
    assert.equal(order.cost, order.size * 3);
  }
  assert.notDeepEqual(generateOrderSequence(881), a);
});

test('bid validity: above cost, at/below ceiling, capacity, integer, pass', () => {
  const order = { size: 2, ceiling: 20, cost: 6 };
  assert.equal(validateBid(null, order, 24).reason, 'pass');
  assert.equal(validateBid(6, order, 24).valid, false);
  assert.equal(validateBid(21, order, 24).valid, false);
  assert.equal(validateBid(10, order, 1).reason, 'no-capacity');
  assert.equal(validateBid(10.5, order, 24).valid, false);
  assert.equal(validateBid(20, order, 24).valid, true);
});

test('duel determinism: same seed and bots, identical log and hash', () => {
  const one = playDuel(botById('marge'), botById('taktik'), 880);
  const two = playDuel(botById('marge'), botById('taktik'), 880);
  assert.equal(one.hash, two.hash);
  assert.equal(one.hash, '8f312293');
  assert.deepEqual([one.totalA, one.totalB], [139, 142]);
  assert.equal(one.winnerBotId, 'taktik');
});

test('seats swap: second playing reverses seats, capacity resets to 24', () => {
  const duel = playDuel(botById('sprint'), botById('kapitaen'), 42);
  assert.equal(duel.halves[0].seatA, 'sprint');
  assert.equal(duel.halves[1].seatA, 'kapitaen');
  assert.equal(duel.halves[1].seatB, 'sprint');
  for (const half of duel.halves) {
    assert.equal(half.entries.length, 30);
    for (const e of half.entries) {
      assert.ok(e.capacityA >= 0 && e.capacityB >= 0);
      if (e.winnerSeat) {
        const bid = e.winnerSeat === 'A' ? e.bidA : e.bidB;
        assert.equal(e.profit, bid - e.cost);
      } else assert.equal(e.profit, 0);
    }
  }
  assert.equal(duel.totalA, duel.halves[0].scoreA + duel.halves[1].scoreB);
  assert.equal(duel.totalB, duel.halves[0].scoreB + duel.halves[1].scoreA);
});

test('equal bids: fixed seat A priority, so the winner flips after the swap', () => {
  const always = (id) => ({ id, name: id, color: '#fff', bid: (s) => (s.ceiling > s.cost && s.capacityLeft >= s.size ? s.cost + 1 : null) });
  const duel = playDuel(always('one'), always('two'), 7);
  const firstWin = duel.halves[0].entries.find((e) => e.winnerSeat);
  const secondWin = duel.halves[1].entries.find((e) => e.winnerSeat);
  assert.equal(firstWin.winnerBotId, 'one');
  assert.equal(secondWin.winnerBotId, 'two');
  assert.match(firstWin.explanation, /seat priority/);
});

test('no valid bid: the order goes to nobody', () => {
  const passer = (id) => ({ id, name: id, color: '#fff', bid: () => null });
  const duel = playDuel(passer('a'), passer('b'), 99);
  assert.equal(duel.totalA + duel.totalB, 0);
  assert.equal(duel.isDraw, true);
  assert.ok(duel.halves.every((h) => h.entries.every((e) => e.winnerSeat === null)));
});

test('every built-in bot is deterministic and bids integers or passes', () => {
  for (const bot of BUILT_IN_BOTS) {
    const duel = playDuel(bot, botById('zufall-fix'), 2026);
    const again = playDuel(bot, botById('zufall-fix'), 2026);
    assert.equal(duel.hash, again.hash, bot.id);
    for (const half of duel.halves) {
      for (const e of half.entries) {
        for (const bid of [e.bidA, e.bidB]) {
          assert.ok(bid === null || Number.isInteger(bid), `${bot.id} bid ${bid}`);
        }
      }
    }
  }
});

test('leaderboard: round-robin, 3/1 league points, average score', () => {
  const league = roundRobinLeaderboard(BUILT_IN_BOTS);
  assert.equal(league.duelsPlayed, 120);
  for (const row of league.rows) {
    assert.equal(row.played, 40);
    assert.equal(row.wins + row.draws + row.losses, 40);
    assert.equal(row.points, row.wins * 3 + row.draws);
    assert.ok(row.averageScore > 0);
  }
  const points = league.rows.map((r) => r.points);
  assert.deepEqual(points, [...points].sort((x, y) => y - x));
});

test('version comparison: same opponents and seeds, changed orders listed', () => {
  const [x, y] = versionsOf('taktik');
  const opponents = ['sprint', 'marge', 'kapitaen'].map((id) => botById(id));
  const cmp = compareBotVersions(x, y, opponents);
  assert.equal(cmp.duelsEach, 12);
  assert.equal(cmp.scoreDiff, cmp.scoreY - cmp.scoreX);
  assert.ok(cmp.changedOrders.length > 0);
  for (const changed of cmp.changedOrders) {
    assert.ok(opponents.some((o) => o.name === changed.opponent));
    assert.ok(cmp.seeds.includes(changed.seed));
  }
});

test('log export/import round-trips and tampering is detected', () => {
  const duel = playDuel(botById('marge'), botById('taktik'), 880);
  const json = exportDuelLogJson(duel);
  const imported = importDuelLogJson(json);
  assert.equal(imported.verified, true);
  assert.equal(imported.duel.hash, duel.hash);
  const tampered = json.replace('"totalA": 139', '"totalA": 999');
  assert.equal(importDuelLogJson(tampered).verified, false);
  assert.equal(importDuelLogJson('not json').duel, null);
});

test('custom bot from parameters plays a full duel', () => {
  const custom = makeCustomBot({ name: 'Test Bot', headroomShare: 0.55, minMarginPerUnit: 0.8 });
  const duel = playDuel(custom, botById('marge'), 42);
  assert.equal(duel.halves.length, 2);
  assert.ok(duel.totalA >= 0);
});
