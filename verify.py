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
        if expected != bank and not flags:
            flags.append("amount_mismatch")
        for category, count, delta in [('refund',nr,dr),('fee',nf,df)]:
            if count > 1:
                flags.append('conflicting_' + category + '_totals')
            elif count and delta:
                flags.append(category + '_variance')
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
