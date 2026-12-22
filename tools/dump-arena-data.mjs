// Dump the exact engine state the screenshots render: cover duel, replay
// step, league table and version comparison. Screenshots are drawn from
// this data, never from hand-typed numbers.
import { BUILT_IN_BOTS, botById, versionsOf } from '../game/src/built-in-bots.js';
import { playDuel, totalsAtStep } from '../game/src/duel-engine.js';
import { compareBotVersions, headToHeadWins, roundRobinLeaderboard } from '../game/src/leaderboard-and-compare.js';

const duel = playDuel(botById('marge'), botById('taktik'), 880);
const league = roundRobinLeaderboard(BUILT_IN_BOTS);
const [versionX, versionY] = versionsOf('taktik');
const opponents = ['sprint', 'marge', 'kapitaen'].map((id) => botById(id));
const comparison = compareBotVersions(versionX, versionY, opponents);

const stripHalf = (half) => ({
  half: half.half, seatAName: half.seatAName, seatBName: half.seatBName,
  scoreA: half.scoreA, scoreB: half.scoreB,
  entries: half.entries.map((e) => ({
    index: e.index, size: e.size, ceiling: e.ceiling, cost: e.cost,
    bidA: e.bidA, bidB: e.bidB, winnerSeat: e.winnerSeat, profit: e.profit,
    capacityA: e.capacityA, capacityB: e.capacityB, scoreA: e.scoreA, scoreB: e.scoreB,
    explanation: e.explanation,
  })),
});

console.log(JSON.stringify({
  duel: {
    seed: duel.seed, hash: duel.hash, totalA: duel.totalA, totalB: duel.totalB,
    botA: duel.botA, botB: duel.botB, halves: duel.halves.map(stripHalf),
    coverTotals: totalsAtStep(duel, 1, 17),
  },
  bots: BUILT_IN_BOTS.map(({ id, name, style, color, description }) => ({ id, name, style, color, description })),
  league: {
    seeds: league.seeds, duelsPlayed: league.duelsPlayed,
    rows: league.rows.map((r) => ({
      name: r.bot.name, style: r.bot.style, color: r.bot.color, played: r.played,
      wins: r.wins, draws: r.draws, losses: r.losses, points: r.points,
      averageScore: r.averageScore, averageAgainst: r.averageAgainst,
    })),
    matrix: BUILT_IN_BOTS.map((row) => BUILT_IN_BOTS.map((col) => (
      row.id === col.id ? null : headToHeadWins(league.results, row.id, col.id)
    ))),
  },
  comparison: {
    versionX: { name: versionX.name, color: versionX.color, description: versionX.description },
    versionY: { name: versionY.name, color: versionY.color, description: versionY.description },
    seeds: comparison.seeds, scoreX: comparison.scoreX, scoreY: comparison.scoreY,
    scoreDiff: comparison.scoreDiff, winsX: comparison.winsX, winsY: comparison.winsY,
    duelsEach: comparison.duelsEach, changedCount: comparison.changedOrders.length,
    perOpponent: comparison.perOpponent.map((p) => ({
      opponent: p.opponent.name, color: p.opponent.color, scoreX: p.scoreX,
      scoreY: p.scoreY, diff: p.diff, winsX: p.winsX, winsY: p.winsY, duels: p.duels,
    })),
    changedOrders: comparison.changedOrders.slice(0, 6),
  },
}, null, 2));
