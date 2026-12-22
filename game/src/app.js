// BotArena app shell: five screens over one deterministic duel engine.
// Arena (live duel), Replay (from seed), Leaderboard (round-robin),
// Version comparison (same opponents, same seeds), Developer (bot
// interface + JSON log export/import). No network, no build step.

import { BUILT_IN_BOTS, botById, versionsOf } from './built-in-bots.js';
import { playDuel } from './duel-engine.js';
import { compareBotVersions, roundRobinLeaderboard } from './leaderboard-and-compare.js';
import { exportDuelLogJson, importDuelLogJson, makeCustomBot } from './bot-interface-and-log-io.js';
import { renderArenaScreen, renderReplayScreen } from './arena-and-replay.js';
import { renderCompareScreen, renderDeveloperScreen, renderLeaderboardScreen } from './league-compare-developer.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('shot') || 'arena',
  arena: {
    botAId: params.get('a') || 'marge', botBId: params.get('b') || 'taktik',
    seed: Number(params.get('seed') || 880), half: Number(params.get('half') || 1),
    step: Number(params.get('step') || 17), playing: false,
  },
  replay: { botAId: 'marge', botBId: 'taktik', seed: 880, half: 2, step: 12, playing: false },
  compare: { baseId: 'taktik' },
  developer: { customName: 'My Bot', customShare: 55, customDensity: 0.8, logText: '', message: '' },
  customBots: [],
};
if (!['arena', 'replay', 'league', 'compare', 'developer'].includes(state.screen)) state.screen = 'arena';
let playTimer = null;
let leagueCache = null;

const allBots = () => [...BUILT_IN_BOTS, ...state.customBots];
const resolveBot = (id) => botById(id, state.customBots);
const arenaDuel = () => playDuel(resolveBot(state.arena.botAId), resolveBot(state.arena.botBId), state.arena.seed);
const replayDuel = () => playDuel(resolveBot(state.replay.botAId), resolveBot(state.replay.botBId), state.replay.seed);

function render() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.classList.toggle('is-active', tab.dataset.screen === state.screen);
  });
  const app = document.getElementById('app');
  if (state.screen === 'arena') {
    app.innerHTML = renderArenaScreen(state, arenaDuel(), allBots(), resolveBot);
  } else if (state.screen === 'replay') {
    app.innerHTML = renderReplayScreen(state, replayDuel(), allBots(), resolveBot);
  } else if (state.screen === 'league') {
    leagueCache = leagueCache || roundRobinLeaderboard(BUILT_IN_BOTS);
    app.innerHTML = renderLeaderboardScreen(leagueCache, BUILT_IN_BOTS);
  } else if (state.screen === 'compare') {
    const [versionX, versionY] = versionsOf(state.compare.baseId);
    const preferred = ['sprint', 'marge', 'kapitaen'].filter((id) => id !== state.compare.baseId);
    const opponents = (preferred.length === 3 ? preferred : BUILT_IN_BOTS.map((b) => b.id)
      .filter((id) => id !== state.compare.baseId).slice(0, 3)).map((id) => resolveBot(id));
    app.innerHTML = renderCompareScreen(state, compareBotVersions(versionX, versionY, opponents), BUILT_IN_BOTS);
  } else {
    app.innerHTML = renderDeveloperScreen(state);
  }
}

