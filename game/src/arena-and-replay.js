// Screens 1-2: the live arena duel and the deterministic replay. Both are
// driven by the same engine log; arena steps forward/back and plays, replay
// reopens any finished duel from its seed and explains every order.

import { totalsAtStep } from './duel-engine.js';

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}
export function botOptions(bots, selectedId) {
  return bots.map((bot) => `<option value="${bot.id}"${bot.id === selectedId ? ' selected' : ''}>${escapeHtml(bot.name)} — ${escapeHtml(bot.style)}</option>`).join('');
}
function bidChip(bid, check) {
  if (bid === null) return '<span class="bid-chip pass">PASS</span>';
  return `<span class="bid-chip">bid ${bid}${check.valid ? '' : ' ✗'}</span>`;
}
function capacityBar(left, color) {
  const pct = Math.round((left / 24) * 100);
  return `<div class="bar"><div style="width:${pct}%;background:${color}"></div></div>
    <div class="capacity-label">capacity left <strong>${left} / 24</strong> units</div>`;
}

/** The 30-order strip: size/ceiling per order, coloured by who won it. */
export function orderStripHtml(duel, half, step) {
  const colorA = half.half === 1 ? duel.botA.color : duel.botB.color;
  const colorB = half.half === 1 ? duel.botB.color : duel.botA.color;
  return `<div class="order-strip" aria-label="All 30 orders, size and ceiling">${
    half.entries.map((e) => {
      const bg = e.index > step ? '' : e.winnerSeat === 'A' ? `background:${colorA}33;border-color:${colorA}`
        : e.winnerSeat === 'B' ? `background:${colorB}33;border-color:${colorB}` : '';
      const cls = e.index === step ? 'current' : e.index > step ? 'future' : '';
      return `<div class="order-cell ${cls}" style="${bg}" title="Order ${e.index + 1}: size ${e.size}, ceiling ${e.ceiling}"><b>${e.size}</b>${e.ceiling}</div>`;
    }).join('')
  }</div>`;
}

