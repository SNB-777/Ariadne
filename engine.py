"""Local settlement investigation. One merchant, INR paise, timezone-aware dates."""
import csv
from collections import defaultdict
from dataclasses import dataclass, asdict
from datetime import datetime
import argparse
import json

SIGNS = {"payment": 1, "refund": -1, "fee": -1, "tax": -1, "bank": 0}
# Optional merchant-side totals are independent assertions, never cash flows.
SIGNS.update(refund_item_due=0, fee_due=0, refund_due=0, transfer=-1, adjustment_credit=1, adjustment_debit=-1)

def instant(value):
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        raise ValueError("Timestamp needs a timezone")
    return dt

@dataclass(frozen=True)
class Event:
    row_id: str
    settlement: str
    kind: str
    reference: str
    paise: int
    occurred: str
    observed: str

    def __post_init__(self):
        if not all([self.row_id, self.settlement, self.reference]) or self.kind not in SIGNS:
            raise ValueError("Missing identifier or unsupported event")
        if type(self.paise) is not int or not 0 <= self.paise <= 100_000_000_000:
            raise ValueError("Use nonnegative integer paise")
        if instant(self.observed) < instant(self.occurred):
            raise ValueError("Observation precedes event")

def read_csv(stream):
    reader = csv.DictReader(stream, strict=True)
    required = set(Event.__annotations__)
    if set(reader.fieldnames or []) != required or len(reader.fieldnames) != len(required):
        raise ValueError("Expected headers: " + ",".join(Event.__annotations__))
    rows = []
    for line, raw in enumerate(reader, 2):
        try:
            if None in raw or None in raw.values():
                raise ValueError("Incorrect column count")
            values = {k: v.strip() for k, v in raw.items()}
            if not values["paise"].isascii() or not values["paise"].isdigit():
                raise ValueError("Paise must be unsigned decimal digits")
            if any(len(v) > 120 for v in values.values()):
                raise ValueError("Field exceeds 120 characters")
            values["paise"] = int(values["paise"])
            rows.append(Event(**values))
        except ValueError as exc:
            raise ValueError(f"Line {line}: {exc}") from exc
    return rows

def investigate(events, as_of=None):
    """Build a settlement -> row -> source reference graph at the knowledge cutoff."""
    cutoff = instant(as_of) if as_of else None
    batches, refs, ids = defaultdict(list), defaultdict(list), set()
    for e in events:
        if cutoff and instant(e.observed) > cutoff:
            continue
        if e.row_id in ids:
            raise ValueError("Repeated row_id: " + e.row_id)
        ids.add(e.row_id)
        batches[e.settlement].append(e)
        refs[e.kind, e.reference].append(e)

    results = []
    for sid, rows in sorted(batches.items()):
        issues, evidence = set(), []
        expected = credited = 0
        for e in rows:
            linked = refs[e.kind, e.reference]
            if len(linked) > 1:
                issues.add("reused_reference")
            evidence.append({**asdict(e), "also_linked": [x.row_id for x in linked if x != e]})
            expected += SIGNS[e.kind] * e.paise
            if e.kind == "bank":
                credited += e.paise
        if expected < 0:
            issues.add("negative_net")
        elif not any(e.kind == "bank" for e in rows):
            issues.add("awaiting_bank_evidence")
        if not any(SIGNS[e.kind] for e in rows):
            issues.add("missing_gateway_evidence")
        if expected != credited and not issues.intersection({
            "negative_net", "awaiting_bank_evidence", "missing_gateway_evidence"
        }):
            issues.add("amount_mismatch")
        for kind in ("fee", "refund"):
            due = [e.paise for e in rows if e.kind == kind + "_due"]
            if len(due) > 1:
                issues.add("conflicting_" + kind + "_totals")
            elif due and due[0] != sum(e.paise for e in rows if e.kind == kind):
                issues.add(kind + "_variance")
        # A bank match does not establish what the merchant authorised.
        if "missing_gateway_evidence" not in issues:
            for kind in ("fee", "refund"):
                if not any(e.kind == kind + "_due" for e in rows):
                    issues.add("missing_" + kind + "_target")
        refunds = [e for e in rows if e.kind == "refund"]
        approvals = [e for e in rows if e.kind == "refund_item_due"]
        if approvals or len(refunds) > 1:
            actual = {e.reference: e.paise for e in refunds}
            authorised = {e.reference: e.paise for e in approvals}
            if actual.keys() != authorised.keys():
                issues.add("incomplete_refund_links")
            if (len(actual) == len(refunds) and len(authorised) == len(approvals)
                    and any(actual[k] != authorised[k] for k in actual.keys() & authorised.keys())):
                issues.add("refund_item_variance")
        results.append(dict(settlement=sid, expected=expected, credited=credited,
                            gap=expected-credited, issues=sorted(issues), evidence=evidence))
    return results

def preview_duplicate(events, row_id):
    """Exclude only an exact reimport in a fresh calculation. No source mutation."""
    target = next((e for e in events if e.row_id == row_id), None)
    if target is None or not any(e.row_id != row_id and
        (e.settlement,e.kind,e.reference,e.paise,instant(e.occurred)) ==
        (target.settlement,target.kind,target.reference,target.paise,instant(target.occurred))
        for e in events):
        raise ValueError("No exact duplicate evidence")
    return {"before": investigate(events),
            "after": investigate([e for e in events if e.row_id != row_id])}

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("csv")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--as-of")
    mode.add_argument("--preview-exclude")
    args = parser.parse_args()
    with open(args.csv, encoding="utf-8-sig", newline="") as stream:
        events = read_csv(stream)
    report = (preview_duplicate(events, args.preview_exclude) if args.preview_exclude
              else investigate(events, args.as_of))
    print(json.dumps(report, indent=2))
