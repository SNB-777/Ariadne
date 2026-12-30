"""Build incident groups from shared references and surface testable explanations."""
from collections import Counter, defaultdict
from functools import lru_cache
from time import perf_counter
from statistics import median
from sklearn.ensemble import IsolationForest
from engine import investigate, instant, preview_duplicate
from verify import verify

def summarize(rows):
    return dict(total=len(rows), matched=sum(not r["issues"] for r in rows),
                absolute_gap=sum(abs(r["gap"]) for r in rows),
                net=sum(r["gap"] for r in rows),
                exceptions=dict(Counter(k for r in rows for k in r["issues"])))

def explain(row):
    items = row["evidence"]
    totals = Counter()
    seen = set()
    candidates = []
    for e in sorted(items,key=lambda x: instant(x["observed"])):
        totals[e["kind"]] += e["paise"]
        key = e["kind"],e["reference"],e["paise"],instant(e["occurred"])
        if key in seen:
            candidates.append(e["row_id"])
        seen.add(key)
    facts = []
    if "reused_reference" in row["issues"]:
        facts.append("Identical event details appear more than once. Check the import history before excluding a copy."
                     if candidates else "A source reference is shared. Confirm its allocation before closing either entry.")
    if "negative_net" in row["issues"]:
        facts.append("Net outflow. Check the complete settlement and any offsets manually. Do not expect a bank credit.")
    if "awaiting_bank_evidence" in row["issues"]:
        facts.append("No linked credit was observed by this cutoff. Request a bank statement or later export. A delay is possible.")
    if "missing_gateway_evidence" in row["issues"]:
        facts.append("Gateway movements are absent. Retrieve the corresponding settlement report.")
    if "amount_mismatch" in row["issues"]:
        facts.append("Recorded movements do not explain the bank credit. Check adjustments and the transfer reference.")
    for kind in ("refund","fee"):
        if kind+"_variance" in row["issues"]:
            facts.append(f"The recorded {kind} differs from the merchant total. Compare the source {kind} lines with the approved amount.")
        if "conflicting_"+kind+"_totals" in row["issues"]:
            facts.append(f"Multiple {kind} expectations exist. Confirm the authoritative total.")
        if "missing_"+kind+"_target" in row["issues"]:
            facts.append(f"Request the merchant's {kind} total, including an explicit zero if none was approved.")
    if "incomplete_refund_links" in row["issues"]:
        facts.append("Request one approval per refund reference. Equal totals can hide offsetting errors.")
    if "refund_item_variance" in row["issues"]:
        facts.append("Individual refunds differ from their approvals. Inspect the amounts by reference.")
    return dict(totals=dict(totals), candidates=candidates, notes=facts or [
        "Recorded amounts agree. This check only covers evidence supplied by the merchant."])

def components(rows):
    # Undirected graph: settlements are adjacent if an event reference is shared.
    owner = {e["row_id"]: r["settlement"] for r in rows for e in r["evidence"]}
    edges = defaultdict(set)
    for r in rows:
        for e in r["evidence"]:
            edges[r["settlement"]].update(owner[i] for i in e["also_linked"])
    groups = {}
    for sid in edges:
        if sid in groups:
            continue
        visited, stack = set(), [sid]
        while stack:
            cur = stack.pop()
            if cur not in visited:
                visited.add(cur)
                stack.extend(edges[cur]-visited)
        group = sorted(visited)
        for member in visited:
            groups[member] = group
    return groups

@lru_cache(maxsize=8)
def outliers(features):
    # Ranking only. Never an input into financial verification or match decisions.
    if len(features) < 30 or len(set(features)) < 3:
        return []
    model = IsolationForest(n_estimators=64,random_state=42).fit(features)
    # Hold one share at the batch median, keeping the other share fixed.
    # Score all probes with the SAME forest. These are sensitivity checks only.
    fee, refund = map(median, zip(*features))
    probes = [pair for f, r in features for pair in ((f,r),(fee,r),(f,refund))]
    scores = -model.score_samples(probes)
    results = []
    for i, pair in enumerate(features):
        score, fee_probe, refund_probe = map(float,scores[3*i:3*i+3])
        changes = [score-fee_probe, score-refund_probe]
        best = int(changes[1] > changes[0])
        context = dict(shares=pair, medians=(fee,refund), drops=[round(x,4) for x in changes],
                       driver=("fee","refund")[best] if max(changes) >= .01 and
                       abs(changes[0]-changes[1]) >= .005 else None, population=len(features))
        results.append((score,context))
    return results

def report(events,as_of=None,exclude=None):
    started = perf_counter()
    visible = [e for e in events if not as_of or instant(e.observed)<=instant(as_of)]
    before = None
    if exclude:
        change = preview_duplicate(visible,exclude)
        before = summarize(change["before"])
        visible = [e for e in visible if e.row_id!=exclude]
        rows = change["after"]
    else:
        rows = investigate(visible)
    if not verify(visible,rows):
        raise RuntimeError("Independent verification failed")
    graph = components(rows)
    details = {r["settlement"]:dict(explain(r),group=graph[r["settlement"]]) for r in rows}
    features = []
    sids = []
    for sid, d in details.items():
        t = d["totals"]
        gross = t.get("payment",0)
        if gross:
            features.append((t.get("fee",0)/gross,t.get("refund",0)/gross))
            sids.append(sid)
    scores = outliers(tuple(features))
    ranking = sorted(zip(sids,scores),key=lambda x:-x[1][0])
    for i,(sid,(score,context)) in enumerate(ranking,1):
        details[sid].update(rank=i,score=round(score,4),comparison=context)
    return dict(summary=summarize(rows),rows=rows,details=details,prior=before,
                cutoff=as_of,excluded=exclude,records=len(visible),verified=True,
                milliseconds=round(1000*(perf_counter()-started),2))
