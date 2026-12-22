// League table and version comparison, both driven by the real duel engine
// on fixed seed sets so every visitor sees the same, replayable numbers.

import { playDuel } from './duel-engine.js';

export const LEAGUE_SEEDS = [11, 42, 137, 2026];
export const COMPARE_SEEDS = [7, 42, 99, 424242];

/**
 * Round-robin: every pair of built-in bots, both seat orders, on every league
 * seed. Each duel itself plays its sequence twice with seats swapped.
 * League points: 3 per win, 1 per draw. Sorted by points, then average score.
 */
export function roundRobinLeaderboard(bots, seeds = LEAGUE_SEEDS) {
  const table = new Map(bots.map((bot) => [bot.id, {
    bot, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  const results = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        for (const [first, second] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
          const duel = playDuel(first, second, seed);
          results.push({ a: first.id, b: second.id, seed, totalA: duel.totalA, totalB: duel.totalB, hash: duel.hash });
          const rowA = table.get(first.id);
          const rowB = table.get(second.id);
          rowA.played++; rowB.played++;
          rowA.scoreFor += duel.totalA; rowA.scoreAgainst += duel.totalB;
          rowB.scoreFor += duel.totalB; rowB.scoreAgainst += duel.totalA;
          if (duel.isDraw) { rowA.draws++; rowB.draws++; rowA.points++; rowB.points++; }
          else if (duel.winnerBotId === first.id) { rowA.wins++; rowB.losses++; rowA.points += 3; }
          else { rowB.wins++; rowA.losses++; rowB.points += 3; }
        }
      }
    }
  }
  const rows = [...table.values()].map((row) => ({
    ...row,
    averageScore: row.played ? row.scoreFor / row.played : 0,
    averageAgainst: row.played ? row.scoreAgainst / row.played : 0,
  })).sort((x, y) => y.points - x.points || y.averageScore - x.averageScore || x.bot.name.localeCompare(y.bot.name));
  return { rows, results, seeds, duelsPlayed: results.length };
}

/** Head-to-head matrix cell: wins of row bot over column bot in the league. */
export function headToHeadWins(results, botId, opponentId) {
  let wins = 0; let draws = 0; let losses = 0;
  for (const r of results) {
    if (r.a === botId && r.b === opponentId) {
      if (r.totalA > r.totalB) wins++; else if (r.totalA === r.totalB) draws++; else losses++;
    } else if (r.b === botId && r.a === opponentId) {
      if (r.totalB > r.totalA) wins++; else if (r.totalA === r.totalB) draws++; else losses++;
    }
  }
  return { wins, draws, losses };
}

/**
 * Version comparison: version X and version Y face the same three opponents
 * on the same seeds. Reports score/win difference and every order where the
 * outcome for the versioned bot changed between X and Y.
 */
export function compareBotVersions(versionX, versionY, opponents, seeds = COMPARE_SEEDS) {
  const perOpponent = [];
  const changedOrders = [];
  let scoreX = 0; let scoreY = 0; let winsX = 0; let winsY = 0; let drawsX = 0; let drawsY = 0;
  for (const opponent of opponents) {
    let oppScoreX = 0; let oppScoreY = 0; let oppWinsX = 0; let oppWinsY = 0;
    for (const seed of seeds) {
      const duelX = playDuel(versionX, opponent, seed);
      const duelY = playDuel(versionY, opponent, seed);
      oppScoreX += duelX.totalA; oppScoreY += duelY.totalA;
      if (duelX.winnerBotId === versionX.id) oppWinsX++; else if (duelX.isDraw) drawsX++;
      if (duelY.winnerBotId === versionY.id) oppWinsY++; else if (duelY.isDraw) drawsY++;
      // Same orders, same seatings: diff order by order.
      for (let h = 0; h < 2; h++) {
        for (let i = 0; i < duelX.halves[h].entries.length; i++) {
          const ex = duelX.halves[h].entries[i];
          const ey = duelY.halves[h].entries[i];
          const profitX = ex.winnerBotId === versionX.id ? ex.profit : 0;
          const profitY = ey.winnerBotId === versionY.id ? ey.profit : 0;
          const wonX = ex.winnerBotId === versionX.id;
          const wonY = ey.winnerBotId === versionY.id;
          if (wonX !== wonY || profitX !== profitY) {
            changedOrders.push({
              opponent: opponent.name, seed, half: h + 1, index: ex.index,
              size: ex.size, ceiling: ex.ceiling,
              bidX: h === 0 ? ex.bidA : ex.bidB, bidY: h === 0 ? ey.bidA : ey.bidB,
              outcomeX: wonX ? `won +${profitX}` : 'lost/passed',
              outcomeY: wonY ? `won +${profitY}` : 'lost/passed',
              delta: profitY - profitX,
            });
          }
        }
      }
    }
    scoreX += oppScoreX; scoreY += oppScoreY; winsX += oppWinsX; winsY += oppWinsY;
    perOpponent.push({
      opponent, scoreX: oppScoreX, scoreY: oppScoreY, diff: oppScoreY - oppScoreX,
      winsX: oppWinsX, winsY: oppWinsY, duels: seeds.length,
    });
  }
  changedOrders.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.seed - b.seed || a.index - b.index);
  return {
    versionX, versionY, opponents, seeds, perOpponent, changedOrders,
    scoreX, scoreY, scoreDiff: scoreY - scoreX, winsX, winsY, drawsX, drawsY,
    duelsEach: opponents.length * seeds.length,
  };
}
