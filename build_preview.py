"""길드 점수표는 읽기 전용으로 두고 한 대만 랭킹만 전용 서버에 연결한다."""
import os
from pathlib import Path
import re
import shutil

import score_sync

ROOT = Path(__file__).resolve().parent
# 명단과 점수는 data.json으로만 갱신한다. 로컬 로그인과 관리자 화면은 배포하지 않는다.
SHARED = (
    "index.html", "board.js", "growth.js", "stats.js", "themes.css",
    "dashboard.css", "data.json", "assets/menu.svg", "assets/uppibbo.svg",
    "assets/meadow.webp", "assets/starlight.webp", "assets/hit-title.svg",
    "hit.js", "hit-art.js", "hit-rules.js", "hit-garden.js", "hit.css",
    "hit-rank.js", "hit-rank.css",
)
GAME_ORIGIN = "https://zdnuizhaajzambwtrrxr.supabase.co"
GAME_ENDPOINT = GAME_ORIGIN + "/functions/v1/uppibbo-hit"
PREVIEW = ("preview.js",)
POLICY = """<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'">"""


def check_scores(path):
    """로컬 수집기 검사를 재사용하고, 공개 양식에 없는 추가 항목은 거부한다."""
    board = score_sync.load(path, initial=True)
    source = score_sync.read_source(path)

    def keys(item, names):
        if set(item) != set(names):
            raise ValueError("공개 점수표에 허용되지 않은 항목이 있어요. data.json을 확인해 주세요.")

    if "match" in source:
        # 매칭 번호가 확인된 길드만 들어올 수 있다. 등록되지 않은 길드는 거부한다.
        matches = source["match"]
        if not isinstance(matches, dict) or not matches.keys() <= set(board["guilds"]):
            raise ValueError("매칭 정보의 길드 이름을 확인해 주세요.")
        for item in matches.values():
            if not isinstance(item, dict):
                raise ValueError("길드별 매칭 정보 형식을 확인해 주세요.")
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
    policy = POLICY
    if version != "local":
        script = '<script src="hit.js"></script>'
        if html.count(script) != 1:
            raise ValueError("한 대만 게임 스크립트를 확인해 주세요.")
        policy = policy.replace("connect-src 'self'", "connect-src 'self' " + GAME_ENDPOINT + "/")
        html = html.replace(script, f'<script src="hit-rank.js" data-endpoint="{GAME_ENDPOINT}"></script>\n' + script)
        html = html.replace("</head>", '<link rel="stylesheet" href="hit-rank.css">\n</head>')
    html = html.replace(charset, charset + "\n" + policy)
    html = html.replace('src="account.js"', 'src="preview.js"')
    html = html.replace('<link rel="stylesheet" href="account.css">\n', '')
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
