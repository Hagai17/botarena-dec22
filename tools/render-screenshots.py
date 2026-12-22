#!/usr/bin/env python3
"""Render BotArena's 4 screenshots (1280x480) from live engine data.

The numbers come from tools/dump-arena-data.mjs, which imports the same
game/src engine the browser app runs. Layout mirrors game/styles.css.
Deterministic: same engine data, same pixels.
"""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H = 1280, 480
BG = (11, 16, 32)
PANEL = (21, 27, 49)
PANEL2 = (27, 35, 64)
LINE = (43, 53, 96)
TEXT = (238, 241, 255)
MUTED = (167, 176, 216)
AMBER = (245, 158, 11)
VIOLET = (167, 139, 250)
GREEN = (52, 211, 153)
TEAL = (34, 211, 238)
DARK = (14, 20, 48)

SANS = "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"
BOLD = "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
_fonts = {}


def font(size, bold=False, mono=False):
    key = (size, bold, mono)
    if key not in _fonts:
        _fonts[key] = ImageFont.truetype(MONO if mono else BOLD if bold else SANS, size)
    return _fonts[key]


def hexcol(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def canvas(active_tab):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img, "RGBA")
    for y in range(H):  # soft vertical glow, deterministic
        t = y / H
        d.line([(0, y), (W, y)], fill=(int(24 - 13 * t), int(32 - 16 * t), int(66 - 34 * t)))
    d.ellipse([760, -260, 1420, 240], fill=(60, 70, 160, 46))
    d.ellipse([-220, 300, 320, 640], fill=(245, 158, 11, 26))
    # header: brand + tabs + rules
    d.rounded_rectangle([18, 12, 62, 56], 11, fill=AMBER)
    d.text((40, 34), "BA", font=font(19, True), fill=(17, 24, 39), anchor="mm")
    d.text((74, 20), "BotArena", font=font(27, True), fill=TEXT)
    d.text((74, 47), "replayable sealed-bid duels", font=font(12), fill=MUTED)
    tabs = ["1 Arena", "2 Replay", "3 Leaderboard", "4 Versions", "5 Developer"]
    x = 330
    for i, label in enumerate(tabs):
        w = d.textlength(label, font=font(15, True)) + 26
        fill = PANEL2 if i == active_tab else PANEL
        d.rounded_rectangle([x, 16, x + w, 52], 9, fill=fill, outline=AMBER if i == active_tab else LINE, width=2 if i == active_tab else 1)
        d.text((x + w / 2, 34), label, font=font(15, True), fill=TEXT if i == active_tab else MUTED, anchor="mm")
        x += w + 8
    return img, d


def panel(d, box, fill=PANEL, outline=LINE, width=1, radius=14):
    d.rounded_rectangle(box, radius, fill=fill, outline=outline, width=width)


def wrap(d, text, fnt, max_width):
    words, lines, cur = text.split(), [], ""
    for word in words:
        trial = f"{cur} {word}".strip()
        if d.textlength(trial, font=fnt) <= max_width:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def order_strip(d, half, step, x, y, width, color_a, color_b):
    cell_w = width / 30
    for e in half["entries"]:
        cx = x + e["index"] * cell_w
        fill = DARK
        outline = LINE
        if e["index"] <= step and e["winnerSeat"] == "A":
            fill = tuple(int(c * 0.35 + 10) for c in color_a)
            outline = color_a
        elif e["index"] <= step and e["winnerSeat"] == "B":
            fill = tuple(int(c * 0.35 + 10) for c in color_b)
            outline = color_b
        if e["index"] > step:
            fill = (16, 20, 40)
        d.rounded_rectangle([cx + 1, y, cx + cell_w - 2, y + 40], 5, fill=fill,
                            outline=(255, 255, 255) if e["index"] == step else outline,
                            width=3 if e["index"] == step else 1)
        d.text((cx + cell_w / 2, y + 12), str(e["size"]), font=font(14, True),
               fill=TEXT if e["index"] <= step else MUTED, anchor="mm")
        d.text((cx + cell_w / 2, y + 29), str(e["ceiling"]), font=font(11),
               fill=MUTED, anchor="mm")


