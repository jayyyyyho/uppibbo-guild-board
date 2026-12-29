"""외부 연결 없이 랭킹 서버의 판정, 중복 처리, 공개 범위를 확인한다."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from hit_server import Game, Failure, distance, make_server


class GameTest(unittest.TestCase):
    def setUp(self):
        self.scores = Mock()
        self.scores.call.return_value = {"best": 9850, "week": 9850}
        self.game = Game(self.scores, [{"n":"토끼", "g":"우화"}, {"n":"고양이", "g":"보라"}])

    browser = "3"*32

    def test_register(self):
        self.game.dispatch("register",{"n":"토끼","browser":self.browser,"monday":100000})
        self.scores.call.assert_called_once_with("register",n="토끼",browser=self.browser,monday=100000)
        for bad in [None, "가나다", "1"*33]:
            with self.assertRaises(Failure):
                self.game.dispatch("start",{"n":"토끼","browser":bad,"goal":4120})

    def test_refuse_another_character(self):
        self.scores.call.side_effect = Failure("locked",409)
        with self.assertRaises(Failure):
            self.game.dispatch("start",{"n":"고양이","browser":self.browser,"goal":4120})
        self.assertFalse(self.game.runs)

    def start(self, at=10):
        with patch("hit_server.time.monotonic", return_value=at):
            run = self.game.dispatch("start", {"n":"토끼","goal":4120,"browser":self.browser})["run"]
            self.scores.call.assert_called_with("check",n="토끼",browser=self.browser)
            self.scores.call.reset_mock()
            return run

    def test_no_login_and_server_scoring(self):
        ticket = self.start()
        self.scores.call.assert_not_called()
        with patch("hit_server.time.monotonic", return_value=14.121):
            self.game.dispatch("finish", {"browser":self.browser,"run":ticket,"n":"토끼","ms":4121, "g":"보라",
                                          "goal":4121,"meters":10000,"p":300})
        self.scores.call.assert_called_once_with("finish", n="토끼", g="우화", ms=4121, goal=4120,
                                                 meters=9850, run=ticket, browser=self.browser)

    def test_reject_duplicate_or_changed_nickname(self):
        run = self.start()
        with patch("hit_server.time.monotonic", return_value=14.120):
            with self.assertRaises(Failure):
                self.game.dispatch("finish", {"browser":self.browser,"run":run, "n":"고양이", "ms":4120})
            with self.assertRaises(Failure):
                self.game.dispatch("finish", {"browser":"4"*32,"run":run, "n":"토끼", "ms":4120})
            self.game.dispatch("finish", {"browser":self.browser,"run":run, "n":"토끼", "ms":4120})
            with self.assertRaises(Failure):
                self.game.dispatch("finish", {"browser":self.browser,"run":run, "n":"토끼", "ms":4120})
        self.assertEqual(self.scores.call.call_count, 1)

    def test_invalid_start(self):
        for nick, goal in [("외부",3000),("초록 토끼",3000),("토끼",2990),("토끼",3001),
                           ("토끼",6000),("토끼",False)]:
            with self.assertRaises(Failure):
                self.game.dispatch("start", {"n":nick, "goal":goal})
        self.scores.call.assert_not_called()

    def test_stale_or_invalid_time(self):
        for now, ms in [(41,10000),(10,4120),(14.12,False),(14.12,4120.4),(20,10001)]:
            run = self.start()
            with patch("hit_server.time.monotonic", return_value=now):
                with self.assertRaises(Failure):
                    self.game.dispatch("finish", {"browser":self.browser,"run":run, "n":"토끼", "ms":ms})
        self.scores.call.assert_not_called()

    def test_distances(self):
        for gap, expected in [(0,10000),(1,9850),(10,8500),(30,6500),(50,5000),(100,3000),
                              (300,800),(500,200),(3065,133.31)]:
            self.assertEqual(distance(4100,4100+gap),expected)
            self.assertEqual(distance(4100,4100-gap),expected)

    def test_read_without_profile(self):
        self.game.dispatch("ranking", {})
        self.scores.call.assert_called_once_with("ranking", n=None)

    def test_public_files_isolated(self):
        with tempfile.TemporaryDirectory() as folder:
            public = Path(folder)/"site"
            with make_server(public,0,self.scores):
                html = (public/"index.html").read_text()
                self.assertIn("hit-rank.js",html)
                self.assertNotIn("password",html)
                self.assertNotIn("supabase.co",html)
                for item in [".local","hit-connection.json","hit_schema.sql","hit_server.py"]:
                    self.assertFalse((public/item).exists())
                scores = json.loads((public/"data.json").read_text())
                self.assertTrue(scores["mem"])
        self.scores.call.assert_not_called()
