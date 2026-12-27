"""A learning check for one section.  usage: python agent/quiz.py <link> <section number from map.py>"""
import datetime, json, sys
from generate import ROOT, ModelError, anim_errors, ask, cite_errors, clean, drop_long
from map import build
from router import route

def text_of(v):
    return isinstance(v, str) and v.strip() != ""

def check(questions, lines, start, end):
    errors = []
    if not 2 <= len(questions) <= 5: errors.append("expected 3 or 4 questions")
    for n, x in enumerate(questions, 1):
        bad = lambda msg: errors.append(f"question {n}: {msg}")
        again = x["again"]
        for where, item, keys in (("", x, ("idea", "q", "right", "why")), ("again ", again, ("q", "right"))):
            for k in keys:
                if not text_of(item.get(k)): bad(f"missing {where}{k}")
        for q in (x.get("q"), again.get("q")):
            if not str(q).startswith("Imagine"): bad('each situation must start with "Imagine"')
        if len(x["wrong"]) != 2 or len(again["others"]) != 2: bad("needs exactly 2 wrong options each time")
        for options in ([x.get("right")] + [w["a"] for w in x["wrong"]], [again.get("right")] + again["others"]):
            if not all(map(text_of, options)) or len(set(options)) != len(options): bad("options must be filled and different")
        for w in x["wrong"]:
            if not text_of(w.get("gap")): bad("missing gap")
            errors.extend(f"question {n}: {m}" for m in anim_errors(w.get("anim"), w.get("slots")))
        clip = x["clip"]
        if not (len(clip) == 2 and start <= clip[0] < clip[1] <= end): bad("clip outside the section")
        errors.extend(f"question {n}: {m}" for m in cite_errors(x.get("cite"), lines))
    return errors

def make(link, number):
    video, m = build(link)
    if not 1 <= number <= len(m["sections"]): raise ValueError(f'Pick a section from 1 to {len(m["sections"])}.')
    section = m["sections"][number - 1]
    if section["skip"]: raise ValueError("That section is marked skip; there is nothing to check.")
    _, choice = route(link)
    start, end = section["start"], section["end"]
    lines = [x for x in video["lines"] if start <= x["start"] < end]
    system = "\n\n".join((ROOT / "context" / f).read_text(encoding="utf-8")
                         for f in ["quiz.md"] + [f"{s}.md" for s in [choice["lead"], *choice["supporting"]]])
    system += "\n\nThe skill notes above guide tone and emphasis. Reply only in the learning-check format."
    user = (f'Main theme of the video: {m["theme"]}.\nSection: {section["title"]}, from {start}s to {end}s.\n<transcript>\n'
            + "\n".join(f'{int(x["start"])} {x["text"]}' for x in lines) + "\n</transcript>")
    feedback = ""
    for attempt in (1, 2):
        reply = ask(system, user + feedback)
        try:
            questions = clean(json.loads(reply[reply.index("{"):reply.rindex("}") + 1])["questions"])
            for x in questions:
                for w in x["wrong"]: drop_long(w)
            errors = check(questions, lines, start, end)
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            questions, errors = [], [f"reply was not in the format: {e}"]
        (ROOT / "logs").mkdir(exist_ok=True)
        with open(ROOT / "logs" / "audit.jsonl", "a", encoding="utf-8") as log:
            log.write(json.dumps({"date": datetime.date.today().isoformat(), "step": "quiz", "video": video["id"],
                                  "section": number, "attempt": attempt, "errors": errors}) + "\n")
        print(f"attempt {attempt}: {len(questions)} questions, {len(errors)} problems", *errors, sep="\n  ")
        if not errors: break
        feedback = "\n\nYour last reply failed these checks, so fix them and reply again:\n" + "\n".join(errors) + "\nLast reply:\n" + reply
    else:
        raise ValueError("Still failing; nothing written.")
    return {"video": video["id"], "title": section["title"], "questions": questions}

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) != 3 or not sys.argv[2].isdigit(): sys.exit("usage: python agent/quiz.py <link> <section number>")
    try:
        data = make(sys.argv[1], int(sys.argv[2]))
    except (ValueError, ModelError) as e:
        sys.exit(str(e))
    vid, questions = data["video"], data["questions"]
    name = f"generated-check-{vid}-{int(sys.argv[2])}.js"
    (ROOT.parent / "visuals" / name).write_text(f"window.CHECK={json.dumps(data)};\n", encoding="utf-8")
    for x in questions: print("-", x["idea"], "|", ", ".join(str(w["anim"]) for w in x["wrong"]))
    print(f"open: http://localhost:8765/08-learning-check.html?v={vid}&s={sys.argv[2]}")
