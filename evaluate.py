"""Synthetic challenge set. Labels come from injected scenarios before scoring."""
import csv
import io
import json
import random
from time import perf_counter
from collections import Counter


def fixture():
    rng = random.Random(20261230)
    cases = ["clean"]*72 + ["short_credit"]*10 + ["over_credit"]*5
    cases += ["refund_short"]*8 + ["fee_high"]*6 + ["missing_bank"]*5
    cases += ["duplicate"]*4 + ["valid_split"]*6 + ["unreported_refund"]*4
    rng.shuffle(cases)
    data = io.StringIO()
    writer = csv.writer(data)
    writer.writerow("row_id settlement kind reference paise occurred observed".split())
    labels = {}
    instant = "2026-11-30T12:00:00+05:30"
    for i, case in enumerate(cases):
        sid = f"EV-{i:03}"
        labels[sid] = (case, case not in ("clean", "valid_split"))
        gross = rng.randrange(100000, 9000000)
        fee, refund = gross//50, rng.randrange(5000, 35000)
        actual_fee = fee + (325 if case == "fee_high" else 0)
        actual_refund = refund - (2000 if case in ("refund_short","unreported_refund") else 0)
        credit = gross - actual_fee - actual_refund
        entries = [("payment",gross), ("fee",actual_fee), ("fee_due",fee), ("refund",actual_refund)]
        if case != "unreported_refund":
            entries.append(("refund_due",refund))
        if case == "duplicate":
            entries.append(("payment",gross))
        if case == "valid_split":
            # Simulate two independently approved accounting allocations under one UTR.
            entries.extend([("bank",credit//3),("bank",credit-credit//3)])
        elif case != "missing_bank":
            entries.append(("bank",credit + {"short_credit":-1,"over_credit":500}.get(case,0)))
        for j,(kind,n) in enumerate(entries):
            writer.writerow([f"{sid}-{j}",sid,kind,f"{sid}-{kind}",n,instant,instant])
    return data.getvalue(), labels


def evaluate():
    from server import investigate_csv, Request
    text, labels = fixture()
    start = perf_counter()
    result = investigate_csv(Request(data=text))
    seconds = perf_counter()-start
    assert len(result["rows"]) == len(labels)
    assert {r["settlement"] for r in result["rows"]} == set(labels)
    scores = {}
    for name, decision in [("bank_gap_only",lambda r: r["gap"] != 0),
                           # Missing evidence blocks closure, but cannot count as a detected error.
                           ("ariadne", lambda r: bool(set(r["issues"]) - {
                               "missing_refund_target","missing_fee_target","incomplete_refund_links"}))]:
        counts = Counter()
        mistakes = []
        for row in result["rows"]:
            sid = row["settlement"]
            scenario, positive = labels[sid]
            flag = decision(row)
            label = ("T" if positive == flag else "F")+("P" if flag else "N")
            counts[label]+=1
            if label.startswith("F"):
                mistakes.append([sid,scenario,label])
        tp = counts["TP"]
        scores[name] = dict(counts=counts, accuracy=(tp+counts["TN"])/len(labels),
            precision=tp/max(1,tp+counts["FP"]), recall=tp/max(1,tp+counts["FN"]),
            errors=mistakes)
    return dict(settlements=len(labels),records=result["records"],
                cleared=result["summary"]["matched"],
                missing_targets_only=sum(bool(r["issues"]) and set(r["issues"]) <= {
                    "missing_refund_target","missing_fee_target"} for r in result["rows"]),
                seconds=round(seconds,4),records_per_second=round(result["records"]/seconds),
                scores=scores)


if __name__ == "__main__":
    print(json.dumps(evaluate(),indent=2))
