# YouGist: plan to version 1

YouGist turns a video link into visual learning cards. It is also a way to learn workflow and agent harness design.

**Done means:** a local browser app plus a git repo others run with their own Claude Code.
**Video types:** Psychology, AI tutorial, General.
**Must-haves:** faithfulness checker, animation on most cards, brief and recap screens, saved progress, a learning check that re-teaches what was missed.
**How we work:** Claude writes the code; you decide, try each result and ask how it works. A bit most days.

```
link → transcript (saved) → router → brief + sections → you pick
     → generate cards → code checks → faithfulness check → save → show → recap
```

Each step: what and why in plain language → Claude builds and checks it → you try it → commit.

## Already done
- [x] Lessons: workflows, learning design, interactive visuals, router
- [x] Card design: section picker, text left, animation and activity right, clip player
- [x] 10 animations, 5 activities
- [x] Context files: base, psychology, ai-tutorial
- [x] generate.py: transcript → Claude → code checks → one retry → log

## A. Safety net
- [x] 1. git repo and .gitignore. *Done when:* first commit exists
- [ ] 2. Plain-language tour of generate.py. *Done when:* you know what each part does

## B. Any video
- [x] 3. agent/transcript.py: link → id, title, saved transcript. *Done when:* second run reads from disk
- [x] 4. agent/context/general.md. *Done when:* cards from a non-psychology video read well (tried on an AI video; not yet on a truly general one)
- [x] 5. router.md + router.py: 1 lead, up to 2 supporting. *Done when:* 3 videos route as expected, unsure ones logged (4 videos routed correctly; watch for the first real General case)
- [x] 6. map.py: brief and section list. *Done when:* sections are sensible next to creator chapters
- [ ] 7. generate.py takes theme and skills from 5 and 6. *Done when:* any section of any test video generates

- [ ] 7a. Learning check and re-teach: practical questions per section; a wrong answer gets a new explanation and visual aimed at that mistake, then a fresh question. *Done when:* on one section, each wrong answer re-teaches that mistake and a second miss marks it to revisit

## C. The app
- [ ] 8. server.py on 127.0.0.1, with input checks. *Done when:* browser gets saved JSON
- [ ] 9. app/ page: link box and brief. *Done when:* pasting a link shows the brief
- [ ] 10. Section picker and cards from JSON. *Done when:* picking a section generates and shows it
- [ ] 11. Saved sections, progress, recap. *Done when:* reopening is instant, no model call

## D. Quality
- [ ] 12. Faithfulness checker (text, labels, activities). *Done when:* it flags the added theme line and the "two points, one given" card
- [ ] 13. Small test set and animation score. *Done when:* 3 videos, 2 runs each, most cards animated with shapes you accept

## E. Share
- [ ] 14. README, requirements.txt, clear errors, generate.py creates agent/logs/ itself (git ignores it). *Done when:* a fresh clone runs from the README
- [ ] 15. Check Anthropic's current terms for apps using a person's Claude login, then decide whether to publish

## Rules
- One step at a time, committed before the next.
- Videos without captions are out of scope for version 1.

## Later
- Politics skill, hosted website, podcasts outside YouTube

## Final check
Fresh clone → README → a link of each video type → brief and sections → pick → cards pass both checks → reopen with no new call → recap.
