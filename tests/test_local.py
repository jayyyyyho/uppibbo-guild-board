"""실제 홈페이지와 분리된 임시 DB에서만 실행하는 기능 테스트."""
from contextlib import closing
from datetime import datetime, timedelta
from http.client import HTTPConnection
import json
from pathlib import Path
import secrets
import sqlite3
import tempfile
import threading
import unittest

import local_server as app
import score_sync
from board_store import Problem, dump


class LocalTest(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path=Path(folder.name)/"test.sqlite3"
        self.httpd=app.server(self.path,0)
        self.addCleanup(self.httpd.server_close)
        self.addCleanup(self.httpd.shutdown)
        self.port=self.httpd.server_port
        threading.Thread(target=self.httpd.serve_forever,kwargs={"poll_interval":0.03},daemon=True).start()
        self.sessions={}
        self.password=secrets.token_hex(15)
        self.creds={"name":"테스트관리","password":self.password,"mode":"admin"}

    def call(self, url, body=None, status=200, user="admin", origin=None):
        headers={"Content-Type":"application/json","Origin":origin or f"http://127.0.0.1:{self.port}"}
        if user in self.sessions:
            headers["Cookie"]=self.sessions[user]
        with closing(HTTPConnection("127.0.0.1",self.port,timeout=6)) as c:
            c.request("POST" if body is not None else "GET",url,dump(body).encode() if body is not None else None,headers)
            res=c.getresponse()
            self.assertEqual(res.status,status,url)
            cookie=res.getheader("Set-Cookie")
            if cookie:
                self.assertTrue("HttpOnly" in cookie and "SameSite=Strict" in cookie)
                self.sessions[user]=cookie.split(";")[0]
            raw=res.read()
            return json.loads(raw) if res.getheader("Content-Type").startswith("application/json") else raw

    def setup_admin(self):
        self.assertEqual(self.call("/api/setup",self.creds)["role"],"admin")

    def edit(self,kind,fields,status=200,version=None):
        if version is None:
            version=self.call("/api/session")["revision"]
        return self.call("/api/admin",{"kind":kind,"fields":fields,"revision":version},status)

    def test_access(self):
        for private in ["/data.json","/.local/uppibbo.sqlite3","/local_server.py","/admin.html","/api/export"]:
            self.call(private,status=404)
        self.call("/admin",status=303)
        self.call("/api/board",status=401)
        self.call("/api/admin",status=403)
        self.call("/api/setup",self.creds,status=403,origin="http://localhost:1")
        self.call("/api/setup",dict(self.creds,password=""),status=400)
        self.setup_admin()
        self.call("/api/setup",self.creds,status=409,user="guest")
        for public in app.STATIC:
            self.assertTrue(self.call(public))
        self.call("/api/logout",{})
        self.call("/api/board",status=401)
        self.call("/api/login",dict(self.creds,name="틀린이름"),401)
        self.assertEqual(self.call("/api/login",self.creds)["role"],"admin")

    def test_roles_and_revoke(self):
        self.setup_admin()
        for who in ["member","officer"]:
            pw=secrets.token_hex(12)
            self.edit("password",dict(role=who,current=self.password,password=pw))
            self.assertEqual(self.call("/api/login",dict(password=pw),user=who)["role"],who)
            self.call("/api/admin",status=403,user=who)
            self.call("/api/admin",{},status=403,user=who)
            visible=self.call("/api/board",user=who)["data"]
            self.assertNotIn("retired",visible)
            self.assertEqual("hw" in visible,who=="officer")
            self.assertTrue(all(("h" in row)==(who=="officer") for row in visible["rows"]))
            if who=="member":
                self.call("/api/login",dict(password=pw,growth=True),403,user="guest")
            self.edit("password",dict(role=who,current=self.password,password=pw),400)
            self.edit("password",dict(role=who,current=self.password,password=secrets.token_hex(12)))
            self.call("/api/board",status=401,user=who)
            self.assertTrue(pw not in dump(self.call("/api/admin")))
        other=secrets.token_hex(12)
        self.edit("password",dict(role="admin",current=self.password,password=other))
        self.call("/api/admin",status=403)
        self.call("/api/login",self.creds,401)
        self.call("/api/login",dict(self.creds,password=other))

    def test_persistence_after_restart(self):
        self.setup_admin()
        self.edit("member",dict(n="재시작검증",j="비숍",g="우화",p="99999999999999999",lv=122))
        self.call("/api/logout",{})
        self.httpd.shutdown()
        self.httpd.server_close()
        with app.server(self.path,0) as fresh:
            self.port=fresh.server_port
            threading.Thread(target=fresh.serve_forever,kwargs={"poll_interval":0.03},daemon=True).start()
            try:
                self.assertTrue(self.call("/api/session")["ready"])
                self.call("/api/login",self.creds)
                self.assertEqual(self.call("/api/admin")["roster"][-1]["n"],"재시작검증")
            finally:
                fresh.shutdown()

    def test_member_and_weekly_data(self):
        self.setup_admin()
        original=self.call("/api/board")["data"]
        before=self.call("/api/admin")
        source=json.loads((app.ROOT/"data.json").read_text(encoding="utf-8"))
        self.assertEqual(len(before["roster"]),len(source["mem"]))
        expected={g:sum(x["g"]==g for x in source["mem"]) for g in source["guilds"]}
        self.assertEqual({x["g"]:x["n"] for x in before["summary"]},expected)
        for group in before["summary"]:
            participants=sum(x["g"]==group["g"] and (x["r"] is not None or x["w"] is not None)
                             for x in source["rows"])
            self.assertEqual(group["p"],participants)
        m=next(x for x in before["roster"] if x["lv"] is not None and x["g"]=="우화")
        moved=dict(m,original=m["n"],g="보라")
        self.edit("member",moved)
        self.edit("member",moved,409,version=before["revision"])
        self.edit("leave",dict(n=m["n"]),400)
        self.edit("leave",dict(n=m["n"],reason="임시 확인"))
        self.edit("restore",dict(n=m["n"],g="삐약단"))
        self.edit("member",dict(n="샘플",j="비숍",g="우화",p="987654321987654321",lv=111))
        after=self.call("/api/admin")
        self.assertEqual(after["roster"][-1]["p"],"987654321987654321")
        expected[m["g"]]-=1
        expected["삐약단"]+=1
        expected["우화"]+=1
        self.assertEqual({x["g"]:x["n"] for x in after["summary"]},expected)
        self.assertEqual(self.call("/api/board")["data"]["rows"],original["rows"])
        self.assertEqual(before["updated"],after["updated"])
        for op in ("score","ranks","week"):
            self.edit(op,{},400)
        app.initialize(self.path)
        self.assertEqual(self.call("/api/admin"),after)
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("pragma integrity_check").fetchone()[0],"ok")

    def test_roster_csv(self):
        self.setup_admin()
        old=self.call("/api/admin")
        header=','.join(old["header"])+'\n'
        content=header+'보라,테스트,"아크메이지(썬,콜)",121,123456789012345678\n'
        self.edit("csv-preview",dict(csv=content))
        self.edit("csv-save",dict(csv=content+"우화,테스트,비숍,111,123"),400)
        self.edit("csv-save",dict(csv=content+"기타,다른이,비숍,111,123"),400)
        self.edit("csv-save",dict(csv=content.replace("전투력","전투력,토벌전")),400)
        self.assertEqual(self.call("/api/admin"),old)
        self.edit("csv-save",dict(csv=content))
        new=self.call("/api/admin")
        self.assertEqual(new["roster"][-1]["p"],"123456789012345678")
        self.assertEqual(new["scores"],old["scores"])

    def test_local_sync(self):
        self.setup_admin()
        m=self.call("/api/admin")["roster"][0]
        self.edit("leave",dict(n=m["n"],reason="명단 보존 확인"))
        old=self.call("/api/admin")
        origin=app.ROOT/"data.json"
        self.assertFalse(score_sync.sync(origin,self.path,True)[0])
        draft=json.loads(origin.read_text())
        f=self.path.parent/"input.json"
        def check_bad():
            f.write_text(dump(draft))
            with self.assertRaises(Problem):
                score_sync.sync(f,self.path,True)
            self.assertEqual(old,self.call("/api/admin"))
        fmt="%Y.%m.%d %H:%M"
        original_time=datetime.strptime(draft["updated"],fmt)
        newer=(original_time+timedelta(minutes=1)).strftime(fmt)
        draft["updated"]=(original_time-timedelta(minutes=1)).strftime(fmt)
        check_bad()
        draft["updated"]=newer
        i=next(i for i,r in enumerate(draft["rows"]) if r["r"] is not None)
        draft["rows"][i]["r"]+=1
        check_bad()
        draft["rows"][i]["h"]["r"][-1]=draft["rows"][i]["r"]
        draft["gsum"][0]["p"]+=1
        check_bad()
        draft["gsum"][0]["p"]-=1
        f.write_text(dump(draft))
        changed,expected=score_sync.sync(f,self.path)
        self.assertTrue(changed)
        self.assertEqual(self.call("/api/admin"),old)
        draft["updated"]=(original_time+timedelta(minutes=2)).strftime(fmt)
        f.write_text(dump(draft))
        with self.assertRaises(Problem):
            score_sync.sync(f,self.path,True,expected)
        draft["updated"]=newer
        f.write_text(dump(draft))
        self.assertTrue(score_sync.sync(f,self.path,True,expected)[0])
        new=self.call("/api/admin")
        self.assertEqual(old["roster"],new["roster"])
        self.assertEqual(new["scores"][i]["r"],str(draft["rows"][i]["r"]))
        self.assertEqual(new["history"][0]["action"],"점수 반영")
        self.assertTrue(new["synced"])
        self.assertFalse(score_sync.sync(f,self.path,True)[0])
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("select count(*) from score_history").fetchone()[0],1)


if __name__=="__main__":
    unittest.main()
