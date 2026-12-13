"""Optional browser smoke test (needs Python 3 with Playwright + Chromium). Not required to run or host the game.
Usage:  python3 tests/browser/smoke.py   (from the project root; serves the folder itself on a free local port)
Real mouse/keyboard input, three viewports, console-error and external-request checks, victory and defeat flow."""
import http.server, os, socketserver, sys, threading, json
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.environ.get("SAW_SHOTS", "/tmp/saw-shots")
os.makedirs(OUT, exist_ok=True)

def site_headers():
    """Headers from the `/*` block of _headers, so the game is tested under the same policy it ships with."""
    out, active = [], False
    for line in open(os.path.join(ROOT, "_headers"), encoding="utf8"):
        if line.strip() == "": active = False
        elif not line.startswith(" "): active = line.strip() == "/*"
        elif active and ":" in line: k, v = line.strip().split(":", 1); out.append((k, v.strip()))
    return out
SITE_HEADERS = site_headers()

class Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
    def end_headers(self):
        for k, v in SITE_HEADERS: self.send_header(k, v)
        super().end_headers()
srv = socketserver.TCPServer(("127.0.0.1", 0), Quiet); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{PORT}/index.html"

results = []
def check(name, ok, detail=""):
    results.append((name, bool(ok), detail)); print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))

def start(page, faction="aurelian", opponents="1", difficulty="normal"):
    page.check(f'input[name=faction][value={faction}]', force=True)
    page.select_option("#opponents", opponents); page.select_option("#difficulty", difficulty)
    page.click("#btn-start")
    page.wait_for_function("window.SAW.debug && window.SAW.debug.match")

