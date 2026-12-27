# YouGist

Grab a YouTube video link. YouGist helps you connect to the nexus of the topics discussed in the video.
Pick your sections, study from the visuals, test your understanding.

Built by [Ankesh Singh](https://github.com/ankeshsinghproducts). It runs on your own computer.

## What you need

- [Python](https://www.python.org/downloads/) (tested with 3.14). On Windows, tick **Add python.exe to PATH** while installing.
- [Git](https://git-scm.com/downloads)
- [Claude Code](https://code.claude.com/docs/en/setup), signed in with your own account. YouGist uses it to write the lessons, so this counts against your own usage limits.
- A video with English or Hindi captions.

## Run it

```
git clone https://github.com/ankeshsinghproducts/YouGist.git
cd YouGist
python -m pip install -r requirements.txt
claude auth login
python agent/server.py
```

Then open http://127.0.0.1:8765 in your browser. Press `Ctrl+C` in the terminal to stop.

On macOS or Linux, type `python3` instead of `python`. (Only Windows has been tested.)

Next time on Windows, double-click `start.bat` in the YouGist folder. It starts the app and opens your browser; close its window to stop.
On macOS or Linux, run `cd YouGist` and `python3 agent/server.py`.

## How it works

1. Reads the video's captions and saves them on your computer.
2. Chooses a teaching style and splits the video into sections.
3. Writes cards for the section you pick. Code checks them and asks for one retry if they fail.
4. A second AI pass compares the cards with the transcript. Problems get one rewrite; anything left is shown on the card.
5. Asks practical questions and re-teaches what you miss.

The instructions given to Claude are plain text files in [`agent/context/`](agent/context/). Edit them to change how lessons are written.

## If something goes wrong

| What you see | What to do |
|---|---|
| Claude Code is not installed or not on your PATH | Install Claude Code, then open a new terminal |
| Claude call failed | Run `claude auth login`, or wait if you reached your usage limit |
| No module named `youtube_transcript_api` | Run the `pip install` line again |
| Port 8765 is already in use | YouGist is already running; open the address above |
| The transcript cannot be read | Try a video that has captions. YouTube sometimes blocks repeated requests |

## Good to know

- Lessons are written by AI. A second AI pass checks the cards, not the quiz questions, and it can miss things. Use the clip links for anything important.
- To check cards saved earlier: `python agent/check_faithful.py <video_id> <section number>`
- Saved lessons stay in `data/`, which is never uploaded to git.
- Videos belong to their creators.
- Anthropic's [terms](https://code.claude.com/docs/en/legal-and-compliance) say developers building products should use API keys, and do not clearly cover an app that runs your own signed-in Claude Code. If `ANTHROPIC_API_KEY` is set, Claude Code uses that key.