/** Full order-by-order log table with bids, winner, capacity and score. */
export function duelLogTableHtml(duel, half, step) {
  const rows = half.entries.map((e) => `<tr class="${e.index === step ? 'current-row' : e.index > step ? 'future-row' : ''}">
    <td>${e.index + 1}</td><td>${e.size}</td><td>${e.ceiling}</td><td>${e.cost}</td>
    <td>${e.bidA ?? 'pass'}</td><td>${e.bidB ?? 'pass'}</td>
    <td>${e.winnerSeat ? `${e.winnerSeat === 'A' ? escapeHtml(half.seatAName) : escapeHtml(half.seatBName)} +${e.profit}` : 'nobody'}</td>
    <td>${e.capacityA} / ${e.capacityB}</td><td>${e.scoreA} – ${e.scoreB}</td></tr>`).join('');
  return `<table><thead><tr><th>#</th><th>Size</th><th>Ceiling</th><th>Cost</th>
    <th>${escapeHtml(half.seatAName)} (A)</th><th>${escapeHtml(half.seatBName)} (B)</th>
    <th>Winner</th><th>Capacity A/B</th><th>Half score</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/** Shared duel stage: bot cards, current order, verdict, strip and log. */
export function duelStageHtml(duel, halfIndex, step, botsById, showFinal = true) {
  const half = duel.halves[halfIndex - 1];
  const entry = half.entries[step];
  const seatABot = botsById(half.seatA);
  const seatBBot = botsById(half.seatB);
  const totals = totalsAtStep(duel, halfIndex, step);
  const totalForSeatA = half.half === 1 ? totals.totalA : totals.totalB;
  const totalForSeatB = half.half === 1 ? totals.totalB : totals.totalA;
  const card = (bot, seat, bid, check, capacity, total) => `
    <section class="bot-card${entry.winnerSeat === seat ? ' winner' : ''}" style="border-top:6px solid ${bot.color}">
      <div class="seat">Seat ${seat}${seat === 'A' ? ' · tie priority' : ''}</div>
      <div class="name" style="color:${bot.color}">${escapeHtml(bot.name)}</div>
      <div class="style">${escapeHtml(bot.style)} — ${escapeHtml(bot.description)}</div>
      <div class="big-score">${total}</div>
      <div class="capacity-label">running total (both playings)</div>
      <p>${bidChip(bid, check)}</p>
      ${capacityBar(capacity, bot.color)}
    </section>`;
  return `
  <div class="duel-grid">
    ${card(seatABot, 'A', entry.bidA, entry.checkA, entry.capacityA, totalForSeatA)}
    <section class="order-card">
      <div class="order-no">Playing ${half.half} of 2 · seats ${half.half === 1 ? 'as drawn' : 'swapped'} · order ${step + 1} / 30</div>
      <div class="order-facts">
        <div><b>${entry.size}</b><span>size units</span></div>
        <div><b>${entry.ceiling}</b><span>ceiling pts</span></div>
        <div><b>${entry.cost}</b><span>cost 3×${entry.size}</span></div>
      </div>
      <p class="verdict">${escapeHtml(entry.explanation)}</p>
      <p class="seed-hash">seed ${duel.seed} · log hash ${duel.hash}</p>
      <p class="sub">${showFinal
        ? `Final: ${escapeHtml(duel.botA.name)} ${duel.totalA} – ${duel.totalB} ${escapeHtml(duel.botB.name)}${duel.isDraw ? ' · draw' : ` · ${escapeHtml(duel.winnerBotId === duel.botA.id ? duel.botA.name : duel.botB.name)} wins`}`
        : 'Both playings count toward the duel total — playing 2 swaps the seats.'}</p>
    </section>
    ${card(seatBBot, 'B', entry.bidB, entry.checkB, entry.capacityB, totalForSeatB)}
  </div>
  ${orderStripHtml(duel, half, step)}
  ${duelLogTableHtml(duel, half, step)}`;
}

function transportHtml(prefix, half, step, playing) {
  return `<div class="transport">
    <button class="btn" data-action="${prefix}-restart">⏮ Restart</button>
    <button class="btn" data-action="${prefix}-back" ${half === 1 && step === 0 ? 'disabled' : ''}>◀ Step back</button>
    <button class="btn primary" data-action="${prefix}-play">${playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn" data-action="${prefix}-forward" ${half === 2 && step === 29 ? 'disabled' : ''}>Step forward ▶</button>
    <span class="spacer"></span>
    <button class="btn" data-action="${prefix}-half" data-half="1" ${half === 1 ? 'disabled' : ''}>Playing 1</button>
    <button class="btn" data-action="${prefix}-half" data-half="2" ${half === 2 ? 'disabled' : ''}>Playing 2 (seats swapped)</button>
    <span class="seed-hash">order ${step + 1}/30</span>
    <input type="range" min="0" max="59" value="${(half - 1) * 30 + step}"
      data-change="${prefix}-scrub" aria-label="Scrub through all 60 orders" style="flex:1;min-width:140px">
  </div>`;
}

/** Screen 1: choose bot A, bot B and a seed; play order by order. */
export function renderArenaScreen(state, duel, bots, botsById) {
  return `<section class="panel">
    <h2>Arena — live duel</h2>
    <p class="sub">Two bots submit hidden bids on each delivery order. Lowest valid bid
    (above cost 3/unit, at or below ceiling, capacity permitting) wins; seat A wins ties.
    The same 30 orders are then played again with seats swapped.</p>
    <div class="controls">
      <label>Bot A<select data-change="arena-bot-a">${botOptions(bots, state.arena.botAId)}</select></label>
      <label>Bot B<select data-change="arena-bot-b">${botOptions(bots, state.arena.botBId)}</select></label>
      <label>Seed<input data-change="arena-seed" type="number" value="${state.arena.seed}" style="width:130px"></label>
      <button class="btn" data-action="arena-random-seed">New seed</button>
      <button class="btn" data-action="arena-swap">Swap bots</button>
      <button class="btn" data-action="arena-to-replay">Open in replay →</button>
    </div>
    ${transportHtml('arena', state.arena.half, state.arena.step, state.arena.playing)}
    ${duelStageHtml(duel, state.arena.half, state.arena.step, botsById, false)}
  </section>`;
}

/** Screen 2: reopen any finished duel from its seed, step and see why. */
export function renderReplayScreen(state, duel, bots, botsById) {
  const half = duel.halves[state.replay.half - 1];
  const entry = half.entries[state.replay.step];
  return `<section class="panel">
    <h2>Replay — every order, explained</h2>
    <p class="sub">A finished duel is fully described by its seed and the two bots.
    Reopen it here and step through all 60 orders (30, twice, seats swapped).</p>
    <p class="seed-hash big">seed ${duel.seed} · hash ${duel.hash}</p>
    <div class="controls">
      <label>Bot A<select data-change="replay-bot-a">${botOptions(bots, state.replay.botAId)}</select></label>
      <label>Bot B<select data-change="replay-bot-b">${botOptions(bots, state.replay.botBId)}</select></label>
      <label>Seed<input data-change="replay-seed" type="number" value="${state.replay.seed}" style="width:130px"></label>
      <button class="btn" data-action="replay-export">Export this log (JSON)</button>
    </div>
    <div class="kpi-row">
      <div class="kpi"><b>${duel.totalA} – ${duel.totalB}</b><span>final total</span></div>
      <div class="kpi"><b>${duel.halves[0].scoreA}–${duel.halves[0].scoreB} / ${duel.halves[1].scoreA}–${duel.halves[1].scoreB}</b><span>playing 1 / playing 2</span></div>
      <div class="kpi"><b>${duel.isDraw ? 'Draw' : escapeHtml(duel.winnerBotId === duel.botA.id ? duel.botA.name : duel.botB.name)}</b><span>duel winner</span></div>
    </div>
    ${transportHtml('replay', state.replay.half, state.replay.step, state.replay.playing)}
    <p class="note"><strong>Why order ${entry.index + 1} (playing ${half.half}) ended this way:</strong>
    ${escapeHtml(entry.explanation)} Capacity after: ${escapeHtml(half.seatAName)} ${entry.capacityA},
    ${escapeHtml(half.seatBName)} ${entry.capacityB}. Half score ${entry.scoreA} – ${entry.scoreB}.</p>
    ${duelStageHtml(duel, state.replay.half, state.replay.step, botsById)}
  </section>`;
}
