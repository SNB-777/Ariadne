"""Deterministic synthetic fixture. Labels stay outside the investigation pipeline."""
from datetime import datetime, timedelta
import csv
import io
import random

def fixture():
    rng = random.Random(872)
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow("row_id settlement kind reference paise occurred observed".split())
    labels = {}
    start = datetime.fromisoformat("2026-12-01T09:00:00+05:30")
    for n in range(80):
        sid = f"SET-{8100+n}"
        then = start + timedelta(hours=6*n)
        labels[sid] = set()

        def add(kind, amount, hours=0, lag=0, reference=None):
            at = then + timedelta(hours=hours)
            writer.writerow([f"evt-{rng.randrange(10**12):012d}",
                             sid, kind, reference or f"{kind}-{n+3000}", amount,
                             at.isoformat(), (at+timedelta(hours=lag)).isoformat()])

        gross = rng.randrange(1100, 4800)*1000
        fee = gross//50
        tax = fee*18//100
        refund = rng.choice([0,0,50000,180000])
        add("payment",gross)
        add("fee_due",fee)
        add("refund_due",200000 if n in (21,39,63) else refund)
        if n in (12,14,15,16):
            fee += gross//200
            labels[sid].add("fee_variance")
        if n in (21,39,63):
            refund = 150000
            labels[sid].add("refund_variance")
        add("fee",fee,1)
        add("tax",tax,1)
        if refund:
            add("refund",refund,2)
        net = gross - fee - tax - refund
        if n in (31,41,76):
            add("payment",gross,0,5)
            labels[sid].add("amount_mismatch")
            labels[sid].add("reused_reference")
        if n in (17,78):
            labels[sid].add("awaiting_bank_evidence")
            continue
        if n in (27,59):
            net -= 12000
            labels[sid].add("amount_mismatch")
        if n in (55,56):
            labels[sid].add("reused_reference")
        add("bank",net,3,24 if n==49 else 0,"UTR-3209" if n in (55,56) else f"UTR-{n+9000}")
    return out.getvalue(), labels

if __name__ == "__main__":
    from pathlib import Path
    Path("example.csv").write_bytes(fixture()[0].encode())
