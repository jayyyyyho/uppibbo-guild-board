"""공개 화면의 업데이트와 로컬 계정·명단의 분리를 검사한다."""
import json
from pathlib import Path
import re
import shutil
import tempfile
import unittest

import build_preview as preview
from board_store import Problem


class PreviewTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name).resolve()
        self.out = self.base / "site"

    def test_public_files_only(self):
        preview.build(self.out, version="123456789abc")
        files = {p.relative_to(self.out).as_posix() for p in self.out.rglob("*") if p.is_file()}
        self.assertEqual(files, {*preview.SHARED, *preview.PREVIEW, ".nojekyll"})
        self.assertEqual({name for name in files if name.endswith(".html")}, {"index.html"})
        html = (self.out / "index.html").read_text(encoding="utf-8")
        self.assertIn('src="preview.js?v=123456789abc"', html)
        self.assertIn('href="hit-rank.css?v=123456789abc"', html)
        self.assertLess(html.index('src="hit-rank.js?v=123456789abc"'), html.index('src="hit.js?v=123456789abc"'))
        self.assertIn(f'data-endpoint="{preview.GAME_ENDPOINT}"', html)
        self.assertIn("connect-src 'self' " + preview.GAME_ENDPOINT + "/;", html)
        rank = (self.out / "hit-rank.js").read_text(encoding="utf-8")
        for removed in ("순위 점수", "예시로 비교", "x-hit-gate", "service_role"):
            self.assertNotIn(removed, rank)
        self.assertIn("form-action 'none'", html)
        for link in re.findall(r'(?:href|src)="([^"?#]+)', html):
            if link != "./":
                self.assertIn(link, files)
        for section in ("home", "rank", "growth", "calc", "hit"):
            self.assertIn(f'href="#{section}"', html)
        for filename in files:
            self.assertNotRegex(filename, r"(^|/)(account|admin|login|local_server)\.")
            if filename.endswith((".html", ".js")):
                text = (self.out / filename).read_text(encoding="utf-8")
                for forbidden in ("/api/", "Uppi.request(", 'type="password"', 'id="editForm"', 'id="save"',
                                  "관리자 센터", "계정 메뉴", "로그인", "admin.html", "login.html"):
                    self.assertNotIn(forbidden, text, filename)
        self.assertEqual((self.out / "data.json").read_bytes(), (preview.ROOT / "data.json").read_bytes())

    def test_offline_build_has_no_game_connection(self):
        preview.build(self.out)
        html = (self.out / "index.html").read_text(encoding="utf-8")
        self.assertNotIn(preview.GAME_ORIGIN, html)
        self.assertNotIn('src="hit-rank.js', html)

    def test_new_content_and_scores(self):
        # 일반 화면과 공개 점수표는 최신본을 쓰고, 로컬 관리자용 파일은 복사하지 않는다.
        root = self.base / "source"
        for filename in (*preview.SHARED, *("preview/" + f for f in preview.PREVIEW)):
            (root / filename).parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(preview.ROOT / filename, root / filename)
        (root / ".local").mkdir()
        (root / ".local/test.sqlite3").touch()
        (root / "admin.js").write_text("local-only")
        (root / "preview/admin.html").write_text("old-preview")
        (root / "preview/admin.js").write_text("old-preview")
        with (root / "board.js").open("a", encoding="utf-8") as js:
            js.write("\n// 새 화면\n")
        data = json.loads((root / "data.json").read_text(encoding="utf-8"))
        data["when"] = "새 주차"
        (root / "data.json").write_text(json.dumps(data), encoding="utf-8")
        preview.build(self.out, root)
        self.assertIn("새 화면", (self.out / "board.js").read_text(encoding="utf-8"))
        self.assertEqual(json.loads((self.out / "data.json").read_text(encoding="utf-8"))["when"], "새 주차")
        self.assertFalse((self.out / ".local").exists())
        self.assertFalse((self.out / "admin.html").exists())
        self.assertFalse((self.out / "admin.js").exists())

    def test_missing_history_and_level(self):
        source = json.loads((preview.ROOT / "data.json").read_text(encoding="utf-8"))
        row = source["rows"][0]
        if row["r"] is not None or row["w"] is not None:
            next(g for g in source["gsum"] if g["g"] == row["g"])["p"] -= 1
        row.update(h=None, r=None, w=None, rS="", wS="")
        source["mem"][0]["lv"] = None
        path = self.base / "data.json"
        path.write_text(json.dumps(source), encoding="utf-8")
        preview.check_scores(path)
        # 점수가 있는데 이력만 누락된 경우는 계속 거부한다.
        row["r"] = 1
        next(g for g in source["gsum"] if g["g"] == row["g"])["p"] += 1
        path.write_text(json.dumps(source), encoding="utf-8")
        with self.assertRaises(Problem):
            preview.check_scores(path)

    def test_optional_jobs_and_partial_matches(self):
        source = json.loads((preview.ROOT / "data.json").read_text(encoding="utf-8"))
        path = self.base / "data.json"
        member, row = source["mem"][0], source["rows"][0]
        for blank, group in (("", ""), (None, None), ("  ", "기타"), ("", "전사")):
            with self.subTest(blank=blank, group=group):
                member.update(j=blank, gr=group)
                row["j"] = blank
                source["match"] = {"우화": {"n": 1, "l": source["when"]}}
                raw = json.dumps(source, ensure_ascii=False).encode()
                path.write_bytes(raw)
                preview.check_scores(path)
                self.assertEqual(path.read_bytes(), raw)
        del member["j"], member["gr"], row["j"]
        source["match"] = {}
        path.write_text(json.dumps(source), encoding="utf-8")
        preview.check_scores(path)
        del source["match"]
        path.write_text(json.dumps(source), encoding="utf-8")
        preview.check_scores(path)

    def test_invalid_jobs_and_matches_still_stop_publication(self):
        source = json.loads((preview.ROOT / "data.json").read_text(encoding="utf-8"))
        path = self.base / "data.json"
        member, row = source["mem"][0], source["rows"][0]
        source["match"] = {"우화": {"n": 1, "l": source["when"]}}
        member.update(j="", gr="")
        row["j"] = ""
        for target, key, invalid in (
            (member, "j", 0), (member, "j", "등록되지 않은 직업"), (member, "gr", "잘못된 직업군"),
            (row, "j", False), (row, "h", "잘못된 기록"), (source["gsum"][0], "p", -1),
            (source, "match", []), (source, "match", {"다른길드": {"n": 2, "l": "주차"}}),
            (source, "match", {"우화": {"n": -1, "l": "주차"}}),
            (source, "match", {"우화": {"n": 1, "l": "주차", "memo": "비공개"}}),
        ):
            with self.subTest(key=key, invalid=invalid):
                previous = target[key]
                target[key] = invalid
                path.write_text(json.dumps(source), encoding="utf-8")
                with self.assertRaises((Problem, ValueError)):
                    preview.check_scores(path)
                target[key] = previous

    def test_no_private_or_stale_data(self):
        original = (preview.ROOT / "data.json").read_text(encoding="utf-8")
        path = self.base / "data.json"
        for field in ("accounts", "history", "retired"):
            path.write_text(json.dumps({**json.loads(original), field: []}), encoding="utf-8")
            with self.assertRaises(ValueError):
                preview.check_scores(path)
        draft = json.loads(original)
        draft["gsum"][0]["notes"] = "비공개"
        path.write_text(json.dumps(draft), encoding="utf-8")
        with self.assertRaises(ValueError):
            preview.check_scores(path)
        self.out.mkdir()
        with self.assertRaises(FileExistsError):
            preview.build(self.out)
