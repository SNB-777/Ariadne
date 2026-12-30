"""Compare two review orderings at a fixed budget on the synthetic challenge."""
from collections import Counter
import json

from evaluate import fixture
from server import Request, investigate_csv


def compare():
    data, labels = fixture()
    batch = investigate_csv(Request(data=data))
    rows = batch["rows"]
    ranks = batch["details"]
    assert all(ranks[r["settlement"]].get("rank") for r in rows)

    def first_ten(key):
        top = sorted(rows, key=key)[:10]
        positives = [r for r in top if labels[r["settlement"]][1]]
        return {
            "discrepancies": len(positives),
            "zero_gap_discrepancies": sum(r["gap"] == 0 for r in positives),
            "scenarios": dict(Counter(labels[r["settlement"]][0] for r in top)),
            "settlements": [r["settlement"] for r in top],
        }

    # Withhold every target before scoring. The challenge labels stay outside the engine.
    partial = "\n".join(line for line in data.splitlines() if "_due," not in line)
    other = investigate_csv(Request(data=partial))
    waiting = [r for r in other["rows"] if r["issues"] and set(r["issues"]) <= {
        "missing_fee_target", "missing_refund_target"}]
    def request_yield(key):
        selected = sorted(waiting, key=key)[:10]
        return {"discrepancies": sum(labels[r["settlement"]][1] for r in selected),
                "settlements": [r["settlement"] for r in selected]}

    from statistics import median
    def fee_ratio(row):
        t = other["details"][row["settlement"]]["totals"]
        return t.get("fee", 0) / t["payment"]
    usual = median(map(fee_ratio, waiting))
    # Check the suggested document against the synthetic injection, after ranking.
    suggested = Counter()
    for row in sorted(waiting, key=lambda r:other["details"][r["settlement"]]["rank"])[:10]:
        sid = row["settlement"]
        driver = other["details"][sid]["comparison"]["driver"]
        case, positive = labels[sid]
        required = "fee" if case == "fee_high" else "refund"
        suggested["clean" if not positive else "unclear" if not driver else
                  "right_document" if driver == required else "wrong_document"] += 1
    return {
        "missing_targets": {
            "first_document_by_anomaly":dict(suggested),
            "random_expected":10*sum(labels[r["settlement"]][1] for r in waiting)/len(waiting),
            "first_by_fee_deviation":request_yield(lambda r:-abs(fee_ratio(r)-usual)),
            "waiting_only_for_targets":len(waiting),
            "known_discrepancies":sum(labels[r["settlement"]][1] for r in waiting),
            "first_by_id":request_yield(lambda r:r["settlement"]),
            "first_by_anomaly":request_yield(lambda r:other["details"][r["settlement"]]["rank"]),
        },
        "population": len(rows),
        "budget": 10,
        "absolute_bank_gap": first_ten(lambda r: -abs(r["gap"])),
        "isolation_forest": first_ten(lambda r: ranks[r["settlement"]]["rank"]),
    }


if __name__ == "__main__":
    print(json.dumps(compare(), indent=2))
