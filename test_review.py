"""Regression cases from the pre-submission review."""
import unittest
from engine import Event, investigate
from evaluate import evaluate, fixture
from server import investigate_csv, Request, SAMPLE
from verify import verify

T = '2026-12-01T10:00:00Z'


def batch(*parts):
    base = [('payment','pay',1000000),('bank','utr',700000),('fee_due','terms',0),
            ('refund_due','approved',300000),('refund','A',150000),('refund','B',150000)]
    return [Event(str(i),'shop',kind,ref,n,T,T) for i,(kind,ref,n) in enumerate(base+list(parts))]


class Review(unittest.TestCase):
    def test_equal_totals_hide_wrong_amounts(self):
        rows=batch(('refund_item_due','A',200000),('refund_item_due','B',100000))
        result=investigate(rows)
        self.assertEqual(result[0]['gap'],0)
        self.assertEqual(result[0]['issues'],['refund_item_variance'])
        self.assertTrue(verify(rows,result))
        result[0]['issues']=[]
        self.assertFalse(verify(rows,result))

    def test_needs_all_approvals(self):
        for rows in [batch(),batch(('refund_item_due','A',150000)),
                     batch(('refund_item_due','A',150000),('refund_item_due','C',150000))]:
            result=investigate(rows)
            self.assertIn('incomplete_refund_links',result[0]['issues'])
            self.assertTrue(verify(rows,result))

    def test_corrected_evidence_clears(self):
        rows=batch(('refund_item_due','A',150000),('refund_item_due','B',150000))
        result=investigate(rows)
        self.assertEqual(result[0]['issues'],[])
        self.assertTrue(verify(rows,result))

    def test_no_target_no_clearance(self):
        for data in [SAMPLE,fixture()[0]]:
            stripped='\n'.join(l for l in data.splitlines() if '_due,' not in l)
            report=investigate_csv(Request(data=stripped))
            self.assertEqual(report['summary']['matched'],0)
            for row in report['rows']:
                self.assertIn('missing_refund_target',row['issues'])
                self.assertIn('missing_fee_target',row['issues'])

    def test_multiple_problems(self):
        result=investigate_csv(Request(data=SAMPLE))
        duplicate=next(r for r in result['rows'] if r['settlement']=='SET-8131')
        self.assertEqual(duplicate['issues'],['amount_mismatch','reused_reference'])

    def test_missing_data_does_not_inflate_recall(self):
        result=evaluate()
        self.assertEqual(result['scores']['ariadne']['counts']['TP'],38)
        self.assertEqual(result['scores']['ariadne']['counts']['FN'],4)
        self.assertEqual(result['cleared'],72)
        self.assertEqual(result['missing_targets_only'],4)
