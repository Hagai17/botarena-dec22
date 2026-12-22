// Screens 3-5: round-robin leaderboard, version comparison against the same
// opponents on the same seeds, and the developer page (bot interface, custom
// bot builder, JSON export/import of a full duel log).

import { escapeHtml, botOptions } from './arena-and-replay.js';
import { headToHeadWins } from './leaderboard-and-compare.js';
import { BOT_INTERFACE_EXAMPLE, VISIBLE_STATE_FIELDS } from './bot-interface-and-log-io.js';

/** Screen 3: every built-in bot vs every other, both seat orders. */
export function renderLeaderboardScreen(league, bots) {
  const rows = league.rows.map((row, i) => `<tr>
    <td><span class="dot" style="background:${row.bot.color}"></span><strong>${i + 1}. ${escapeHtml(row.bot.name)}</strong>
      <div class="capacity-label">${escapeHtml(row.bot.style)}</div></td>
    <td>${row.played}</td><td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td>
    <td><strong>${row.points}</strong></td><td>${row.averageScore.toFixed(1)}</td><td>${row.averageAgainst.toFixed(1)}</td>
    <td>${row.wins * 3 + row.draws === row.points ? '3·W + 1·D ✓' : ''}</td></tr>`).join('');
  const matrixHead = bots.map((b) => `<th>${escapeHtml(b.name)}</th>`).join('');
  const matrix = bots.map((rowBot) => `<tr><td><span class="dot" style="background:${rowBot.color}"></span>${escapeHtml(rowBot.name)}</td>${
    bots.map((colBot) => {
      if (rowBot.id === colBot.id) return '<td>—</td>';
      const h = headToHeadWins(league.results, rowBot.id, colBot.id);
      return `<td title="${h.wins} wins, ${h.draws} draws, ${h.losses} losses">${h.wins}–${h.draws}–${h.losses}</td>`;
    }).join('')}</tr>`).join('');
  return `<section class="panel">
    <h2>Leaderboard — round-robin league</h2>
    <p class="sub">All ${bots.length} built-in bots, each pair in both seat orders, on seeds
    ${league.seeds.join(', ')} — ${league.duelsPlayed} duels, each playing its 30 orders twice
    with seats swapped. League points: <strong>3 per win, 1 per draw</strong>.</p>
    <table><thead><tr><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th>
      <th>League pts</th><th>Avg score</th><th>Avg against</th><th>Points check</th></tr></thead>
      <tbody>${rows}</tbody></table>
    <h3>Head-to-head (W–D–L, row vs column)</h3>
    <table><thead><tr><th></th>${matrixHead}</tr></thead><tbody>${matrix}</tbody></table>
    <p class="note">Reading it: ${escapeHtml(league.rows[0].bot.name)} tops the league on wins,
    while ${escapeHtml([...league.rows].sort((a, b) => b.averageScore - a.averageScore)[0].bot.name)}
    posts the highest average score — scoring big and winning duels are different skills here.
    ${escapeHtml(league.rows[league.rows.length - 1].bot.name)} trails: in this arena, leaving
    margin on the table costs more than losing the odd order. Every number replays from the league seeds.</p>
  </section>`;
}

