// Screen smoke tests: stub the DOM, load the real app shell, click through
// all five screens and check each renders its engine-driven content.
import assert from 'node:assert/strict';
import test from 'node:test';

const appElement = { innerHTML: '' };
const handlers = {};
globalThis.location = { search: '' };
globalThis.document = {
  querySelectorAll: () => ['arena', 'replay', 'league', 'compare', 'developer']
    .map((screen) => ({ dataset: { screen }, classList: { toggle() {} } })),
  getElementById: () => appElement,
  addEventListener: (type, handler) => { handlers[type] = handler; },
  createElement: () => ({ click() {} }),
};

await import('../game/src/app.js');

function click(action, extra = {}) {
  handlers.click({
    target: { closest: () => ({ dataset: { action, ...extra }, disabled: false }) },
  });
  return appElement.innerHTML;
}
function showScreen(screen) {
  return click('screen', { screen });
}

test('arena screen: live duel at seed 880, order 18, tie verdict', () => {
  const html = showScreen('arena');
  assert.match(html, /Arena — live duel/);
  assert.match(html, /Marge/);
  assert.match(html, /Taktik/);
  assert.match(html, /seed 880 · log hash 8f312293/);
  assert.match(html, /Equal bids 22/);
  assert.match(html, /bid 22/);
});

test('replay screen: seed and hash big, why-explanation present', () => {
  const html = showScreen('replay');
  assert.match(html, /seed 880 · hash 8f312293/);
  assert.match(html, /Why order 13/);
  assert.match(html, /seat priority gives the order to seat A \(Taktik\)/);
});

test('leaderboard screen: league points and head-to-head matrix', () => {
  const html = showScreen('league');
  assert.match(html, /Leaderboard — round-robin/);
  assert.match(html, /Kapitän/);
  assert.match(html, /<strong>96<\/strong>/);
  assert.match(html, /Head-to-head/);
});

test('version comparison screen: diff, wins and changed orders', () => {
  const html = showScreen('compare');
  assert.match(html, /Version comparison/);
  assert.match(html, /\+188/);
  assert.match(html, /Orders where the result changed/);
});

test('developer screen: bot interface and JSON export/import', () => {
  const html = showScreen('developer');
  assert.match(html, /bid\(state\)/);
  assert.match(html, /Export current arena duel/);
  assert.match(html, /Import &amp; verify hash/);
  const exported = click('log-export');
  assert.match(exported, /botarena-duel-log\/v1/);
  const imported = click('log-import');
  assert.match(imported, /Verified: re-running seed 880 reproduces hash 8f312293/);
});

test('transport: stepping forward and back moves the order', () => {
  showScreen('arena');
  assert.match(click('arena-forward'), /order 19 \/ 30/);
  assert.match(click('arena-back'), /order 18 \/ 30/);
  assert.match(click('arena-restart'), /order 1 \/ 30/);
});
