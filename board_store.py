"""세 길드의 현재 명단 관리. 주간 점수표는 수집 결과로만 갱신한다."""
import csv
import datetime as dt
import io
import json
import re
import unicodedata

KST = dt.timezone(dt.timedelta(hours=9))
GROUPS = {
    "전사": ["히어로", "팔라딘", "다크나이트", "소울마스터"],
    "마법사": ["비숍", "아크메이지(썬,콜)", "아크메이지(불,독)"],
    "궁수": ["보우마스터", "신궁"], "도적": ["나이트로드", "섀도어", "나이트워커"],
    "해적": ["바이퍼", "캡틴"],
}
CSV_HEADER = ["길드", "닉네임", "직업", "레벨", "전투력"]


class Problem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def now():
    return dt.datetime.now(KST).strftime("%Y.%m.%d %H:%M:%S")


def text(val, label, limit=40):
    if not isinstance(val, str):
        raise Problem(f"{label}을 확인해 주세요.")
    value = unicodedata.normalize("NFC", val.strip())
    if not value or len(value) > limit or not value.isprintable():
        raise Problem(f"{label}은 1~{limit}자로 입력해 주세요.")
    return value


def number(val, label, maximum=10**30):
    raw = str(val).strip()
    if not re.fullmatch(r"(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)", raw) or len(raw)>45:
        raise Problem(f"{label}에는 단위 없이 정수만 입력해 주세요.")
    value = int(raw.replace(",", ""))
    if value > maximum or (maximum < 10**10 and value < 1):
        raise Problem(f"{label}의 범위를 확인해 주세요.")
    return value


def lookup(records, nickname):
    return next((entry for entry in records if entry["n"] == nickname), None)


def guild(data, g):
    if g not in data["guilds"]:
        raise Problem("우화, 삐약단, 보라 중 한 길드를 선택해 주세요.")
    return g


def normalize_member(data, fields, *, from_snapshot=False):
    if from_snapshot and fields.get("j") == "":
        job, group = "", fields["gr"]
        if group not in (*GROUPS, "", "기타", "미입력"):
            raise Problem("직업군 이름을 확인해 주세요.")
    else:
        job = text(fields.get("j"), "직업", 22)
        group = next((k for k,v in GROUPS.items() if job in v), None)
        if not group:
            raise Problem("직업 목록에 있는 이름을 선택해 주세요.")
    level = None if from_snapshot and fields["lv"] is None else number(fields.get("lv"), "레벨", 999)
    return {"n":text(fields.get("n"), "닉네임", 24), "g":guild(data, fields.get("g")),
            "j":job, "gr":group, "lv":level,
            "p":number(fields.get("p"), "전투력")}


def recount(data):
    for summary in data["gsum"]:
        summary["n"] = sum(m["g"] == summary["g"] for m in data["mem"])


def edit_member(data, fields):
    member = normalize_member(data, fields)
    nick, target = member["n"], member["g"]
    original = fields.get("original")
    if original is not None:
        previous = lookup(data["mem"], original)
        if not previous:
            raise Problem("변경할 길드원을 찾지 못했어요.", 409)
    else:
        previous = None
    if original != nick and any(m["n"].casefold() == nick.casefold() and m["n"] != original
                                for m in data["mem"]+data["retired"]):
        raise Problem("이미 등록된 닉네임이에요. 탈퇴한 길드원은 복귀 기능을 이용해 주세요.")
    before = dict(previous or {})
    if previous is None:
        data["mem"].append(member)
        action = "길드원 등록"
    else:
        previous.update(member)
        action = "길드원 수정"
        if before["g"] != target:
            action = "길드 이동"
    recount(data)
    return action, before, dict(member)


def availability(data, fields, restore):
    nick = text(fields.get("n"), "닉네임")
    source, dest = ("retired","mem") if restore else ("mem","retired")
    member = lookup(data[source], nick)
    if not member:
        raise Problem("변경할 길드원을 찾지 못했어요.",409)
    before = {"n":nick,"g":member["g"],"active":not restore}
    data[source].remove(member)
    data[dest].append(member)
    if restore:
        member["g"] = guild(data,fields.get("g"))
    recount(data)
    return ("복귀" if restore else "탈퇴"), before, {"n":nick,"g":member["g"],"active":restore}


def import_csv(data, content):
    source = text_csv(content)
    changes, seen = [],set()
    for i, fields in enumerate(source,2):
        if not fields or not any(x.strip() for x in fields):
            continue
        if len(fields)!=len(CSV_HEADER) or len(changes)>=400:
            raise Problem(f"{i}행의 열 개수나 파일 크기를 확인해 주세요. 한 번에 400명까지 가능해요.")
        item = dict(zip(("g","n","j","lv","p"),(x.strip() for x in fields)))
        name = unicodedata.normalize("NFC",item["n"])
        if name.casefold() in seen:
            raise Problem(f"{i}행에 같은 닉네임이 두 번 들어 있어요.")
        seen.add(name.casefold())
        if lookup(data["mem"],name):
            item["original"] = name
        try:
            action,before,after = edit_member(data,item)
            if before==after:
                action="동일"
            changes.append({"action":action,"before":before,"after":after})
        except Problem as exc:
            raise Problem(f"{i}행 · {exc}") from exc
    if not changes:
        raise Problem("등록할 길드원 행이 없어요.")
    return changes


def text_csv(content):
    if not isinstance(content,str) or len(content)>200000:
        raise Problem("CSV 크기나 형식을 확인해 주세요.")
    reader = csv.reader(io.StringIO(content.lstrip("\ufeff")),strict=True)
    if next(reader,None) != CSV_HEADER:
        raise Problem("양식과 다른 열이 있어요. CSV 양식을 내려받아 첫 행을 확인해 주세요.")
    return reader
