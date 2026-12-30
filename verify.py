"""Recompute report totals and flags independently with SQLite, without AI."""
import sqlite3
from dataclasses import asdict
from engine import instant

def verify(events, results, as_of=None):
    cutoff = instant(as_of) if as_of else None
    visible = [x for x in events if not cutoff or instant(x.observed) <= cutoff]
    db = sqlite3.connect(":memory:")
    try:
        db.execute("CREATE TABLE entries(id TEXT PRIMARY KEY, sid TEXT, kind TEXT, ref TEXT, amount INTEGER)")
        db.executemany("INSERT INTO entries VALUES (?,?,?,?,?)",
                       [(e.row_id,e.settlement,e.kind,e.reference,e.paise) for e in visible])
        calculated = db.execute("""
          SELECT sid, SUM(CASE WHEN kind IN ('payment','adjustment_credit') THEN amount
                 WHEN kind IN ('fee','tax','refund','transfer','adjustment_debit') THEN -amount ELSE 0 END),
                 SUM(CASE WHEN kind='bank' THEN amount ELSE 0 END), SUM(kind='bank'),
                 SUM(kind IN ('payment','adjustment_credit','fee','tax','refund','transfer','adjustment_debit')), MAX(copies),
                 SUM(kind='fee_due'), SUM(CASE kind WHEN 'fee_due' THEN amount WHEN 'fee' THEN -amount ELSE 0 END),
                 SUM(kind='refund_due'), SUM(CASE kind WHEN 'refund_due' THEN amount WHEN 'refund' THEN -amount ELSE 0 END)
          FROM (SELECT *, COUNT(*) OVER (PARTITION BY kind, ref) AS copies FROM entries)
          GROUP BY sid
        """).fetchall()
        # Join each refund to its own approval, independently of settlement totals.
        links_by_sid = dict(db.execute("""
          WITH pairs AS (
            SELECT sid, ref, SUM(kind='refund') AS n, SUM(kind='refund_item_due') AS m,
                   MAX(CASE WHEN kind='refund' THEN amount END) AS actual,
                   MAX(CASE WHEN kind='refund_item_due' THEN amount END) AS approved
            FROM entries WHERE kind IN ('refund','refund_item_due') GROUP BY sid,ref
          )
          SELECT sid, MAX(n=0 OR m=0) + 2*MAX(COALESCE(actual<>approved,0)) * (MAX(n)<=1 AND MAX(m)<=1)
          FROM pairs GROUP BY sid HAVING SUM(n)>1 OR SUM(m)>0
        """))
    finally:
        db.close()
    actual = {row["settlement"]: row for row in results}
    if len(actual) != len(results) or len(results) != len(calculated):
        return False
    for sid, expected, bank, nb, ng, copies, nf, df, nr, dr in calculated:
        flags = []
        if copies > 1:
            flags.append("reused_reference")
        if expected < 0:
            flags.append("negative_net")
        elif not nb:
            flags.append("awaiting_bank_evidence")
        if not ng:
            flags.append("missing_gateway_evidence")
        if expected >= 0 and nb and ng and expected != bank:
            flags.append("amount_mismatch")
        for category, count, delta in [('refund',nr,dr),('fee',nf,df)]:
            if ng and not count:
                flags.append('missing_' + category + '_target')
            if count > 1:
                flags.append('conflicting_' + category + '_totals')
            elif count and delta:
                flags.append(category + '_variance')
        pair_flags = links_by_sid.get(sid, 0)
        if pair_flags & 1:
            flags.append("incomplete_refund_links")
        if pair_flags & 2:
            flags.append("refund_item_variance")
        row = actual.get(sid)
        if not row or any(row.get(k) != v for k,v in dict(expected=expected, credited=bank,
                gap=expected-bank, issues=sorted(flags)).items()):
            return False
    evidence = {e.row_id: e for e in visible}
    links = {}
    for e in visible:
        links.setdefault((e.kind,e.reference), []).append(e.row_id)
    for row in results:
        for item in row.get("evidence", []):
            e = evidence.pop(item.get("row_id"), None)
            if not e or e.settlement != row["settlement"]:
                return False
            others = [x for x in links[e.kind,e.reference] if x != e.row_id]
            if item != dict(asdict(e), also_linked=others):
                return False
    return not evidence
