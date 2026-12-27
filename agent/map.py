"""A brief and the list of sections for a video.  usage: python agent/map.py <link>"""
import json, sys
from generate import ROOT, ModelError, ask, clean
from transcript import DATA, load

BRIEF = ("field", "industry", "one_line", "level", "theme")
SHORTEST, LONGEST = 120, 1200  # seconds; a little looser than the 5-15 minutes we ask for

def clock(s):
    return f"{s // 3600}:{s % 3600 // 60:02}:{s % 60:02}"

def timed(lines, block=20):
    """Join caption lines into ~20s blocks, so the model reads less and still knows the times."""
    blocks = []
    for x in lines:
        if not blocks or x["start"] - blocks[-1][0] >= block: blocks.append([x["start"], []])
        blocks[-1][1].append(x["text"])
    return "\n".join(f'{int(t)} {" ".join(words)}' for t, words in blocks)

def check(reply, duration):
    """Return (map, problems). Ends are worked out here, so sections cannot overlap or leave gaps."""
    m = clean(json.loads(reply[reply.index("{"):reply.rindex("}") + 1]))
    errors = [f"missing {k}" for k in BRIEF if not str(m.get(k, "")).strip()]
    if not isinstance(m.get("outcomes"), list) or not m["outcomes"]: errors.append("missing outcomes")
    sections = m["sections"]
    if not sections: return m, errors + ["no sections"]
    starts = [int(s["start"]) for s in sections]
    if starts[0] > 60: errors.append("the first section must start at 0")
    starts[0] = 0
    if any(b <= a for a, b in zip(starts, starts[1:])) or starts[-1] >= duration:
        errors.append("start times must increase and stay inside the video")
        return m, errors
    for s, start, end in zip(sections, starts, starts[1:] + [duration]):
        s["start"], s["end"], s["skip"] = start, end, s.get("skip") is True
        title = str(s.get("title", "")).strip()
        if not title or len(title) > 60: errors.append(f"section at {start}: title must be 1 to 60 characters")
        if s["skip"]: continue
        shortest = SHORTEST if duration >= 1200 else 60  # short videos have short topics
        if len(sections) > 1 and end - start < shortest: errors.append(f"section at {start} is too short; merge it with a neighbour")
        if end - start > LONGEST: errors.append(f"section at {start} is too long; split it where the topic changes")
    return m, errors

def build(link):
    """Return the saved map, or make one and save it."""
    video, _ = load(link)
    saved = DATA / video["id"] / "map.json"
    if saved.exists():
        return video, json.loads(saved.read_text(encoding="utf-8"))
    if not video["lines"]: raise ValueError("The transcript is empty.")
    duration = int(video["lines"][-1]["start"] + video["lines"][-1]["duration"])
    system = (ROOT / "context" / "map.md").read_text(encoding="utf-8")
    user = (f'Title: {video["title"]}\nThe video is {duration} seconds long.\n'
            f'<transcript>\n{timed(video["lines"])}\n</transcript>')
    feedback = ""
    for attempt in (1, 2):
        reply = ask(system, user + feedback)
        try:
            m, errors = check(reply, duration)
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            m, errors = None, [f"reply was not in the format: {e}"]
        if not errors: break
        print(f"attempt {attempt}:", *errors, sep="\n  ", file=sys.stderr)
        feedback = "\n\nYour last reply failed these checks, so fix them and reply again:\n" + "\n".join(errors) + "\nLast reply:\n" + reply
    else:
        raise ValueError("Could not make a section map for this video. Nothing was saved.")
    saved.write_text(json.dumps(m, ensure_ascii=False), encoding="utf-8")
    return video, m

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) != 2: sys.exit("usage: python agent/map.py <link>")
    try:
        video, m = build(sys.argv[1])
    except (ValueError, ModelError) as e:
        sys.exit(str(e))
    print(video["title"])
    print(f'{m["field"]} | {m["industry"]} | {m["level"]}\n{m["one_line"]}\nTheme: {m["theme"]}')
    print("You will be able to:", *m["outcomes"], sep="\n  - ")
    for n, s in enumerate(m["sections"], 1):
        note = "  [skip]" if s["skip"] else ""
        print(f'{n:2}. {clock(s["start"])}  {(s["end"] - s["start"]) // 60:2} min  {s["title"]}{note}')
