"""A YouTube link in, the saved transcript out.  usage: python agent/transcript.py <link>"""
import json, re, sys, urllib.request
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse
from requests import RequestException
from youtube_transcript_api import CouldNotRetrieveTranscript, YouTubeTranscriptApi

DATA = Path(__file__).resolve().parent.parent / "data"
HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
         "youtube-nocookie.com", "www.youtube-nocookie.com"}

def video_id(link):
    """Accept the usual link shapes, or a bare id. Anything else is refused."""
    link = link.strip()
    if re.fullmatch(r"[\w-]{11}", link, re.ASCII): return link
    url = urlparse(link if "://" in link else "https://" + link)
    parts = url.path.strip("/").split("/")
    found = ""
    if url.hostname == "youtu.be": found = parts[0]
    elif url.hostname in HOSTS:
        if parts[0] == "watch": found = parse_qs(url.query).get("v", [""])[0]
        elif parts[0] in ("shorts", "embed", "live") and len(parts) > 1: found = parts[1]
    if not re.fullmatch(r"[\w-]{11}", found, re.ASCII):
        raise ValueError("That is not a YouTube video link.")
    return found

def details(vid):
    """Title and channel from YouTube's public embed endpoint. Nice to have, so failure is allowed."""
    query = urlencode({"url": f"https://www.youtube.com/watch?v={vid}", "format": "json"})
    try:
        with urllib.request.urlopen(f"https://www.youtube.com/oembed?{query}", timeout=20) as r:
            info = json.load(r)
        return info.get("title", ""), info.get("author_name", "")
    except (OSError, ValueError):
        return "", ""

def load(link):
    """Return the video from disk if we have it; otherwise fetch once and save."""
    vid = video_id(link)
    saved = DATA / vid / "transcript.json"
    if saved.exists():
        return json.loads(saved.read_text(encoding="utf-8")), True
    try:
        lines = YouTubeTranscriptApi().fetch(vid, languages=["en", "hi"]).to_raw_data()
    except CouldNotRetrieveTranscript as e:
        raise ValueError(f"No transcript: the video needs English or Hindi captions ({type(e).__name__}).")
    except RequestException:
        raise ValueError("Could not reach YouTube. Check your connection and try again.")
    title, channel = details(vid)
    video = {"id": vid, "title": title, "channel": channel, "lines": lines}
    saved.parent.mkdir(parents=True, exist_ok=True)
    part = saved.with_suffix(".part")  # write aside, then rename, so a crash leaves no half file
    part.write_text(json.dumps(video, ensure_ascii=False), encoding="utf-8")
    part.replace(saved)
    return video, False

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) != 2: sys.exit("usage: python agent/transcript.py <link>")
    try:
        video, from_disk = load(sys.argv[1])
    except ValueError as e:
        sys.exit(str(e))
    end = video["lines"][-1] if video["lines"] else {"start": 0, "duration": 0}
    print(video["title"] or "(title unavailable)")
    print(f'{video["channel"]} | {int((end["start"] + end["duration"]) // 60)} min | {len(video["lines"])} lines')
    print("read from disk" if from_disk else "fetched and saved")
