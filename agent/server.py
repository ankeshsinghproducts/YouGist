"""The YouGist app, on this computer only.  usage: python agent/server.py"""
import json, re, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

from check_faithful import checked_cards
from generate import ROOT, ModelError, clean
from map import build
from quiz import make as make_quiz
from router import route
from transcript import DATA, load, video_id

PORT = 8765
APP, OLD = ROOT.parent / "app", ROOT.parent / "visuals"
TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css"}
CSP = ("default-src 'self'; style-src 'self' 'unsafe-inline'; "
       "img-src https://i.ytimg.com; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'none'")

jobs, lock = {}, threading.Lock()
workers = ThreadPoolExecutor(max_workers=2)  # at most two model calls at once

def read(path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None

def overview(vid):
    """Everything saved about a video, or None until it has been mapped."""
    video, choice, m = (read(DATA / vid / f"{n}.json") for n in ("transcript", "route", "map"))
    if not (video and choice and m): return None
    for n, s in enumerate(m["sections"], 1):
        s["n"], s["ready"] = n, (DATA / vid / f"cards-{n}.json").exists()
    return {"id": vid, "title": clean(video["title"]), "channel": clean(video["channel"]),
            "skills": [choice["lead"], *choice["supporting"]], "map": m}

def open_video(step, vid):
    load(vid)
    step(1)  # the page shows these stages on its progress bar
    route(vid)
    step(2)
    build(vid)

def make_section(step, vid, n, kind):
    saved = DATA / vid / f"{kind}-{n}.json"
    if saved.exists(): return
    if kind == "cards":
        info = overview(vid)
        s = info["map"]["sections"][n - 1]
        video, _ = load(vid)
        result = checked_cards(video, n, s["start"], s["end"], info["skills"], info["map"]["theme"], lambda: step(1))
    else:
        result = make_quiz(vid, n)
    saved.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")

def start(key, work, *args):
    """Run slow work in the background. Asking twice for the same thing runs it once."""
    with lock:
        if jobs.get(key, {}).get("state") in ("waiting", "working"): return
        jobs[key] = {"state": "waiting", "stage": 0, "since": time.time()}
    def step(stage):
        jobs[key] = {"state": "working", "stage": stage, "since": time.time()}
    def run():
        try:
            step(0)
            work(step, *args)
            jobs[key] = {"state": "done"}
        except (ValueError, ModelError) as e:
            jobs[key] = {"state": "failed", "error": str(e)}
        except Exception as e:
            print(f"{key}: {e!r}", file=sys.stderr)
            jobs[key] = {"state": "failed", "error": "Something went wrong. See the terminal."}
    workers.submit(run)

def report(key):
    job = dict(jobs.get(key, {"state": "none"}))
    if "since" in job: job["seconds"] = int(time.time() - job.pop("since"))
    return job

class Handler(BaseHTTPRequestHandler):
    def send(self, status, body, kind="application/json", csp=True):
        if not isinstance(body, bytes): body = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", f"{kind}; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        if csp: self.send_header("Content-Security-Policy", CSP)
        self.end_headers()
        self.wfile.write(body)

    def local(self):
        """Refuse requests that reached us under any other name (a website pointing at this computer)."""
        return self.headers.get("Host") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}")

    def do_GET(self):
        if not self.local(): return self.send(403, {"error": "forbidden"})
        path = urlparse(self.path).path
        if path == "/api/videos":
            found = [overview(p.name) for p in DATA.glob("*") if p.is_dir()]
            return self.send(200, [{"id": v["id"], "title": v["title"], "channel": v["channel"]} for v in found if v])
        if m := re.fullmatch(r"/api/job/([\w-]{11}(?:/(?:cards|quiz)/\d{1,3})?)", path, re.ASCII):
            return self.send(200, report(m[1]))
        if m := re.fullmatch(r"/api/video/([\w-]{11})", path, re.ASCII):
            info = overview(m[1])
            return self.send(200 if info else 404, info or {"error": "not opened yet"})
        if m := re.fullmatch(r"/api/video/([\w-]{11})/(cards|quiz)/(\d{1,3})", path, re.ASCII):
            result = read(DATA / m[1] / f"{m[2]}-{int(m[3])}.json")
            return self.send(200 if result is not None else 404, result if result is not None else {"error": "not made yet"})
        # files: only plain names, from the app folder first, then the lesson pages
        name = path.lstrip("/") or "index.html"
        if re.fullmatch(r"[\w-]+(\.[\w-]+)*\.(html|js|css)", name, re.ASCII):
            for folder, strict in ((APP, True), (OLD, False)):
                if (folder / name).is_file():
                    return self.send(200, (folder / name).read_bytes(), TYPES[(folder / name).suffix], strict)
        self.send(404, {"error": "not found"})

    def do_POST(self):
        origin = self.headers.get("Origin")
        if (not self.local() or origin not in (None, f"http://{self.headers.get('Host')}")
                or self.headers.get("Content-Type") != "application/json"):
            return self.send(403, {"error": "forbidden"})
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 2000: raise ValueError("Request too large or empty.")
            data = json.loads(self.rfile.read(length))
            if self.path == "/api/open":
                vid = video_id(str(data["link"]))
                if not overview(vid): start(vid, open_video, vid)
                return self.send(200, {"id": vid})
            if self.path == "/api/make":
                vid, n, kind = video_id(str(data["id"])), int(data["n"]), data["kind"]
                info = overview(vid)
                if not info or kind not in ("cards", "quiz"): raise ValueError("Open the video first.")
                sections = info["map"]["sections"]
                if not 1 <= n <= len(sections) or sections[n - 1]["skip"]: raise ValueError("No such section.")
                if not (DATA / vid / f"{kind}-{n}.json").exists(): start(f"{vid}/{kind}/{n}", make_section, vid, n, kind)
                return self.send(200, {"job": f"{vid}/{kind}/{n}"})
            self.send(404, {"error": "not found"})
        except (ValueError, KeyError, TypeError) as e:
            self.send(400, {"error": str(e)})

    def log_message(self, *args):  # keep the terminal quiet
        pass

class Server(ThreadingHTTPServer):
    allow_reuse_address = False  # on Windows, reuse would let two servers share the port

if __name__ == "__main__":
    DATA.mkdir(exist_ok=True)
    try:
        server = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        sys.exit(f"Port {PORT} is already in use. Is YouGist already running?")
    print(f"YouGist is running at http://127.0.0.1:{PORT}  (Ctrl+C to stop)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
