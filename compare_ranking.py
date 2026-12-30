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

    return {
        "population": len(rows),
        "budget": 10,
        "absolute_bank_gap": first_ten(lambda r: -abs(r["gap"])),
        "isolation_forest": first_ten(lambda r: ranks[r["settlement"]]["rank"]),
    }


if __name__ == "__main__":
    print(json.dumps(compare(), indent=2))
