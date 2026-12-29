"""우삐뽀 로컬 전용 서버. 기존 공개 파일을 직접 서비스하지 않는다."""
import argparse
import csv
import hashlib
import hmac
import json
import mimetypes
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time
from contextlib import closing
from http.cookies import SimpleCookie, CookieError
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

import board_store as store
from score_sync import load as load_scores
from board_store import Problem, dump, now

ROOT = Path(__file__).resolve().parent
DB = ROOT / ".local" / "uppibbo.sqlite3"
ROLES = {"admin":"관리자", "officer":"운영진", "member":"길드원"}
STATIC = {
    "/":"index.html", "/index.html":"index.html", "/login":"login.html",
    "/admin/login":"login.html", "/admin":"admin.html",
    **{"/"+f:f for f in ("themes.css","dashboard.css","growth.js","stats.js","board.js","account.css","account.js","login.js",
       "admin.css","admin.js","bg.jpg","bg2.jpg","bg4.jpg","assets/menu.svg",
       "assets/uppibbo.svg","assets/meadow.webp","assets/starlight.webp","assets/hit-title.svg",
       "hit.js","hit-art.js","hit-rules.js","hit-garden.js","hit.css")}
}


def initialize(path):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS board(id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS accounts(role TEXT PRIMARY KEY, name TEXT NOT NULL, salt BLOB, digest BLOB);
        CREATE TABLE IF NOT EXISTS sessions(sid BLOB PRIMARY KEY, role TEXT NOT NULL, expires INTEGER);
        CREATE TABLE IF NOT EXISTS attempts(at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, at TEXT, actor TEXT, action TEXT,
            before_data TEXT, after_data TEXT, reason TEXT);
        CREATE TABLE IF NOT EXISTS score_history(revision INTEGER PRIMARY KEY, at TEXT, payload TEXT NOT NULL);
        """)
        if not db.execute("select 1 from board").fetchone():
            board = load_scores(ROOT/"data.json", initial=True)
            board["retired"] = []
            db.execute("insert into board values(1,1,?)",(dump(board),))
    path.chmod(0o600)


def digest(password,salt):
    return hashlib.scrypt(password.encode(),salt=salt,n=2**15,r=8,p=3,maxmem=64*1024*1024)


def valid(password, account):
    return bool(account and isinstance(password,str) and 1<=len(password)<=128
                and hmac.compare_digest(account["digest"],digest(password,account["salt"])))


def save_access(db,role,name,password):
    minimum = 10 if role=="admin" else 6
    if not isinstance(password,str) or len(password.strip())<minimum or len(password)>128:
        raise Problem(f"비밀번호는 {minimum}~128자로 설정해 주세요.")
    for account in db.execute("select * from accounts"):
        if valid(password,account):
            raise Problem("기존 비밀번호와 다른 새 비밀번호를 사용해 주세요.")
    salt = secrets.token_bytes(16)
    db.execute("insert or replace into accounts values(?,?,?,?)",
               (role,name,salt,digest(password,salt)))
    db.execute("delete from sessions where role=?",(role,))


def audit(db, actor, action, before, after, reason=""):
    db.execute("insert into audit(at,actor,action,before_data,after_data,reason) values(?,?,?,?,?,?)",
               (now(),actor,action,dump(before),dump(after),reason))


def readboard(db):
    row = db.execute("select revision,payload from board where id=1").fetchone()
    return row["revision"],json.loads(row["payload"])


def public_board(db,role):
    rev,data = readboard(db)
    data.pop("retired",None)
    data.pop("synced",None)
    if role == "member":
        for row in data["rows"]:
            row.pop("h",None)
        data.pop("hw",None)
    return {"revision":rev,"data":data}


def admin_board(db):
    rev,data = readboard(db)
    # 자바스크립트 정수 정밀도에 영향을 받지 않게 원본 값은 문자열로 전달한다.
    roster = []
    for active,source in ((True,"mem"),(False,"retired")):
        for m in data[source]:
            roster.append({**m,"p":str(m["p"]),"active":active})
    scores = [{k:str(r[k]) if k in ("r","w") and r[k] is not None else r[k]
               for k in ("n","g","j","r","w","rS","wS")} for r in data["rows"]]
    accounts = {r["role"]:r["name"] for r in db.execute("select role,name from accounts")}
    def precise(v):
        return json.loads(v,parse_int=str)
    history = [dict(at=row["at"],actor=row["actor"],action=row["action"],reason=row["reason"],
                    before=precise(row["before_data"]),after=precise(row["after_data"]))
               for row in db.execute("select * from audit order by id desc limit 120")]
    return dict(revision=rev,guilds=data["guilds"],roster=roster,scores=scores,summary=data["gsum"],
                when=data["when"],week=data["week"],updated=data["updated"],history=history,
                accounts=accounts,groups=store.GROUPS,header=store.CSV_HEADER,
                synced=data.get("synced"))


def apply(db, payload):
    rev,data = readboard(db)
    if rev != payload.get("revision"):
        raise Problem("다른 창에서 먼저 변경했어요. 새로고침 후 다시 확인해 주세요.",409)
    kind = payload.get("kind")
    values = payload.get("fields")
    if not isinstance(values,dict) or not isinstance(kind,str):
        raise Problem("입력값을 확인해 주세요.")
    actor = db.execute("select name from accounts where role='admin'").fetchone()[0]
    if kind == "password":
        role = values.get("role")
        if role not in list(ROLES):
            raise Problem("권한을 확인해 주세요.")
        if not valid(values.get("current"),db.execute("select * from accounts where role='admin'").fetchone()):
            raise Problem("현재 관리자 비밀번호를 확인해 주세요.")
        save_access(db,role,actor if role=="admin" else ROLES[role],values.get("password"))
        audit(db,actor,ROLES[role]+" 비밀번호 설정",{}, {})
        db.execute("update board set revision=revision+1 where id=1")
        return {"relogin":role=="admin"}
    if kind in ("csv-preview","csv-save"):
        changes=store.import_csv(data,values.get("csv"))
        if kind == "csv-preview":
            return {"changes":json.loads(dump(changes),parse_int=str)}
        updates = [x for x in changes if x["action"]!="동일"]
        if not updates:
            raise Problem("변경할 내용이 없어요.")
        for x in updates:
            audit(db,actor,"CSV · "+x["action"],x["before"],x["after"])
    else:
        reason = store.text(values.get("reason",""),"변경 사유",120) if kind=="leave" or values.get("reason") else ""
        if kind in ("leave","restore"):
            change = store.availability(data,values,kind=="restore")
        elif kind == "member":
            change = store.edit_member(data,values)
        else:
            raise Problem("지원하지 않는 작업이에요.")
        action,before,after = change
        if before == after:
            raise Problem("변경한 내용이 없어요.")
        audit(db,actor,action,before,after,reason)
    db.execute("update board set payload=?,revision=revision+1 where id=1",(dump(data),))
    return {"ok":True}


def session_key(value):
    return hashlib.sha256(value.encode()).digest()


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def reply(self,status,result=None,content_type="application/json; charset=utf-8",location=None):
        body = result if isinstance(result,bytes) else dump(result or {}).encode()
        self.send_response(status)
        self.send_header("Content-Type",content_type)
        self.send_header("Content-Length",str(len(body)))
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("X-Frame-Options","DENY")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Content-Security-Policy","default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
        if self.cookie is not None:
            self.send_header("Set-Cookie",self.cookie)
        if location:
            self.send_header("Location",location)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.dispatch(False)

    def do_POST(self):
        self.dispatch(True)

    def dispatch(self, write):
        self.cookie = None
        try:
            host = self.headers.get("Host","")
            port = self.server.server_port
            if host not in (f"127.0.0.1:{port}",f"localhost:{port}"):
                raise Problem("로컬 주소로 접속해 주세요.",403)
            if write and (self.headers.get("Origin")!="http://"+host
                          or self.headers.get_content_type()!="application/json"):
                raise Problem("현재 페이지에서 다시 시도해 주세요.",403)
            self.route(write)
        except Problem as exc:
            self.cookie = None
            self.reply(exc.status,{"error":str(exc)})
        except (csv.Error,UnicodeError,ValueError,RecursionError,CookieError):
            self.cookie = None
            self.reply(400,{"error":"입력 형식을 확인해 주세요."})
        except (BrokenPipeError,ConnectionResetError):
            pass
        except Exception:
            self.cookie = None
            self.reply(500,{"error":"요청을 처리하지 못했어요. 다시 불러와 저장 상태를 확인해 주세요."})

    def route(self,write):
        path=urlsplit(self.path).path
        jar=SimpleCookie(self.headers.get("Cookie",""))
        cookie_name=f"uppibbo_{self.server.server_port}"
        self.sid = session_key(jar[cookie_name].value if cookie_name in jar else "")
        params = {}
        if write:
            length = int(self.headers.get("Content-Length","0"))
            if not 1<=length<=850000:
                raise Problem("입력 크기를 확인해 주세요.",413)
            params=json.loads(self.rfile.read(length))
            if not isinstance(params,dict):
                raise Problem("입력 형식을 확인해 주세요.")
        with closing(sqlite3.connect(self.server.path,timeout=8)) as db, db:
            db.row_factory=sqlite3.Row
            db.execute("begin immediate" if write else "begin")
            current=db.execute("select role from sessions where sid=? and expires>?",(self.sid,time.time())).fetchone()
            role = current["role"] if current else None
            ready = bool(db.execute("select 1 from accounts where role='admin'").fetchone())
            if not write:
                if path in STATIC:
                    if path=="/admin" and role!="admin":
                        return self.reply(303,location="/admin/login")
                    filename=STATIC[path]
                    return self.reply(200,(ROOT/filename).read_bytes(),mimetypes.guess_type(filename)[0] or "text/plain")
                if path=="/api/session":
                    return self.reply(200,{"app":"uppibbo","role":role,"ready":ready,
                        "shared":bool(db.execute("select 1 from accounts where role!='admin'").fetchone()),
                        "revision":db.execute("select revision from board where id=1").fetchone()[0] if role else None})
                if path=="/api/board":
                    if not role:
                        raise Problem("길드 로그인이 필요해요.",401)
                    return self.reply(200,public_board(db,role))
                if path=="/api/admin":
                    if role!="admin":
                        raise Problem("관리자 로그인이 필요해요.",403)
                    return self.reply(200,admin_board(db))
                raise Problem("페이지가 없어요.",404)
            db.execute("delete from sessions where expires<=?",(time.time(),))
            if path=="/api/logout":
                db.execute("delete from sessions where sid=?",(self.sid,))
                self.cookie=f"{cookie_name}=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict"
                result = {"ok": True}
            elif path=="/api/admin":
                if role!="admin":
                    raise Problem("관리자만 저장할 수 있어요.",403)
                result=apply(db,params)
            elif path in ("/api/setup","/api/login"):
                if path=="/api/setup":
                    if ready:
                        raise Problem("초기 설정을 이미 마쳤어요.",409)
                    username=store.text(params.get("name"),"관리자 아이디",64)
                    if not re.fullmatch(r"[가-힣A-Za-z0-9@_.+-]{3,64}",username):
                        raise Problem("관리자 아이디는 한글, 영문, 숫자 등 3~64자로 입력해 주세요.")
                    save_access(db,"admin",username,params.get("password"))
                    audit(db,username,"관리자 등록",{}, {})
                    access="admin"
                else:
                    db.execute("delete from attempts where at<?",(time.time()-60,))
                    if db.execute("select count(*) from attempts").fetchone()[0]>=8:
                        raise Problem("입력 횟수가 많아요. 1분 후 다시 시도해 주세요.",429)
                    access = None
                    is_admin = params.get("mode")=="admin"
                    for account in db.execute("select * from accounts"):
                        if is_admin != (account["role"]=="admin"):
                            continue
                        if valid(params.get("password"),account) and (not is_admin or account["name"]==params.get("name")):
                            access=account["role"]
                    if not access:
                        db.execute("insert into attempts values(?)",(time.time(),))
                        db.commit()
                        raise Problem("로그인 정보를 다시 확인해 주세요.",401)
                if access=="member" and params.get("growth"):
                    raise Problem("길드원 비밀번호예요. 성장 분석은 운영진 비밀번호로 접속해 주세요.",403)
                ttl=8*3600 if access=="admin" else 7*86400
                value=secrets.token_urlsafe(32)
                db.execute("delete from sessions where sid=?",(self.sid,))
                db.execute("insert into sessions values(?,?,?)",(session_key(value),access,int(time.time())+ttl))
                self.cookie=f"{cookie_name}={value}; Max-Age={ttl}; Path=/; SameSite=Strict; HttpOnly"
                result={"role":access}
            else:
                raise Problem("페이지가 없어요.",404)
        self.reply(200,result)


def server(path=DB,port=8763):
    initialize(path)
    httpd=ThreadingHTTPServer(("127.0.0.1",port),Handler)
    httpd.path=path
    return httpd


if __name__=="__main__":
    os.umask(0o077)
    args=argparse.ArgumentParser(description="우삐뽀 로컬 관리 서버")
    args.add_argument("--port",type=int, default=8763)
    args.add_argument("--open",action="store_true")
    options=args.parse_args()
    address=f"http://127.0.0.1:{options.port}/"
    if options.open:
        import http.client
        import webbrowser
        probe = http.client.HTTPConnection("127.0.0.1", options.port, timeout=2)
        try:
            probe.request("GET","/api/session")
            if json.loads(probe.getresponse().read(2048)).get("app")=="uppibbo":
                webbrowser.open(address)
                raise SystemExit(0)
            raise SystemExit("다른 프로그램이 이 포트를 사용하고 있어요.")
        except ConnectionRefusedError:
            pass
        finally:
            probe.close()
    try:
        local_app=server(port=options.port)
    except Problem as error:
        raise SystemExit(str(error)) from None
    with local_app as app:
        if options.open:
            webbrowser.open(address)
        print("우삐뽀 로컬 서버 실행 중",address,flush=True)
        try:
            app.serve_forever()
        except KeyboardInterrupt:
            pass