def tile_xy(page, c, r):
    return page.evaluate("([c,r]) => { const s = SAW.debug.screenOf(c, r); const b = document.getElementById('viewport').getBoundingClientRect(); return [b.left + s.x, b.top + s.y]; }", [c, r])

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1366, "height": 820})
    page = ctx.new_page()
    errors, external = [], []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: external.append(r.url) if not r.url.startswith(f"http://127.0.0.1:{PORT}") and not r.url.startswith("data:") else None)
    page.goto(URL); page.wait_for_selector("#setup:not([hidden])")
    check("served with the shipped security headers", any(k == "Content-Security-Policy" for k, _ in SITE_HEADERS))
    check("setup dialog opens first", page.is_visible("#setup"))
    check("four faction options", page.locator("input[name=faction]").count() == 4)
    check("start button has focus", page.evaluate("document.activeElement.id") == "btn-start")
    check("page behind dialog is inert", page.evaluate("document.getElementById('app-shell').inert"))
    page.screenshot(path=f"{OUT}/1-setup-desktop.png")

    start(page, "meridian", "2", "normal")
    check("dialog closed and page active", page.evaluate("!document.getElementById('app-shell').inert && document.getElementById('setup').hidden"))
    check("player faction shown", page.inner_text("#player-faction") == "MERIDIAN COMPACT", page.inner_text("#player-faction"))
    check("two opponent blocks", page.locator(".opponent").count() == 2)
    check("opponents are different factions", page.evaluate("new Set(Object.values(SAW.debug.game.factions).map(f => f.type)).size") == 3)
    check("same start credits for everyone", page.evaluate("(() => { const m = SAW.match.create({ player: 'meridian', opponents: 2 }); return Object.values(m.game.factions).every(f => f.credits === SAW.RULES.startingCredits); })()"))

    # real mouse: build a Supply Center beside the HQ
    page.click("#build-menu button:nth-child(1)")
    placed = False
    for dc, dr in [(2, 0), (0, 2), (-2, 0), (0, -2), (2, 2), (-2, -2)]:
        x, y = tile_xy(page, 6 + dc, 6 + dr); page.mouse.click(x, y)
        if "construction started" in page.inner_text("#build-msg"): placed = True; break
        page.click("#build-menu button:nth-child(1)")
    check("mouse placement starts construction", placed, page.inner_text("#build-msg"))
    check("credits charged at faction price", page.evaluate("SAW.debug.game.factions.player.spent") == 400, str(page.evaluate("SAW.debug.game.factions.player.spent")))
    page.wait_for_timeout(300)
    page.keyboard.press("p")
    t0 = page.evaluate("SAW.debug.game.time"); page.wait_for_timeout(500)
    check("P pauses the simulation", page.evaluate("SAW.debug.paused") and abs(page.evaluate("SAW.debug.game.time") - t0) < 1e-9)
    check("pause button reflects state", page.get_attribute("#btn-pause", "aria-pressed") == "true")
    page.keyboard.press("p"); page.wait_for_timeout(300)
    check("P resumes", not page.evaluate("SAW.debug.paused") and page.evaluate("SAW.debug.game.time") > t0)
    page.screenshot(path=f"{OUT}/2-playing-desktop.png")

    # Train through the UI: finish barracks quickly by letting time pass in-sim (speed the clock using the same step function).
    page.evaluate("for (let i = 0; i < 1200; i++) SAW.match.step(SAW.debug.match, 0.05)")  # 60 s of simulated time
    check("simulation advances with AI active", page.evaluate("SAW.debug.game.units.length + SAW.debug.game.buildings.length") > 6)

    # Phase 3 regression with real input: build a Barracks, train a Rifleman, select it, move it, box-select it.
    page.evaluate("SAW.debug.game.factions.player.credits = 2000")
    page.click("#build-menu button:nth-child(4)")  # Infantry Barracks
    bpos = None
    for dc, dr in [(-2, 2), (2, -2), (3, 0), (0, 3), (-3, 0), (0, -3)]:
        x, y = tile_xy(page, 6 + dc, 6 + dr); page.mouse.click(x, y)
        if "construction started" in page.inner_text("#build-msg"): bpos = (6 + dc, 6 + dr); break
        page.click("#build-menu button:nth-child(4)")
    check("barracks placed with the mouse", bpos is not None)
    page.evaluate("for (let i = 0; i < 400; i++) SAW.match.step(SAW.debug.match, 0.05)")  # 20 s of simulated time
    page.evaluate("SAW.debug.game.factions.player.credits = 2000")
    x, y = tile_xy(page, *bpos); page.mouse.click(x, y); page.wait_for_timeout(150)
    check("clicking the barracks selects it", page.is_visible("#sel-building") and "Barracks" in page.inner_text("#sb-name"), page.inner_text("#sb-name"))
    check("TRAIN button is offered at the faction's price", page.locator("#train-buttons button").count() >= 1 and "60 cr" in page.inner_text("#train-buttons button:nth-child(1)"), page.inner_text("#train-buttons"))
    page.click("#train-buttons button:nth-child(1)")
    check("training charges credits", page.evaluate("SAW.debug.game.factions.player.queue.length") == 1)
    page.evaluate("for (let i = 0; i < 160; i++) SAW.match.step(SAW.debug.match, 0.05)")
    check("a unit appears", page.evaluate("SAW.combat.unitsOf(SAW.debug.game, 'player').length") >= 1)
    page.keyboard.press("Escape")
    page.focus("#viewport"); page.keyboard.press("q"); page.wait_for_timeout(150)
    check("Q selects all units", page.is_visible("#sel-units") and page.inner_text("#su-count") != "0")
    u0 = page.evaluate("(() => { const u = SAW.combat.unitsOf(SAW.debug.game, 'player')[0]; return [u.c, u.r]; })()")
    tx, ty = u0[0] + 4, u0[1] + 2
    x, y = tile_xy(page, tx, ty); page.mouse.click(x, y, button="right")
    page.evaluate("for (let i = 0; i < 120; i++) SAW.match.step(SAW.debug.match, 0.05)")
    u1 = page.evaluate("(() => { const u = SAW.combat.unitsOf(SAW.debug.game, 'player')[0]; return [u.c, u.r]; })()")
    check("right-click moves the selected unit", u1 != u0, f"{u0} -> {u1}")
    page.keyboard.press("Escape"); page.keyboard.press("Escape")
    bx, by = tile_xy(page, u1[0], u1[1])
    page.keyboard.down("Shift"); page.mouse.move(bx - 60, by - 70); page.mouse.down(); page.mouse.move(bx + 60, by + 30, steps=5); page.mouse.up(); page.keyboard.up("Shift"); page.wait_for_timeout(150)
    check("Shift-drag box-selects the unit", page.is_visible("#sel-units"))

    # Victory: remove all AI buildings
    page.evaluate("SAW.debug.game.buildings = SAW.debug.game.buildings.filter(b => b.owner === 'player')")
    page.wait_for_selector("#result:not([hidden])", timeout=3000)
    check("victory dialog shows", page.inner_text("#result-title") == "VICTORY")
    check("result table lists all three factions", page.locator("#result-table tbody tr").count() == 3)
    check("result focus on new match", page.evaluate("document.activeElement.id") == "btn-again")
    page.screenshot(path=f"{OUT}/3-victory-desktop.png")
    page.click("#btn-review"); check("view map closes result", page.evaluate("document.getElementById('result').hidden && !document.getElementById('app-shell').inert"))
    t1 = page.evaluate("SAW.debug.game.time"); page.wait_for_timeout(300)
    check("simulation stays stopped after the match ends", page.evaluate("SAW.debug.game.time") == t1)

    # Defeat in a fresh match
    page.click("#btn-new"); page.wait_for_selector("#setup:not([hidden])")
    start(page, "kestrel", "3", "hard")
    check("three opponents rendered", page.locator(".opponent").count() == 3)
    page.evaluate("SAW.debug.game.buildings = SAW.debug.game.buildings.filter(b => b.owner !== 'player')")
    page.wait_for_selector("#result:not([hidden])", timeout=3000)
    check("defeat dialog shows", page.inner_text("#result-title") == "DEFEAT")
    page.click("#btn-again"); page.wait_for_selector("#setup:not([hidden])")
    check("new match from result reopens setup", True)

    # Full-length smoke: a real AI-vs-player match runs for a while with no errors (player idle, hard).
    start(page, "vostrian", "1", "hard")
    page.wait_for_timeout(4000)
    check("no console errors on desktop", not errors, "; ".join(errors[:3]))
    check("no external requests (offline-capable)", not external, ", ".join(external[:3]))
    check("no horizontal overflow at 1366", page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
    ctx.close()

    for name, vp in [("tablet", {"width": 768, "height": 1024}), ("phone", {"width": 390, "height": 844})]:
        c2 = browser.new_context(viewport=vp, has_touch=(name == "phone"), is_mobile=(name == "phone"))
        pg = c2.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.goto(URL); pg.wait_for_selector("#setup:not([hidden])")
        pg.screenshot(path=f"{OUT}/4-setup-{name}.png")
        dlg = pg.evaluate("(() => { const d = document.querySelector('#setup .dialog').getBoundingClientRect(); return [d.left >= 0, d.right <= window.innerWidth]; })()")
        check(f"{name}: setup dialog fits horizontally", all(dlg), str(dlg))
        start(pg, "kestrel", "1", "easy")
        pg.wait_for_timeout(800)
        pg.screenshot(path=f"{OUT}/5-playing-{name}.png", full_page=True)
        check(f"{name}: no horizontal overflow", pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), str(pg.evaluate("document.documentElement.scrollWidth")))
        check(f"{name}: no script errors", not errs, "; ".join(errs[:3]))
        c2.close()
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)} passed, {len(failed)} failed")
sys.exit(1 if failed else 0)
