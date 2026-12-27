"""A second model call checks cards against the transcript.
usage: python agent/check_faithful.py <video_id> <section number>   (checks cards already saved)"""
import datetime, json, sys
from generate import ROOT, ModelError, ask, clean, make_cards
from transcript import DATA, load

PARTS = ("heading", "text", "labels", "activity")
HIDDEN = ("clip", "cite", "review")  # the checker reads what the learner reads

def review(lines, cards):
    """Problems found, as [{card, part, problem}]. Code decides what counts as a valid reply."""
    system = (ROOT / "context" / "checker.md").read_text(encoding="utf-8")
    shown = [{"card": n, **{k: v for k, v in c.items() if k not in HIDDEN}} for n, c in enumerate(cards, 1)]
    user = ("<transcript>\n" + "\n".join(f'{int(x["start"])} {x["text"]}' for x in lines)
            + "\n</transcript>\n<cards>\n" + json.dumps(shown, ensure_ascii=False) + "\n</cards>")
    for attempt in (1, 2):
        reply = ask(system, user)
        try:
            found = clean(json.loads(reply[reply.index("{"):reply.rindex("}") + 1])["findings"])
            if all(f["card"] in range(1, len(cards) + 1) and f["part"] in PARTS and str(f["problem"]).strip()
                   for f in found):
                return found
        except (ValueError, KeyError, TypeError):
            pass
    raise ValueError("The checker did not reply in the format.")

def mark(cards, found):
    """Each card records its own result: [] means it passed."""
    for n, c in enumerate(cards, 1):
        c["review"] = [str(f["problem"]) for f in found if f["card"] == n]
    return cards

def log(video, section, stage, found):
    (ROOT / "logs").mkdir(exist_ok=True)
    with open(ROOT / "logs" / "audit.jsonl", "a", encoding="utf-8") as out:
        out.write(json.dumps({"date": datetime.date.today().isoformat(), "step": "faithful", "video": video,
                              "section": section, "stage": stage, "findings": found}) + "\n")

def section_lines(video, start, end):
    return [x for x in video["lines"] if start <= x["start"] < end]

def checked_cards(video, section, start, end, skills, theme, checking=lambda: None):
    """Write cards, check them, allow one rewrite. What is still wrong stays marked on the card."""
    cards = make_cards(video, section, start, end, skills, theme)
    lines = section_lines(video, start, end)
    checking()
    try:
        found = review(lines, cards)
    except (ValueError, ModelError) as e:  # cards without "review" show as not checked
        print(f"not checked: {e}", file=sys.stderr)
        return cards
    log(video["id"], section, "first", found)
    mark(cards, found)
    if not found: return cards
    extra = ("\n\nA reviewer compared your last cards with the transcript and found these problems. "
             "Fix them, keep the rest as it is, and reply in the same format.\n"
             + "\n".join(f'card {f["card"]} ({f["part"]}): {f["problem"]}' for f in found)
             + "\nYour last cards:\n" + json.dumps({"cards": [{k: v for k, v in c.items() if k != "review"} for c in cards]},
                                                 ensure_ascii=False))
    try:
        better = make_cards(video, section, start, end, skills, theme, extra)
        left = review(lines, better)
    except (ValueError, ModelError) as e:  # keep the first set, with its warnings
        print(f"rewrite not used: {e}", file=sys.stderr)
        return cards
    log(video["id"], section, "after rewrite", left)
    return mark(better, left) if len(left) < len(found) else cards

def main():
    if len(sys.argv) != 3 or not sys.argv[2].isdigit(): sys.exit(__doc__)
    sys.stdout.reconfigure(encoding="utf-8")
    vid, n = sys.argv[1], int(sys.argv[2])
    try:
        video, _ = load(vid)
        saved = DATA / video["id"] / f"cards-{n}.json"
        cards = json.loads(saved.read_text(encoding="utf-8"))
        s = json.loads((DATA / video["id"] / "map.json").read_text(encoding="utf-8"))["sections"][n - 1]
        found = review(section_lines(video, s["start"], s["end"]), cards)
    except (OSError, IndexError):
        sys.exit("No saved cards for that section. Open it in the app first.")
    except (ValueError, ModelError) as e:
        sys.exit(str(e))
    saved.write_text(json.dumps(mark(cards, found), ensure_ascii=False), encoding="utf-8")
    log(video["id"], n, "saved cards", found)
    print(f"{len(cards)} cards, {len(found)} problems")
    for f in found: print(f'- card {f["card"]} ({f["part"]}): {f["problem"]}')

if __name__ == "__main__":
    main()
