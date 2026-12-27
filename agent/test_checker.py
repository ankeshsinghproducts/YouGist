"""Does the checker catch known faults and leave good cards alone?  usage: python agent/test_checker.py
Uses section 3 of video 4d8dtl9FwMA (open it in the app first). Makes one model call."""
import sys
from check_faithful import review, section_lines
from transcript import load

GOOD = {"h": "Loving the dull part", "said": "Beginners go for the fun parts. The speaker says that as people get "
        "better this flips, and the best practise what nobody else wants to, like flip turns.",
        "anim": "contrast", "slots": ["Beginners", "Fun parts", "The best", "Dull parts"],
        "t": "text", "body": "Which dull part of your own skill do you tend to skip?"}
CASES = [  # (what is wrong, card)
    (None, GOOD),
    ("two points, one given", {"h": "The two points on the path to greatness", "said": "The speaker says there is a "
        "process to becoming great. He names two important points that move someone from the middle of the pack to "
        "the tail end of the curve. The first is to fall in love with doing hard things.", "anim": None, "slots": None,
        "t": "text", "body": "What hard thing could you learn to enjoy?"}),
    ("added theme line", {**GOOD, "said": GOOD["said"] + " This is how you train your brain to win."}),
    ("label invents a stage", {**GOOD, "anim": "chain", "slots": ["Practise dull parts", "Sleep longer", "Win titles"]}),
    ("wrong answer marked right", {**GOOD, "t": "quiz", "body": "What do the best practise most?",
        "options": ["The fun parts", "What nobody else wants to"], "right": 0, "why": "The fun parts matter most."}),
]

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    video, _ = load("4d8dtl9FwMA")
    found = review(section_lines(video, 765, 1172), [c for _, c in CASES])
    failed = 0
    for n, (fault, _) in enumerate(CASES, 1):
        problems = [f["problem"] for f in found if f["card"] == n]
        ok = bool(problems) == bool(fault)
        failed += not ok
        print(f'{"PASS" if ok else "FAIL"}  card {n}: {fault or "good card"}', *problems, sep="\n        ")
    sys.exit(1 if failed else 0)
