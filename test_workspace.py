import csv
import io
import json
from unittest import TestCase
from sample import fixture
from server import Request, Check, investigate_csv, check
from questions import route

class Workspace(TestCase):
    def test_groups_and_labels(self):
        data, truth = fixture()
        snapshot = investigate_csv(Request(data=data))
        self.assertEqual({r["settlement"]: set(r["issues"]) for r in snapshot["rows"]}, truth)
        self.assertEqual(snapshot["details"]["SET-8155"]["group"], ["SET-8155","SET-8156"])
        self.assertEqual(snapshot["summary"]["matched"],64)
        self.assertTrue(check(Check(data=data,rows=snapshot["rows"]))["verified"])
        target = snapshot["details"]["SET-8131"]["candidates"][0]
        preview = investigate_csv(Request(data=data,exclude=target))
        self.assertEqual(preview["summary"]["matched"],65)
        self.assertTrue(check(Check(data=data,exclude=target,rows=preview["rows"]))["verified"])
        preview["rows"][0]["gap"] += 1
        self.assertFalse(check(Check(data=data,exclude=target,rows=preview["rows"]))["verified"])

    def test_refund_disagreement_with_balanced_bank(self):
        row = next(r for r in investigate_csv(Request(data=fixture()[0]))["rows"] if r["settlement"]=="SET-8121")
        self.assertEqual((row["gap"],row["issues"]),(0,["refund_variance"]))

    def test_route(self):
        for query, expected in [("How does this add up?", "gap"),("Which references repeat?", "linked"),("refunds","refund"),("delay","timing"),("xyz","unknown")]:
            self.assertEqual(route(query)["tool"],expected)

    def test_temporal(self):
        data = fixture()[0]
        result = investigate_csv(Request(data=data,cutoff="2026-12-01T10:00:00+05:30"))
        self.assertEqual(result["summary"]["total"],1)
        self.assertIn("awaiting_bank_evidence",result["rows"][0]["issues"])
