"""Which skills handle this video?  usage: python agent/router.py <link>"""
import datetime, json, sys
from generate import ROOT, ModelError, ask, clean
from transcript import DATA, load

SKILLS = ("psychology", "ai-tutorial", "general")  # each has a file in context/

def sample(lines, windows=6, seconds=90):
    """Short stretches spread over the whole video, so an intro cannot decide alone."""
    end = lines[-1]["start"]
    parts = []
    for n in range(windows):
        start = max(0, end - seconds) * n / (windows - 1)
        text = " ".join(x["text"] for x in lines if start <= x["start"] < start + seconds)
        parts.append(f"[from minute {int(start // 60)}] {text}")
    return "\n".join(dict.fromkeys(parts))

def settle(reply):
    """The model proposes; this code decides what is allowed."""
    r = clean(json.loads(reply[reply.index("{"):reply.rindex("}") + 1]))
    lead, sure = r["lead"], r["sure"] is True
    if lead not in SKILLS: raise ValueError(f"unknown lead skill {lead}")
    extra = r["supporting"]
    if not isinstance(extra, list) or any(s not in SKILLS for s in extra): raise ValueError("unknown supporting skill")
    supporting = [s for s in dict.fromkeys(extra) if s not in (lead, "general")][:2]
    if not sure: lead, supporting = "general", []
    return {"topic": str(r.get("topic", "")), "lead": lead, "supporting": supporting, "sure": sure,
            "missing_skill": r.get("missing_skill"), "reason": str(r.get("reason", ""))}

def route(link):
    """Return the saved decision, or make one, save it and log it."""
    video, _ = load(link)
    saved = DATA / video["id"] / "route.json"
    if saved.exists():
        return video, json.loads(saved.read_text(encoding="utf-8"))
    if not video["lines"]: raise ValueError("The transcript is empty.")
    system = (ROOT / "context" / "router.md").read_text(encoding="utf-8")
    user = f'Title: {video["title"]}\nChannel: {video["channel"]}\n<samples>\n{sample(video["lines"])}\n</samples>'
    feedback = ""
    for attempt in (1, 2):
        try:
            choice = settle(ask(system, user + feedback))
            break
        except (ValueError, KeyError, TypeError) as e:
            feedback = f"\n\nYour last reply was rejected ({e}). Reply again in the format."
    else:  # never block the user on the router: fall back, and record why
        choice = {"topic": "", "lead": "general", "supporting": [], "sure": False,
                  "missing_skill": None, "reason": "router reply could not be read"}
    saved.write_text(json.dumps(choice, ensure_ascii=False), encoding="utf-8")
    log = ROOT / "logs" / "routes.jsonl"
    log.parent.mkdir(exist_ok=True)
    with open(log, "a", encoding="utf-8") as f:
        f.write(json.dumps({"date": datetime.date.today().isoformat(), "video": video["id"], **choice}) + "\n")
    return video, choice

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) != 2: sys.exit("usage: python agent/router.py <link>")
    try:
        video, choice = route(sys.argv[1])
    except (ValueError, ModelError) as e:
        sys.exit(str(e))
    print(video["title"])
    print(f'lead: {choice["lead"]} | supporting: {", ".join(choice["supporting"]) or "none"} | sure: {choice["sure"]}')
    if choice["missing_skill"]: print("missing skill:", choice["missing_skill"])
    print(choice["reason"])