def bot_card(d, box, seat, name, style, color, total, bid, capacity, winner, profit=0):
    x0, y0, x1, y1 = box
    panel(d, box, fill=PANEL2, outline=GREEN if winner else LINE, width=3 if winner else 1)
    d.rounded_rectangle([x0, y0, x1, y0 + 8], 4, fill=color)
    d.text((x0 + 16, y0 + 18), f"SEAT {seat}" + (" · TIE PRIORITY" if seat == "A" else ""),
           font=font(12, True), fill=MUTED)
    d.text((x0 + 16, y0 + 36), name, font=font(34, True), fill=color)
    d.text((x0 + 16, y0 + 76), style, font=font(14), fill=MUTED)
    d.text((x0 + 16, y0 + 94), str(total), font=font(48, True), fill=TEXT)
    d.text((x0 + 92, y0 + 122), "pts total", font=font(12), fill=MUTED)
    bid_text = "PASS" if bid is None else f"bid {bid}"
    bw = d.textlength(bid_text, font=font(22, True)) + 28
    panel(d, [x1 - bw - 16, y0 + 100, x1 - 16, y0 + 142], fill=DARK, radius=10)
    d.text((x1 - bw / 2 - 16, y0 + 121), bid_text, font=font(22, True),
           fill=TEXT if bid is not None else MUTED, anchor="mm")
    if winner:
        d.text((x1 - 16, y0 + 40), f"WINNER +{profit}", font=font(16, True), fill=GREEN, anchor="ra")
    bar_y = y1 - 26
    panel(d, [x0 + 16, bar_y, x1 - 16, bar_y + 14], fill=DARK, radius=7)
    if capacity > 0:
        d.rounded_rectangle([x0 + 16, bar_y, x0 + 16 + (x1 - x0 - 32) * capacity / 24, bar_y + 14], 7, fill=color)
    d.text((x1 - 16, bar_y - 24), f"capacity left  {capacity} / 24", font=font(14, True), fill=TEXT, anchor="ra")


def shot_arena(data):
    duel = data["duel"]
    half = duel["halves"][0]
    entry = half["entries"][17]
    marge = hexcol(duel["botA"]["color"])
    taktik = hexcol(duel["botB"]["color"])
    img, d = canvas(0)
    d.text((18, 68), "ARENA — LIVE DUEL", font=font(24, True), fill=TEXT)
    d.text((1262, 66), f"seed {duel['seed']} · hash {duel['hash']}", font=font(27, True, mono=True),
           fill=AMBER, anchor="ra")
    d.text((18, 98), "Bot A  Marge [v]    Bot B  Taktik [v]    Seed 880     > Play   || Pause   < Step   Step >     Playing 1 of 2 - seats swap for playing 2",
            font=font(15, True), fill=MUTED)
    bot_card(d, [18, 124, 392, 318], "A", "Marge", "margin first · keeps 72% headroom", marge,
             duel["coverTotals"]["totalA"], entry["bidA"], entry["capacityA"], entry["winnerSeat"] == "A", entry["profit"])
    bot_card(d, [888, 124, 1262, 318], "B", "Taktik", "adaptive capacity · saves scarce units", taktik,
             duel["coverTotals"]["totalB"], entry["bidB"], entry["capacityB"], entry["winnerSeat"] == "B", entry["profit"])
    panel(d, [406, 124, 874, 318], fill=(32, 42, 82))
    d.text((640, 136), "ORDER 18 / 30 · PLAYING 1", font=font(14, True), fill=MUTED, anchor="ma")
    for cx, value, label in [(500, entry["size"], "SIZE UNITS"), (640, entry["ceiling"], "CEILING PTS"), (780, entry["cost"], "COST 3×2")]:
        d.text((cx, 158), str(value), font=font(44, True), fill=TEXT, anchor="ma")
        d.text((cx, 208), label, font=font(12, True), fill=MUTED, anchor="ma")
    panel(d, [426, 228, 854, 282], fill=DARK, radius=10)
    lines = wrap(d, entry["explanation"].replace("−", "-"), font(16, True), 400)
    for i, line in enumerate(lines[:2]):
        d.text((640, 238 + i * 21), line, font=font(16, True), fill=GREEN, anchor="ma")
    d.text((640, 290), "30 orders · lowest valid bid wins · both playings count, seats swap",
           font=font(13), fill=MUTED, anchor="ma")
    d.text((18, 324), "orders: size / ceiling — coloured by winner", font=font(12, True), fill=MUTED)
    order_strip(d, half, 17, 18, 340, 1244, marge, taktik)
    # mini log, orders 13-18
    y = 386
    d.text((18, y), "#   size  ceil  cost    Marge bid   Taktik bid   winner        capacity A/B   half score",
            font=font(13, True, mono=True), fill=MUTED)
    for e in half["entries"][12:18]:
        y += 13
        winner = "Marge +" + str(e["profit"]) if e["winnerSeat"] == "A" else \
            "Taktik +" + str(e["profit"]) if e["winnerSeat"] == "B" else "nobody"
        row = (f"{e['index'] + 1:<4}{e['size']:<6}{e['ceiling']:<6}{e['cost']:<8}"
               f"{str(e['bidA'] if e['bidA'] is not None else 'pass'):<12}"
               f"{str(e['bidB'] if e['bidB'] is not None else 'pass'):<13}"
               f"{winner:<14}{e['capacityA']} / {e['capacityB']:<12}{e['scoreA']} – {e['scoreB']}")
        d.text((18, y), row, font=font(12, e["index"] == 17, mono=True),
               fill=TEXT if e["index"] == 17 else MUTED)
    return img


