import unittest
from engine import Event, investigate, preview_duplicate, read_csv
from verify import verify

T = "2026-12-01T09:00:00+05:30"
U = "2026-12-02T09:00:00+05:30"

def event(i, kind, ref, amt, observed=T, sid="S1"):
    return Event(str(i), sid, kind, ref, amt, T, observed)

class Cases(unittest.TestCase):
    def setUp(self):
        self.events = [event(1,"payment","pay",10000), event(2,"fee","fee",200),
                       event(3,"refund","rf",1500), event(4,"bank","utr",8300,U),
                       event(8,"fee_due","fee_total",200),event(9,"refund_due","refund_total",1500)]

    def test_late_evidence(self):
        past = investigate(self.events,T)
        self.assertEqual(past[0]["issues"], ["awaiting_bank_evidence"])
        self.assertTrue(verify(self.events,past,T))
        self.assertFalse(verify(self.events,past))
        self.assertEqual(investigate(self.events)[0]["issues"], [])

    def test_balanced_duplicates(self):
        rows = self.events + [event(5,"payment","pay",10000), event(6,"bank","b",10000)]
        result = investigate(rows)
        self.assertEqual(result[0]["gap"],0)
        self.assertEqual(result[0]["issues"],["reused_reference"])
        self.assertTrue(verify(rows,result))

    def test_preview(self):
        rows = self.events + [event(5,"fee","fee",200,U)]
        original = list(rows)
        change = preview_duplicate(rows,"5")
        self.assertEqual(change["before"][0]["gap"],-200)
        self.assertEqual(change["after"][0]["issues"],[])
        self.assertEqual(rows,original)
        with self.assertRaises(ValueError):
            preview_duplicate(rows,"1")

    def test_conflicting_reference(self):
        rows = self.events + [event(5,"fee","fee",201)]
        with self.assertRaises(ValueError):
            preview_duplicate(rows,"5")

    def test_cross_settlement(self):
        rows = self.events + [event(5,"bank","utr",8300,U,"S2")]
        result = investigate(rows)
        self.assertTrue(all("reused_reference" in x["issues"] for x in result))
        self.assertTrue(verify(rows,result))

    def test_changed_report(self):
        report = investigate(self.events)
        report[0]["credited"] += 1
        self.assertFalse(verify(self.events, report))

    def test_changed_evidence(self):
        report = investigate(self.events)
        report[0]["evidence"][0]["reference"] = "incorrect"
        self.assertFalse(verify(self.events, report))

    def test_batch(self):
        with open("synthetic.csv",newline="") as f:
            data = read_csv(f)
        report = investigate(data)
        self.assertTrue(all("missing_refund_target" in r["issues"] for r in report))
        self.assertEqual([r["settlement"] for r in report if set(r["issues"])-{"missing_refund_target","missing_fee_target"}],["S07","S19","S41"])
        self.assertTrue(verify(data,report))

if __name__ == "__main__":
    unittest.main()
