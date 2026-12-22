# BotArena — a replayable duel arena for autonomous bots

[![badge](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Hagai17/botarena-dec22/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Hagai17/botarena-dec22/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two autonomous bot strategies duel over sealed-bid delivery orders. Watch a
duel live, replay a loss order by order from its seed, check the round-robin
leaderboard, and compare two versions of your bot on identical tasks.

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity
  units** and pays at most **8–28 points** (its price ceiling).
- Each bot starts each playing with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their
  own remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only if it is **above the bot's cost (3 points per unit)**,
  **not above the ceiling**, and the bot has **enough capacity** left.
- The **lowest valid bid wins**; on equal bids the fixed **seat A priority**
  decides. An order with no valid bid goes to nobody.
- The winner spends the capacity and earns **bid − cost**.
- The same order sequence is played **twice with seats swapped** (so tie
  priority flips). The higher total score wins the duel; equal totals draw.

Everything is deterministic: the same seed and the same two bots always
produce exactly the same duel log, identified by a short hash shown on the
arena and replay screens (for example seed `880`, Marge vs Taktik, hash
`8f312293`, final 139–142).

## How to open the app

No build step and no network. Serve the `game/` folder with any static
server (ES modules do not load from a double-clicked file in Chrome):

```sh
node serve.ts          # then open http://localhost:8080
# or: python3 -m http.server --directory game 8080
```

Deep links for screenshots: `?shot=arena&seed=880&step=17`,
`?shot=replay`, `?shot=league`, `?shot=compare`, `?shot=developer`.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward and back through all 60 orders (30, twice, seats swapped) with
   both bids, the winner, capacity left and running score visible.
2. **Replay** — reopen any finished duel from its seed, step every order,
   and read why each order was won or lost. Seed and log hash are shown big.
3. **Leaderboard** — round-robin of all built-in bots, each pair in both
   seat orders on fixed seeds: wins, draws, losses, league points
   (3 per win, 1 per draw), average score, plus a head-to-head matrix.
4. **Version comparison** — version X and version Y of a bot face the same
   three opponents on the same seeds; see the score/win difference and the
   orders where the result changed, largest first.
5. **Developer** — the bot interface, a parameter-based custom bot builder,
   and JSON export/import of a full duel log (import re-runs the seed and
   verifies the hash).

## Built-in bots

| Bot | Style |
| --- | --- |
| Sprint | bids low (~32% of headroom) to win volume |
| Marge | bids for margin, keeps ~72% of headroom |
| Taktik | adapts to remaining capacity and orders left |
| Zufall-fix | seeded pseudo-random bids (same seed, same bids) |
| Kapitän | tiers bids by margin per capacity unit |
| Sparfuchs | patient sniper: passes unless a small order pays richly |

Each bot also has a tuned **v2** used by the version-comparison screen.

## Bot interface

A bot is a JavaScript function or module that receives the visible state and
returns an integer bid, or `null` to pass:

```js
export function bid(state) {
  // state: { seed, orderIndex, ordersLeft, size, ceiling,
  //          cost, capacityLeft, seat, seatPriority }
  if (state.capacityLeft < state.size) return null; // pass
  if (state.ceiling - state.cost < 3) return null;  // too thin
  return state.cost + 2; // integer bid, lowest valid wins
}
```

Bots see only their own visible state: order size, price ceiling and their
own remaining capacity (plus orders left and seat). The opponent's bid,
capacity and score stay hidden until the order is revealed. Seed any
randomness from `state.seed` so duels stay replayable.

## How to add a bot

1. Add a `bid(state)` function in `game/src/built-in-bots.js` (or a new
   module beside it), following the interface above.
2. Register it in `BUILT_IN_BOTS` with an id, name, style, colour and a
   one-line description. It then appears in every screen's bot pickers and
   in the leaderboard round-robin.
3. Optionally add two entries in `BOT_VERSIONS` so the version-comparison
   screen can diff your tuning against the same opponents and seeds.
4. Run `node --test tests/engine.test.mjs` — the rule tests cover bid
   validity, seat-swap fairness, determinism and log round-tripping.

No code handy? The Developer screen builds a playable custom bot from
parameters (headroom kept, minimum points per unit) and drops it into the
arena immediately.

## Duel log JSON

Export produces `botarena-duel-log/v1`: seed, hash, both bots, totals, the
30 orders and both playings with every bid, winner, capacity, score and
explanation. Import parses the log, re-runs the duel from its seed and bots,
and verifies the hash — a tampered log is reported, never silently trusted.

## Repository layout

- `game/` — the static app (`index.html` at its root, ES modules in
  `game/src/`: seeded orders, built-in bots, duel engine,
  leaderboard/compare, bot interface + log IO, screens, app shell).
- `main.ts` — Node 22 entry that copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `screenshots/` — 1280×480 captures rendered from live engine data by
  `tools/render-screenshots.py` (data dumped by `tools/dump-arena-data.mjs`).
- `tests/` — engine rule tests. `serve.ts` — tiny local static server.

## License

MIT — see [LICENSE](LICENSE).