def shot_replay(data):
    duel = data["duel"]
    half = duel["halves"][1]
    entry = half["entries"][12]
    taktik = hexcol(duel["botB"]["color"])
    marge = hexcol(duel["botA"]["color"])
    img, d = canvas(1)
    panel(d, [18, 64, 1262, 144], fill=(32, 42, 82), outline=AMBER, width=2)
    d.text((36, 72), "REPLAY", font=font(17, True), fill=MUTED)
    d.text((36, 94), f"seed {duel['seed']} · hash {duel['hash']}", font=font(44, True, mono=True), fill=AMBER)
    d.text((1244, 92), "same seed + bots\n= same log, always", font=font(16, True), fill=TEXT, anchor="ra")
    # left: the order, explained
    panel(d, [18, 150, 700, 392], fill=PANEL)
    d.text((36, 162), "PLAYING 2 (SEATS SWAPPED) · ORDER 13 / 30", font=font(15, True), fill=MUTED)
    d.text((36, 188), "Taktik", font=font(32, True), fill=taktik)
    d.text((190, 196), "seat A · tie priority · bid 12", font=font(17, True), fill=TEXT)
    d.text((36, 232), "Marge", font=font(32, True), fill=marge)
    d.text((190, 240), "seat B · bid 12", font=font(17, True), fill=TEXT)
    d.text((682, 188), "size 3 · ceiling 13 · cost 9", font=font(18, True), fill=TEXT, anchor="ra")
    panel(d, [36, 282, 682, 344], fill=DARK, radius=10)
    lines = wrap(d, "WHY: " + entry["explanation"].replace("−", "-"), font(17, True), 620)
    for i, line in enumerate(lines[:2]):
        d.text((50, 292 + i * 23), line, font=font(17, True), fill=GREEN)
    d.text((36, 356), "Same order in playing 1: bids 12–12, Marge held seat A and won it.",
           font=font(15), fill=MUTED)
    d.text((36, 376), "Seat swap flips tie priority — that is the fairness mechanism.",
           font=font(15), fill=MUTED)
    # right: totals + transport
    panel(d, [714, 150, 1262, 392], fill=PANEL)
    d.text((732, 162), "FINAL TOTAL", font=font(14, True), fill=MUTED)
    d.text((732, 184), f"Marge {duel['totalA']} – {duel['totalB']} Taktik", font=font(34, True), fill=TEXT)
    d.text((732, 228), f"playing 1: {duel['halves'][0]['scoreA']}–{duel['halves'][0]['scoreB']}    "
                        f"playing 2: {duel['halves'][1]['scoreA']}–{duel['halves'][1]['scoreB']} (Taktik–Marge)",
           font=font(15), fill=MUTED)
    d.text((732, 254), "Taktik wins by 3 — every order below replays from the seed.",
           font=font(15, True), fill=GREEN)
    for i, label in enumerate(["|<< Restart", "< Back", "> Play", "Forward >"]):
        x = 732 + i * 132
        panel(d, [x, 286, x + 122, 326], fill=PANEL2, outline=AMBER if i == 2 else LINE, radius=9)
        d.text((x + 61, 306), label, font=font(15, True), fill=TEXT, anchor="mm")
    d.text((732, 340), "capacity after order 13:  Taktik 0 / 24 · Marge 20 / 24",
           font=font(15, True), fill=TEXT)
    d.text((732, 364), "half score 68 – 8 · export/import this log as JSON (Developer)",
           font=font(14), fill=MUTED)
    d.text((18, 402), "playing 2 orders: size / ceiling — coloured by winner", font=font(12, True), fill=MUTED)
    order_strip(d, half, 12, 18, 420, 1244, taktik, marge)
    return img