/** Screen 4: version X vs version Y, same three opponents, same seeds. */
export function renderCompareScreen(state, comparison, baseBots) {
  const { versionX, versionY } = comparison;
  const maxScore = Math.max(comparison.scoreX, comparison.scoreY, 1);
  const bar = (label, value, color) => `<div class="diff-bar"><span>${escapeHtml(label)}</span>
    <div class="diff-track"><div class="diff-fill" style="left:0;width:${Math.round((value / maxScore) * 100)}%;background:${color}"></div></div>
    <strong>${value}</strong></div>`;
  const perOpponent = comparison.perOpponent.map((p) => `<tr>
    <td><span class="dot" style="background:${p.opponent.color}"></span>${escapeHtml(p.opponent.name)}</td>
    <td>${p.scoreX}</td><td>${p.scoreY}</td>
    <td><strong>${p.diff >= 0 ? '+' : ''}${p.diff}</strong></td>
    <td>${p.winsX} / ${p.duels}</td><td>${p.winsY} / ${p.duels}</td></tr>`).join('');
  const changed = comparison.changedOrders.slice(0, 18).map((c) => `<tr>
    <td>${escapeHtml(c.opponent)}</td><td>${c.seed}</td><td>${c.half}</td><td>${c.index + 1}</td>
    <td>${c.size} / ${c.ceiling}</td><td>${c.bidX ?? 'pass'}</td><td>${c.bidY ?? 'pass'}</td>
    <td>${c.outcomeX}</td><td>${c.outcomeY}</td><td><strong>${c.delta >= 0 ? '+' : ''}${c.delta}</strong></td></tr>`).join('');
  return `<section class="panel">
    <h2>Version comparison — did the tuning help?</h2>
    <p class="sub">${escapeHtml(versionX.name)} and ${escapeHtml(versionY.name)} face the same three
    opponents on the same seeds (${comparison.seeds.join(', ')}), so every difference is the tuning,
    not the draw. ${comparison.duelsEach} duels each.</p>
    <div class="controls">
      <label>Bot family<select data-change="compare-base">${botOptions(baseBots, state.compare.baseId)}</select></label>
    </div>
    <div class="kpi-row">
      <div class="kpi"><b>${comparison.scoreDiff >= 0 ? '+' : ''}${comparison.scoreDiff}</b><span>total score diff (Y − X)</span></div>
      <div class="kpi"><b>${comparison.winsX} → ${comparison.winsY}</b><span>duels won X → Y</span></div>
      <div class="kpi"><b>${comparison.changedOrders.length}</b><span>orders changed</span></div>
    </div>
    ${bar(versionX.name, comparison.scoreX, versionX.color)}
    ${bar(versionY.name, comparison.scoreY, versionY.color)}
    <p class="sub">${escapeHtml(versionX.description)}<br>${escapeHtml(versionY.description)}</p>
    <table><thead><tr><th>Opponent</th><th>${escapeHtml(versionX.name)}</th><th>${escapeHtml(versionY.name)}</th>
      <th>Diff</th><th>Wins X</th><th>Wins Y</th></tr></thead><tbody>${perOpponent}</tbody></table>
    <h3>Orders where the result changed (largest first, ${Math.min(18, comparison.changedOrders.length)} of ${comparison.changedOrders.length})</h3>
    <table><thead><tr><th>Opponent</th><th>Seed</th><th>Playing</th><th>Order</th><th>Size/ceil</th>
      <th>Bid X</th><th>Bid Y</th><th>Outcome X</th><th>Outcome Y</th><th>Δ pts</th></tr></thead>
      <tbody>${changed}</tbody></table>
  </section>`;
}

/** Screen 5: bot interface, custom bot builder, log export/import. */
export function renderDeveloperScreen(state) {
  const fields = VISIBLE_STATE_FIELDS.map(([name, text]) =>
    `<tr><td><code>${escapeHtml(name)}</code></td><td style="text-align:left">${escapeHtml(text)}</td></tr>`).join('');
  return `<section class="panel">
    <h2>Developer — write a bot, move logs as JSON</h2>
    <p class="sub">A bot is a JavaScript function (or module) that receives the visible state
    and returns an integer bid or <code>null</code> to pass. Lowest valid bid wins.</p>
    <div class="grid-2">
      <div>
        <h3>Bot interface: bid(state) → bid | pass</h3>
        <pre class="code">${escapeHtml(BOT_INTERFACE_EXAMPLE)}</pre>
        <table><thead><tr><th>Visible state</th><th>Meaning</th></tr></thead><tbody>${fields}</tbody></table>
        <p class="note">Add a bot: drop a module like the example beside
        <code>game/src/built-in-bots.js</code>, register it in <code>BUILT_IN_BOTS</code>,
        and it appears in every screen. Seed any randomness from <code>state.seed</code>
        so duels stay replayable.</p>
      </div>
      <div>
        <h3>Try a custom bot (no code needed)</h3>
        <div class="controls">
          <label>Name<input data-change="custom-name" value="${escapeHtml(state.developer.customName)}"></label>
          <label>Keep headroom %<input data-change="custom-share" type="number" min="5" max="95" value="${state.developer.customShare}" style="width:90px"></label>
          <label>Min pts/unit<input data-change="custom-density" type="number" step="0.1" min="0" max="5" value="${state.developer.customDensity}" style="width:90px"></label>
          <button class="btn primary" data-action="custom-add">Add bot &amp; duel it</button>
        </div>
        <p class="sub">${state.customBots.length
          ? `Custom bots in the arena: ${state.customBots.map((b) => escapeHtml(b.name)).join(', ')}.`
          : 'Your custom bot joins the bot pickers on every screen.'}</p>
        <h3>Export / import a full duel log (JSON)</h3>
        <div class="controls">
          <button class="btn" data-action="log-export">Export current arena duel</button>
          <button class="btn" data-action="log-download">Download .json</button>
          <button class="btn primary" data-action="log-import">Import &amp; verify hash</button>
        </div>
        <textarea class="log" data-change="log-text" placeholder="Exported duel log JSON appears here — paste a log and import it; the seed is re-run and the hash checked.">${escapeHtml(state.developer.logText)}</textarea>
        ${state.developer.message ? `<p class="note">${escapeHtml(state.developer.message)}</p>` : ''}
      </div>
    </div>
  </section>`;
}
