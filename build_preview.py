"""GitHub Pages에 올릴 읽기 전용 홈페이지를 별도 폴더에 만든다."""
import json
import os
from pathlib import Path
import re
import shutil

import score_sync

ROOT = Path(__file__).resolve().parent
# 저장소 전체를 복사하지 않는다. 계정과 관리자 쓰기 코드는 공개 화면에서 사용하지 않는다.
SHARED = (
    "index.html", "board.js", "growth.js", "stats.js", "themes.css", "account.css",
    "admin.css", "dashboard.css", "data.json", "assets/menu.svg", "assets/uppibbo.svg",
    "assets/meadow.webp", "assets/starlight.webp",
)
PREVIEW = ("admin.html", "admin.js", "preview.js", "preview.css")
POLICY = """<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'">"""


def check_scores(path):
    """로컬 수집기 검사를 재사용하고, 공개 양식에 없는 추가 항목은 거부한다."""
    board = score_sync.load(path, initial=True)
    source = json.loads(path.read_text(encoding="utf-8-sig"))

    def keys(item, names):
        if set(item) != set(names):
            raise ValueError("공개 점수표에 허용되지 않은 항목이 있어요. data.json을 확인해 주세요.")

    if "match" in source:
        # 새 수집기에는 길드별 주차 정보도 포함된다.
        keys(source["match"], board["guilds"])
        for item in source["match"].values():
            keys(item, ("n", "l"))
            if not score_sync.amount(item["n"]) or not isinstance(item["l"], str):
                raise ValueError("길드별 주차 정보를 확인해 주세요.")
        board["match"] = source["match"]
    keys(source, board)
    for member in source["mem"]:
        keys(member, ("n", "g", "j", "gr", "lv", "p"))
    keys(board["colors"], board["guilds"])
    for colors in board["colors"].values():
        keys(colors, ("tint", "text", "bar"))
    for total in board["gsum"]:
        keys(total, ("g", "n", "p", "raidS", "warS", "rk", "pv"))
        for key in ("rk", "pv"):
            keys(total[key], score_sync.EVENTS)
    keys(board["tp"], ("labels", "s", "n"))
    for key in ("s", "n"):
        keys(board["tp"][key], board["guilds"])
    keys(board["charts"], score_sync.EVENTS)
    for chart in board["charts"].values():
        keys(chart, ("labels", "series"))
        keys(chart["series"], board["guilds"])
    keys(board["flow"], ("range", "joined", "left", "moved"))
    for key in ("joined", "left", "moved"):
        for person in board["flow"][key]:
            keys(person, ("n", "from", "to") if key == "moved" else ("n", "g"))
    if source != board or not isinstance(board["title"], str):
        raise ValueError("점수표의 직업군, 길드별 인원과 명단이 일치하는지 확인해 주세요.")


def page(html, version):
    # 새 배포에서 이전 버전의 스크립트, 스타일, 점수표를 함께 불러오지 않도록 한다.
    charset = '<meta charset="utf-8">'
    if html.count(charset) != 1 or html.count("</head>") != 1:
        raise ValueError("공개 화면의 문자 인코딩과 head 태그를 확인해 주세요.")
    html = html.replace(charset, charset + "\n" + POLICY)
    html = html.replace('src="account.js"', 'src="preview.js"')
    html = html.replace("</head>", '<link rel="stylesheet" href="preview.css">\n</head>')
    if html.count('src="preview.js"') != 1:
        raise ValueError("미리보기 스크립트 연결을 확인해 주세요.")
    return re.sub(r'((?:href|src)="[\w./-]+\.(?:css|js))"', r'\1?v=' + version + '"', html)


def build(out, root=ROOT, version="local"):
    if not re.fullmatch(r"[0-9a-f]{12}|local", version):
        raise ValueError("배포 버전이 올바르지 않아요.")
    sources = {name: root / name for name in SHARED}
    sources.update({name: root / "preview" / name for name in PREVIEW})
    for name, src in sources.items():
        if src.resolve() != src or not src.is_file():
            raise ValueError(f"원본 파일이 없거나 바로가기예요. {name}")
    check_scores(sources["data.json"])
    # 새 폴더에만 생성한다. 예전 파일이나 사용자 파일이 섞이면 안 된다.
    out.mkdir(parents=True, exist_ok=False)
    (out / "assets").mkdir()
    for name, src in sources.items():
        dest = out / name
        if src.suffix not in (".html", ".js", ".css"):
            shutil.copyfile(src, dest)
            continue
        body = src.read_text(encoding="utf-8")
        if src.suffix == ".html":
            body = page(body, version)
        if name == "themes.css":
            body = re.sub(r'url\("bg[24]?\.jpg"\)', 'var(--art)', body)
        # 상세 통계 창의 method="dialog"는 서버 요청 없이 창만 닫는다.
        if re.search(r'''/api/|Uppi\.request\(|(?:href|src)=["']/|<form\b(?! method="dialog">)|type=["']password["']''', body, re.I):
            raise ValueError(f"공개 화면에 로그인 또는 저장 기능과 절대 경로를 넣을 수 없어요. {name}")
        dest.write_text(body, encoding="utf-8")
    (out / ".nojekyll").write_text("\n", encoding="utf-8")


if __name__ == "__main__":
    build(ROOT / "_site", version=os.environ.get("GITHUB_SHA", "local")[:12])