function clampStep(view) {
  view.half = Math.min(2, Math.max(1, view.half));
  view.step = Math.min(29, Math.max(0, view.step));
}
function advance(view, delta) {
  let position = (view.half - 1) * 30 + view.step + delta;
  position = Math.min(59, Math.max(0, position));
  view.half = Math.floor(position / 30) + 1;
  view.step = position % 30;
  return position;
}
function stopPlaying() {
  state.arena.playing = false;
  state.replay.playing = false;
  if (playTimer) clearInterval(playTimer);
  playTimer = null;
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  if (action === 'screen') { stopPlaying(); state.screen = button.dataset.screen; }
  else if (action === 'arena-play') {
    if (state.arena.playing) stopPlaying();
    else {
      if (state.arena.half === 2 && state.arena.step === 29) { state.arena.half = 1; state.arena.step = 0; }
      state.arena.playing = true;
      playTimer = setInterval(() => {
        if (advance(state.arena, 1) >= 59) stopPlaying();
        render();
      }, 750);
    }
  } else if (action === 'arena-forward') advance(state.arena, 1);
  else if (action === 'arena-back') advance(state.arena, -1);
  else if (action === 'arena-restart') { stopPlaying(); state.arena.half = 1; state.arena.step = 0; }
  else if (action === 'arena-half') { state.arena.half = Number(button.dataset.half); }
  else if (action === 'arena-swap') {
    [state.arena.botAId, state.arena.botBId] = [state.arena.botBId, state.arena.botAId];
  } else if (action === 'arena-random-seed') {
    // Next seed from a fixed LCG step: even seed picking is deterministic.
    state.arena.seed = (Math.imul(state.arena.seed, 1103515245) + 12345) % 1000000;
    state.arena.half = 1; state.arena.step = 0;
  } else if (action === 'arena-to-replay') {
    state.replay = { botAId: state.arena.botAId, botBId: state.arena.botBId, seed: state.arena.seed, half: state.arena.half, step: state.arena.step };
    state.screen = 'replay';
  } else if (action === 'replay-forward') advance(state.replay, 1);
  else if (action === 'replay-back') advance(state.replay, -1);
  else if (action === 'replay-restart') { state.replay.half = 1; state.replay.step = 0; }
  else if (action === 'replay-half') { state.replay.half = Number(button.dataset.half); }
  else if (action === 'replay-play') {
    if (state.replay.playing) stopPlaying();
    else {
      if (state.replay.half === 2 && state.replay.step === 29) { state.replay.half = 1; state.replay.step = 0; }
      state.replay.playing = true;
      playTimer = setInterval(() => {
        if (advance(state.replay, 1) >= 59) stopPlaying();
        render();
      }, 750);
    }
  }
  else if (action === 'replay-export') {
    state.developer.logText = exportDuelLogJson(replayDuel());
    state.developer.message = 'Replay log exported below — import re-runs the seed and verifies the hash.';
    state.screen = 'developer';
  } else if (action === 'custom-add') {
    const bot = makeCustomBot({
      name: state.developer.customName,
      headroomShare: Math.min(95, Math.max(5, state.developer.customShare)) / 100,
      minMarginPerUnit: state.developer.customDensity,
    });
    state.customBots = [...state.customBots.filter((b) => b.id !== bot.id), bot];
    state.arena.botAId = bot.id;
    state.arena.half = 1; state.arena.step = 0;
    state.screen = 'arena';
  } else if (action === 'log-export') {
    state.developer.logText = exportDuelLogJson(arenaDuel());
    state.developer.message = `Exported arena duel seed ${state.arena.seed}.`;
  } else if (action === 'log-download') {
    if (!state.developer.logText) state.developer.logText = exportDuelLogJson(arenaDuel());
    const url = URL.createObjectURL(new Blob([state.developer.logText], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = `botarena-duel-seed-${state.arena.seed}.json`; link.click();
    URL.revokeObjectURL(url);
  } else if (action === 'log-import') {
    const result = importDuelLogJson(state.developer.logText, state.customBots);
    state.developer.message = result.message;
    if (result.duel) {
      state.replay = { botAId: result.duel.botA.id, botBId: result.duel.botB.id, seed: result.duel.seed, half: 1, step: 0 };
    }
  }
  clampStep(state.arena); clampStep(state.replay);
  render();
});

document.addEventListener('change', (event) => {
  const field = event.target.closest('[data-change]');
  if (!field) return;
  const key = field.dataset.change;
  const value = field.value;
  if (key === 'arena-bot-a') state.arena.botAId = value;
  else if (key === 'arena-bot-b') state.arena.botBId = value;
  else if (key === 'arena-seed') { state.arena.seed = Number(value) || 0; state.arena.half = 1; state.arena.step = 0; }
  else if (key === 'replay-bot-a') state.replay.botAId = value;
  else if (key === 'replay-bot-b') state.replay.botBId = value;
  else if (key === 'replay-seed') { state.replay.seed = Number(value) || 0; state.replay.half = 1; state.replay.step = 0; }
  else if (key === 'arena-scrub' || key === 'replay-scrub') {
    const view = key === 'arena-scrub' ? state.arena : state.replay;
    const position = Math.min(59, Math.max(0, Number(value) || 0));
    view.half = Math.floor(position / 30) + 1;
    view.step = position % 30;
  }
  else if (key === 'compare-base') state.compare.baseId = value;
  else if (key === 'custom-name') state.developer.customName = value;
  else if (key === 'custom-share') state.developer.customShare = Number(value) || 55;
  else if (key === 'custom-density') state.developer.customDensity = Number(value) || 0;
  else if (key === 'log-text') { state.developer.logText = value; return; }
  render();
});

document.addEventListener('keydown', (event) => {
  if (event.target.matches('input, textarea, select')) return;
  const view = state.screen === 'replay' ? state.replay : state.arena;
  if (event.key === 'ArrowRight') { advance(view, 1); render(); }
  if (event.key === 'ArrowLeft') { advance(view, -1); render(); }
});

render();