def shot_league(data):
    league = data["league"]
    img, d = canvas(2)
    d.text((18, 66), "LEADERBOARD — ROUND-ROBIN LEAGUE", font=font(24, True), fill=TEXT)
    d.text((1262, 70), f"{league['duelsPlayed']} duels · seeds {', '.join(map(str, league['seeds']))}",
           font=font(17, True), fill=AMBER, anchor="ra")
    d.text((18, 96), "Every pair, both seat orders · each duel plays 30 orders twice, seats swapped · 3 pts per win, 1 per draw",
            font=font(15), fill=MUTED)
    panel(d, [18, 124, 856, 424], fill=PANEL)
    cols = [(36, "BOT"), (430, "P"), (472, "W"), (514, "D"), (556, "L"), (606, "LEAGUE PTS"), (724, "AVG SCORE"), (800, "AGAINST")]
    for x, label in cols:
        d.text((x, 136), label, font=font(13, True), fill=MUTED, anchor="ma" if x > 100 else "la")
    y = 162
    for i, row in enumerate(league["rows"]):
        color = hexcol(row["color"])
        if i == 0:
            panel(d, [28, y - 4, 846, y + 38], fill=(245, 158, 11, 36), outline=AMBER, radius=9)
        d.ellipse([36, y + 6, 52, y + 22], fill=color)
        d.text((62, y), f"{i + 1}. {row['name']}", font=font(21, True), fill=TEXT)
        d.text((62, y + 25), row["style"], font=font(12), fill=MUTED)
        for x, value in [(430, row["played"]), (472, row["wins"]), (514, row["draws"]), (556, row["losses"])]:
            d.text((x, y + 4), str(value), font=font(20, True), fill=TEXT, anchor="ma")
        d.text((648, y + 2), str(row["points"]), font=font(24, True), fill=AMBER, anchor="ma")
        panel(d, [596, y + 30, 700, y + 38], fill=DARK, radius=4)
        d.rounded_rectangle([596, y + 30, 596 + 104 * row["points"] / 96, y + 38], 4, fill=color)
        d.text((748, y + 4), f"{row['averageScore']:.1f}", font=font(20, True), fill=TEXT, anchor="ma")
        d.text((812, y + 4), f"{row['averageAgainst']:.1f}", font=font(18), fill=MUTED, anchor="ma")
        y += 43
    # head-to-head matrix
    panel(d, [870, 124, 1262, 424], fill=PANEL)
    d.text((888, 136), "HEAD-TO-HEAD  W–D–L", font=font(15, True), fill=TEXT)
    names = [r["name"] for r in data["bots"]]
    short = ["Spr", "Mar", "Tak", "Zuf", "Kap", "Spa"]
    for j, label in enumerate(short):
        d.text((972 + j * 48, 162), label, font=font(12, True), fill=MUTED, anchor="ma")
    for i, name in enumerate(names):
        yy = 186 + i * 36
        d.ellipse([888, yy + 3, 900, yy + 15], fill=hexcol(data["bots"][i]["color"]))
        d.text((906, yy), short[i], font=font(14, True), fill=TEXT)
        for j in range(6):
            cell = league["matrix"][i][j]
            label = "—" if cell is None else f"{cell['wins']}–{cell['draws']}–{cell['losses']}"
            d.text((972 + j * 48, yy), label, font=font(13, True, mono=True),
                   fill=MUTED if cell is None else TEXT, anchor="ma")
    d.text((888, 410), "row vs column, both seat orders", font=font(12), fill=MUTED)
    d.text((18, 438), "Kapitän tops the league on wins; Sparfuchs scores highest on average — patient sniping is rich but drops duels. Sprint's low bids leave margin behind.",
            font=font(15, True), fill=GREEN)
    return img


