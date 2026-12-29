"""한 대만 로컬 게이트웨이. 게임 기록만 전용 Supabase에 전송한다."""
import argparse
import json
import re
import secrets
import threading
import time
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import HTTPRedirectHandler, Request, build_opener

import build_preview

ROOT = Path(__file__).resolve().parent
CONFIG = ROOT / ".local" / "hit-connection.json"
PORT = 8795


class Failure(Exception):
    def __init__(self, code, status=400):
        self.code, self.status = code, status


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Scores:
    def __init__(self, config):
        host = config["host"]
        if not re.fullmatch(r"[a-z0-9]{20}\.supabase\.co", host):
            raise ValueError("우삐뽀 게임 프로젝트의 주소가 올바르지 않아요.")
        self.endpoint = "https://" + host + "/rest/v1/rpc/uppibbo_hit"
        self.headers = {"Content-Type":"application/json", "apikey":config["publishable"],
                        "x-hit-gate":config["gate"]}

    def call(self, op, **params):
        body = json.dumps({"op":op, "payload":params}, ensure_ascii=False).encode()
        req = Request(self.endpoint, data=body, headers=self.headers, method="POST")
        try:
            with build_opener(NoRedirect()).open(req, timeout=7) as response:
                data = json.load(response)
        except (OSError, ValueError):
            raise Failure("unavailable", 503) from None
        if not isinstance(data, dict):
            raise Failure("unavailable", 503)
        if "error" in data:
            raise Failure(data["error"], 403)
        return data


def distance(goal, ms):
    gap = abs(goal-ms)
    prev, base = 0, 10000
    for cut, end in [(10,8500),(30,6500),(50,5000),(100,3000),(300,800),(500,200),(8000,5)]:
        if gap <= cut:
            return round(base+(end-base)*(gap-prev)/(cut-prev), 2)
        prev, base = cut, end
    raise Failure("elapsed")


class Game:
    def __init__(self, scores, members):
        self.db = scores
        self.roster = {m["n"]:m["g"] for m in members}
        self.lock = threading.Lock()
        self.runs = {}

    def player(self, data):
        name = data.get("n")
        if not isinstance(name, str) or name not in self.roster:
            raise Failure("roster")
        return name, self.roster[name]

    def dispatch(self, op, data):
        now = time.monotonic()
        if op == "ranking":
            nickname = self.player(data)[0] if data.get("n") else None
            return self.db.call("ranking", n=nickname)
        name, guild = self.player(data)
        browser = data.get("browser")
        if not isinstance(browser,str) or not re.fullmatch(r"[0-9a-f]{32}",browser):
            raise Failure("browser")
        if op == "register":
            monday = data.get("monday")
            if type(monday) is not int:
                raise Failure("week")
            return self.db.call("register", n=name, browser=browser, monday=monday)
        if op == "start":
            goal = data.get("goal")
            if type(goal) is not int or not (3000 <= goal <= 5990 and goal % 10 == 0):
                raise Failure("goal")
            self.db.call("check", n=name, browser=browser)
            run = secrets.token_hex(16)
            with self.lock:
                self.runs = {k:v for k,v in self.runs.items() if now-v[0] < 30}
                if len(self.runs) >= 256:
                    raise Failure("busy",429)
                self.runs[run] = (now, name, goal, browser)
            return {"run":run}
        if op == "finish":
            run = data.get("run")
            if not isinstance(run,str):
                raise Failure("round",409)
            with self.lock:
                current = self.runs.get(run)
                if not current or current[1] != name or current[3] != browser:
                    raise Failure("round",409)
                began, _, goal, _ = self.runs.pop(run)
            if now-began >= 30:
                raise Failure("round",409)
            ms = data.get("ms")
            if type(ms) is not int or not 0 <= ms <= 10000:
                raise Failure("elapsed")
            # 두 요청의 도착 시간과 실제 누른 시각 사이의 짧은 차이만 허용한다.
            if abs(ms-min(10000,(now-began)*1000)) > 180:
                raise Failure("elapsed")
            return self.db.call("finish", n=name, g=guild, run=run, goal=goal, ms=ms, browser=browser,
                                meters=distance(goal,ms))
        raise Failure("operation",404)


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_json(self, status, result):
        data = json.dumps(result,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Content-Length",str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def valid_host(self):
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def send_head(self):
        if not self.valid_host():
            self.send_error(403)
            return None
        return super().send_head()

    def do_POST(self):
        try:
            if (not self.valid_host() or self.headers.get("Origin") != "http://"+self.headers["Host"]
                    or self.headers.get_content_type() != "application/json"):
                raise Failure("origin",403)
            if not re.fullmatch(r"/hit-rank/[a-z]+",self.path):
                raise Failure("operation",404)
            size = int(self.headers.get("Content-Length","0"))
            if not 1 <= size <= 1024:
                raise Failure("size",413)
            body = json.loads(self.rfile.read(size))
            if not isinstance(body,dict):
                raise Failure("format")
            result = self.server.game.dispatch(self.path.split("/")[-1],body)
            self.send_json(200,result)
        except Failure as e:
            self.send_json(e.status,{"error":e.code})
        except (TypeError,ValueError,RecursionError):
            self.send_json(400,{"error":"format"})


def make_server(site, port, scores):
    build_preview.build(site)
    roster = json.loads((site/"data.json").read_text(encoding="utf-8"))["mem"]
    # 로컬 실행기는 운영용 함수 대신 같은 컴퓨터의 중계 서버를 사용한다.
    path = site/"index.html"
    script = '<script src="hit.js?v=local"></script>'
    html = path.read_text(encoding="utf-8")
    if html.count(script) != 1:
        raise RuntimeError("게임 파일 경로를 확인해 주세요.")
    html = html.replace(script,'<script src="hit-rank.js"></script>\n'+script)
    html = html.replace("</head>",'<link rel="stylesheet" href="hit-rank.css">\n</head>')
    path.write_text(html, encoding="utf-8")
    server = ThreadingHTTPServer(("127.0.0.1",port),partial(Handler,directory=str(site)))
    server.game = Game(scores,roster)
    return server


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--open",action="store_true")
    args=parser.parse_args()
    url=f"http://127.0.0.1:{PORT}/#hit"
    if not CONFIG.is_file():
        raise SystemExit("우삐뽀 게임 전용 연결 설정이 없어요.")
    db=Scores(json.loads(CONFIG.read_text(encoding="utf-8")))
    with TemporaryDirectory(prefix="uppibbo-ranking-") as tmp:
        try:
            server=make_server(Path(tmp)/"site",PORT,db)
        except OSError as e:
            import errno
            if e.errno != errno.EADDRINUSE:
                raise
            from http.client import HTTPConnection
            conn=HTTPConnection("127.0.0.1",PORT,timeout=2)
            try:
                conn.request("GET","/")
                if b'hit-rank.js' not in conn.getresponse().read(100000):
                    raise SystemExit("8795번 포트를 다른 프로그램에서 사용 중이에요.")
            finally:
                conn.close()
            print("이미 열려 있는 게임을 사용하세요.",url)
            if args.open:
                webbrowser.open(url)
            return
        with server:
            print("우삐뽀 한 대만! 길드 랭킹",url,flush=True)
            if args.open:
                webbrowser.open(url)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    main()
