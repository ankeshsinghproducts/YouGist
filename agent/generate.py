"""One section in, checked cards out.  usage: python agent/generate.py <video_id> <section_no> <start> <end> <lead_skill> [theme]"""
import json, re, shutil, subprocess, sys, datetime
from pathlib import Path
from transcript import load

ROOT = Path(__file__).resolve().parent
ANIMS = {"cycle": (3, 6), "chain": (3, 4), "fork": (3, 3), "barrier": (3, 3), "balance": (2, 2),
         "contrast": (4, 4), "growth": (3, 5), "hub": (3, 7), "set": (2, 4), "dial": (3, 3)}
NEEDS = {"quiz": ("body", "options", "right", "why"), "picker": ("body", "items"),
         "chain": ("body", "paths"), "compare": ("sides",), "text": ("body",)}
norm = lambda t: " ".join(re.sub(r"\[[^\]]*\]|>>|[^a-z0-9' ]", " ", t.lower()).split())

def clean(v):  # model text goes into a web page, so no markup gets through
    if isinstance(v, str): return v.replace("<", "").replace(">", "")
    if isinstance(v, list): return [clean(x) for x in v]
    if isinstance(v, dict): return {k: clean(x) for k, x in v.items()}
    return v

LABEL_MAX = 26  # the model is asked for 18; the drawing wraps longer labels onto two lines

def drop_long(item):
    """A label too long to draw costs that one animation, not the whole section."""
    if item.get("anim") and any(len(str(x)) > LABEL_MAX for x in item.get("slots") or []):
        item["anim"] = item["slots"] = None

def anim_errors(a, slots):
    if a is None: return []
    if a not in ANIMS: return [f"unknown animation {a}"]
    lo, hi = ANIMS[a]; s = slots or []
    errors = [] if lo <= len(s) <= hi else [f"{a} needs {lo}-{hi} slots"]
    return errors

def cite_errors(cite, lines):
    errors = [] if cite else ["no citation"]
    for t, phrase in cite or []:
        near = norm(" ".join(x["text"] for x in lines if t - 8 <= x["start"] <= t + 25))
        if norm(phrase) not in near: errors.append(f'cite "{phrase}" not found near {t}s')
    return errors

def check(cards, lines, start, end):
    errors = []
    speech = norm(" ".join(x["text"] for x in lines))
    if not 1 <= len(cards) <= 8: errors.append("expected 1 to 8 cards")
    for n, c in enumerate(cards, 1):
        bad = lambda msg: errors.append(f"card {n}: {msg}")
        for k in ("h", "said", "t", "clip", "cite", "anim"):
            if k not in c: bad(f"missing {k}")
        if c.get("t") not in NEEDS: bad("unknown activity")
        else: [bad(f"missing {k}") for k in NEEDS[c["t"]] if k not in c]
        [bad(m) for m in anim_errors(c.get("anim"), c.get("slots"))]
        clip = c.get("clip") or [0, 0]
        if not (start <= clip[0] < clip[1] <= end): bad("clip outside the section")
        [bad(m) for m in cite_errors(c.get("cite"), lines)]
        words = norm(c.get("said", "")).split()
        if any(" ".join(words[i:i + 12]) in speech for i in range(len(words) - 11)):
            bad("said copies the speech; use your own words")
    return errors

class ModelError(Exception):
    """The call to Claude itself failed (not signed in, offline, limit reached)."""

def ask(system, user):
    exe = shutil.which("claude")
    if not exe: raise ModelError("Claude Code is not installed or not on your PATH.")
    r = subprocess.run([exe, "-p", "--tools", "", "--strict-mcp-config", "--setting-sources", "",
                        "--no-session-persistence", "--system-prompt", system],
                       input=user, capture_output=True, text=True, encoding="utf-8", timeout=600)
    if r.returncode: raise ModelError("Claude call failed: " + (r.stderr or r.stdout)[:500])
    return r.stdout

def make_cards(video, section, start, end, skills, theme, extra=""):
    """Cards for one stretch of a saved video. The first skill leads."""
    lines = [x for x in video["lines"] if start <= x["start"] < end]
    system = "\n\n".join((ROOT / "context" / f).read_text(encoding="utf-8") for f in ["base.md"] + [f"{s}.md" for s in skills])
    user = (f"Main theme of the video: {theme}.\n"
            f"Section runs from {start}s to {end}s.\n<transcript>\n"
            + "\n".join(f'{int(x["start"])} {x["text"]}' for x in lines) + "\n</transcript>" + extra)
    feedback = ""
    for attempt in (1, 2):
        reply = ask(system, user + feedback)
        try:
            cards = clean(json.loads(reply[reply.index("{"):reply.rindex("}") + 1])["cards"])
            for c in cards: drop_long(c)
            errors = check(cards, lines, start, end)
        except (ValueError, KeyError, TypeError) as e:
            cards, errors = [], [f"reply was not in the format: {e}"]
        (ROOT / "logs").mkdir(exist_ok=True)
        with open(ROOT / "logs" / "audit.jsonl", "a", encoding="utf-8") as log:
            log.write(json.dumps({"date": datetime.date.today().isoformat(), "video": video["id"], "section": section,
                                  "attempt": attempt, "errors": errors,
                                  "animations": [c.get("anim") for c in cards]}) + "\n")
        print(f"attempt {attempt}: {len(cards)} cards, {len(errors)} problems", *errors, sep="\n  ")
        if not errors: break
        feedback = "\n\nYour last reply failed these checks, so fix them and reply again:\n" + "\n".join(errors) + "\nLast reply:\n" + reply
    else:
        raise ValueError("The cards failed the checks twice, so nothing was saved.")
    return cards

def main():
    vid, section, start, end, skill = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
    try:
        video, _ = load(vid)
        cards = make_cards(video, section, start, end, [skill], sys.argv[6] if len(sys.argv) > 6 else video["title"])
    except (ValueError, ModelError) as e:
        sys.exit(str(e))
    out = ROOT.parent / "visuals" / f"generated-{section}.js"
    out.write_text(f"window.GENERATED=Object.assign(window.GENERATED||{{}},{{{section}:{json.dumps(cards)}}});\n", encoding="utf-8")
    for c in cards: print(f'- {c["h"]} | {c["anim"]} | {c["t"]}')

if __name__ == "__main__":
    main()