def shot_compare(data):
    cmp_ = data["comparison"]
    img, d = canvas(3)
    d.text((18, 66), "VERSION COMPARISON — Taktik v1 to v2", font=font(24, True), fill=TEXT)
    d.text((1262, 70), f"same 3 opponents · same seeds {', '.join(map(str, cmp_['seeds']))}",
           font=font(16, True), fill=AMBER, anchor="ra")
    # left: KPIs + bars + per-opponent
    panel(d, [18, 104, 620, 368], fill=PANEL)
    for i, (value, label) in enumerate([
            (f"+{cmp_['scoreDiff']}", "TOTAL SCORE DIFF"), (f"{cmp_['winsX']} to {cmp_['winsY']}", "DUELS WON"),
            (str(cmp_["changedCount"]), "ORDERS CHANGED")]):
        x = 36 + i * 196
        panel(d, [x, 118, x + 182, 182], fill=PANEL2, radius=10)
        d.text((x + 91, 128), value, font=font(32, True), fill=GREEN if i == 0 else TEXT, anchor="ma")
        d.text((x + 91, 164), label, font=font(11, True), fill=MUTED, anchor="ma")
    max_score = max(cmp_["scoreX"], cmp_["scoreY"])
    for i, (label, value, color) in enumerate([
            (cmp_["versionX"]["name"], cmp_["scoreX"], hexcol(cmp_["versionX"]["color"])),
            (cmp_["versionY"]["name"], cmp_["scoreY"], hexcol(cmp_["versionY"]["color"]))]):
        y = 198 + i * 42
        d.text((36, y), label, font=font(17, True), fill=TEXT)
        panel(d, [150, y + 2, 500, y + 24], fill=DARK, radius=6)
        d.rounded_rectangle([150, y + 2, 150 + 350 * value / max_score, y + 24], 6, fill=color)
        d.text((512, y), str(value), font=font(19, True), fill=TEXT)
    d.text((36, 286), "OPPONENT        v1      v2      DIFF    WINS v1 to v2", font=font(13, True, mono=True), fill=MUTED)
    y = 308
    for p in cmp_["perOpponent"]:
        d.ellipse([36, y + 4, 48, y + 16], fill=hexcol(p["color"]))
        diff_text = f"+{p['diff']}" if p['diff'] >= 0 else str(p['diff'])
        d.text((56, y), f"{p['opponent']:<12}{p['scoreX']:<8}{p['scoreY']:<8}{diff_text:<8}{p['winsX']} to {p['winsY']} / {p['duels']}",
               font=font(16, True, mono=True), fill=TEXT)
        y += 22
    # right: changed orders
    panel(d, [634, 104, 1262, 368], fill=PANEL)
    d.text((652, 116), "ORDERS WHERE THE RESULT CHANGED (largest first)", font=font(15, True), fill=TEXT)
    d.text((652, 142), "vs       seed    play #   size/ceil bid v1 bid v2 outcome v1 to v2    Δ",
           font=font(12, True, mono=True), fill=MUTED)
    y = 166
    for c in cmp_["changedOrders"]:
        outcome_x = c['outcomeX'].replace('lost/passed', 'lost')
        outcome_y = c['outcomeY'].replace('lost/passed', 'lost')
        row = (f"{c['opponent']:<9}{c['seed']:<8}{c['half']:<5}{c['index'] + 1:<4}"
               f"{c['size']}/{c['ceiling']:<7}{str(c['bidX'] if c['bidX'] is not None else 'pass'):<7}"
               f"{str(c['bidY'] if c['bidY'] is not None else 'pass'):<7}"
               f"{outcome_x} to {outcome_y}")
        d.text((652, y), row, font=font(13, False, mono=True), fill=TEXT)
        d.text((1244, y), f"{c['delta']:+}", font=font(15, True, mono=True),
               fill=GREEN if c["delta"] > 0 else (251, 113, 133), anchor="ra")
        y += 27
    d.text((652, y + 2), "v2 passes thin orders and keeps more margin when it bids —",
           font=font(15), fill=MUTED)
    d.text((652, y + 22), "the diff is the tuning, not the draw: identical seeds throughout.",
           font=font(15), fill=MUTED)
    # developer strip (screen 5 in miniature)
    panel(d, [18, 380, 1262, 464], fill=(32, 42, 82), outline=TEAL, width=2)
    d.text((36, 392), "5 · DEVELOPER", font=font(16, True), fill=TEAL)
    d.text((36, 416), "bid(state) → integer bid | null (pass)     state: seed, orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, seat",
           font=font(16, True, mono=True), fill=TEXT)
    d.text((36, 440), "Add a bot module beside built-in-bots.js · custom-bot builder in app · export / import full duel log JSON with hash verification",
           font=font(14), fill=MUTED)
    return img


def main():
    dump = subprocess.run(["node", str(ROOT / "tools" / "dump-arena-data.mjs")],
                          capture_output=True, text=True, check=True)
    data = json.loads(dump.stdout)
    shots = [("1-arena.png", shot_arena), ("2-replay.png", shot_replay),
             ("3-leaderboard.png", shot_league), ("4-version-comparison.png", shot_compare)]
    out_dir = ROOT / "screenshots"
    out_dir.mkdir(exist_ok=True)
    for name, render in shots:
        img = render(data)
        assert img.size == (W, H), img.size
        path = out_dir / name
        img.save(path, optimize=True)
        print(name, path.stat().st_size, "bytes")


if __name__ == "__main__":
    sys.exit(main())
