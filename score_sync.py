"""로컬 수집 프로그램에서 만든 우삐뽀 data.json을 한 번에 검사하고 반영한다."""
import argparse
from contextlib import closing
from datetime import date, datetime
import json
import os
import re
from pathlib import Path
import sqlite3
import sys

from board_store import GROUPS, Problem, dump, now, normalize_member, recount, text

GUILDS = ["우화", "삐약단", "보라"]
EVENTS = ("raid", "war", "train")
KEYS = ("week", "when", "updated", "hw", "rows", "gsum", "flow", "tp", "charts")


def require(ok):
    if not ok:
        raise Problem("세 길드의 주차, 소속, 점수 또는 기록 형식이 맞지 않아요. 기존 자료를 유지해요.")


def amount(n):
    return n is None or type(n) is int and 0 <= n <= 10**30


def labels(values):
    require(isinstance(values, list) and len(values)<=160 and all(isinstance(x,str) for x in values))


def validate(source):
    require(source["guilds"] == GUILDS and source["v"] == 1)
    require(date.fromisoformat(source["week"]).isoformat()==source["week"])
    fmt="%Y.%m.%d %H:%M"
    require(datetime.strptime(source["updated"],fmt).strftime(fmt)==source["updated"])
    text(source["when"],"주차",80)
    labels(source["hw"])
    count = len(source["hw"])
    require(count and type(source["rows"]) is list and 0<len(source["rows"])<=600)
    names=set()
    for r in source["rows"]:
        nick=text(r["n"],"닉네임",40).casefold()
        require(nick not in names and r["g"] in GUILDS)
        names.add(nick)
        require(isinstance(r["j"],str) and amount(r["p"]) and isinstance(r["m"],bool))
        for k in ("pS","rS","wS"):
            require(r[k] is None or isinstance(r[k],str))
        require(set(r) == {"n","g","j","p","pS","m","r","w","rS","wS","h"})
        # 새로 합류해 두 종목 모두 참여 이력이 없으면 수집기가 h를 null로 보낸다.
        if r["h"] is None:
            require(all(r[k] is None and r[k+"S"] in (None, "") for k in ("r", "w")))
            continue
        for k in ("r","w"):
            history, formatted = r["h"][k], r["h"][k+"s"]
            require(isinstance(history,list) and isinstance(formatted,list) and len(history)==len(formatted)==count)
            require(all(map(amount,history)) and r[k]==history[-1] and amount(r[k]))
            require(all(v is None or isinstance(v,str) for v in formatted))
            require(r[k+"S"]==formatted[-1])
        require(set(r["h"]) == {"r","w","rs","ws"})
    require(sorted(s["g"] for s in source["gsum"]) == sorted(GUILDS))
    for s in source["gsum"]:
        for k in ("rk","pv"):
            require(all(amount(s[k][e]) for e in EVENTS))
        require(all(s[k] is None or isinstance(s[k],str) for k in ("raidS","warS")))
        require(type(s["p"]) is int and s["p"] == sum(
            r["g"]==s["g"] and (r["r"] is not None or r["w"] is not None) for r in source["rows"]))
    for part,series in [(source["charts"][e],"series") for e in EVENTS]+[(source["tp"],"s"),(source["tp"],"n")]:
        labels(part["labels"])
        for g in GUILDS:
            values=part[series][g]
            require(isinstance(values,list) and len(values)==len(part["labels"]) and all(map(amount,values)))
    flow=source["flow"]
    require(isinstance(flow["range"],str))
    for k in ("joined","left","moved"):
        require(isinstance(flow[k],list))
        for row in flow[k]:
            require(isinstance(row["n"],str) and all(row[key] in GUILDS for key in
                    (("from","to") if k=="moved" else ("g",))))
    dump(source).encode("utf-8")


def read_source(path):
    """파일은 변경하지 않고 수집기가 생략한 직업만 빈 문자열로 통일한다."""
    if path.stat().st_size>5000000:
        raise Problem("5MB 이하의 수집 파일을 선택해 주세요.")
    source = json.loads(path.read_text(encoding="utf-8-sig"))

    def blank(value):
        return value is None or (isinstance(value, str) and not value.strip())

    for key in ("rows", "mem"):
        for person in source.get(key, []):
            if blank(person.get("j")):
                person["j"] = ""
                if key == "mem" and blank(person.get("gr")):
                    person["gr"] = ""
    return source


def load(path, initial=False):
    try:
        source = read_source(path)
        validate(source)
        board={k:source[k] for k in KEYS}
        if initial:
            for g in GUILDS:
                require(all(re.fullmatch(r"#[a-fA-F0-9]{6}",source["colors"][g][key])
                            for key in ("tint","text","bar")))
            members=[normalize_member(source,m,from_snapshot=True) for m in source["mem"]]
            require(len({m["n"].casefold() for m in members})==len(members))
            board.update(v=1, guilds=GUILDS, colors=source["colors"], mem=members,
                         title=source["title"], gn=list(GROUPS))
            recount(board)
        return board
    except (ValueError,KeyError,TypeError,IndexError,RecursionError,AttributeError) as ex:
        raise Problem("기존 우삐뽀 data.json과 같은 형식의 파일을 선택해 주세요.") from ex


def sync(path, db_path, save=False, expected=None):
    import local_server
    incoming=load(path)
    if not db_path.exists():
        if not save:
            raise Problem("먼저 우삐뽀 홈페이지를 한 번 실행해 주세요.")
        local_server.initialize(db_path)
    with closing(sqlite3.connect(db_path,timeout=8)) as db, db:
        db.row_factory=sqlite3.Row
        db.execute("begin immediate" if save else "begin")
        rev, board=local_server.readboard(db)
        if incoming["week"]<board["week"] or incoming["updated"]<board["updated"]:
            raise Problem("현재 기록보다 오래된 파일이라 반영하지 않았어요.")
        # 점수표에는 주간 참여 소속을, 현재 인원에는 관리자가 정리한 명단을 사용한다.
        recount({"mem":board["mem"],"gsum":incoming["gsum"]})
        if expected and (rev,incoming)!=expected:
            raise Problem("확인 중에 파일 또는 홈페이지가 변경됐어요. 다시 확인해 주세요.")
        changes=any(board[k]!=incoming[k] for k in KEYS)
        if changes and save:
            previous={k:board[k] for k in KEYS}
            db.execute("insert into score_history(revision,at,payload) values(?,?,?)",(rev,now(),dump(previous)))
            local_server.audit(db,"로컬 수집","점수 반영",{"when":board["when"],"updated":board["updated"]},
                               {"when":incoming["when"],"updated":incoming["updated"]})
            board.update(incoming, synced=now())
            db.execute("update board set payload=?,revision=revision+1 where id=1",(dump(board),))
        return changes,(rev,incoming)


def main():
    import local_server
    os.umask(0o077)
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file",type=Path,nargs="?",default=local_server.ROOT/"data.json")
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument("--apply",action="store_true",help="검사를 통과한 결과를 로컬 DB에 반영")
    mode.add_argument("--confirm",action="store_true",help="반영 전 확인")
    args=parser.parse_args()
    try:
        changes,preview=sync(args.file,local_server.DB)
        data=preview[1]
        print(data["when"],"· 수집 기준",data["updated"])
        print("  ".join(f'{x["g"]} {x["p"]}명' for x in data["gsum"]))
        if not changes:
            print("이미 같은 점수표가 반영돼 있어요.")
        elif args.apply or (args.confirm and input("현재 명단은 유지하고 점수표를 반영할까요? (y/N) ").lower()=="y"):
            sync(args.file,local_server.DB,True,preview)
            print("로컬 홈페이지에 반영했어요. 새로고침하면 바로 볼 수 있어요.")
        else:
            print("확인만 했어요. 저장된 기록은 그대로예요.")
    except Problem as exc:
        print(str(exc),file=sys.stderr)
        return 1
    except (OSError,sqlite3.Error):
        print("수집 파일 경로와 로컬 DB 사용 상태를 확인해 주세요.",file=sys.stderr)
        return 1


if __name__=="__main__":
    sys.exit(main())
