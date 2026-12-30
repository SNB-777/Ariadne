# Ariadne · Settlement review

**A bank match can hide a refund discrepancy.** Open [the standalone app](docs/index.html) locally and choose **Review refund**. The gateway and bank agree, but the merchant expected another ₹500 in refunds.

[Five-minute walkthrough and architecture](DEMO.md) · [Evaluation results](evaluation.json) · [Razorpay example](fixtures/razorpay-docs.json)

On a separate synthetic challenge, the review rules caught 38 of 42 discrepancies with six false alarms. Checking bank gaps alone caught 24. These results measure the review rules. Machine learning prioritizes cases without changing the decision.

Two ways to investigate a batch without live keys or money movement.

**Local application** · Tested with Python 3.14. Run from this directory.

    python -m pip install -r requirements.txt
    python server.py

Open http://127.0.0.1:8766/ in a browser. The server processes requests in memory. Use sanitized records only. Do not expose this development server to the internet.

**Standalone edition** · Run `python build.py` to produce `../outputs/Ariadne.html`. Open that file directly in a modern browser. It includes the synthetic CSV and runs entirely in the browser. No server, fonts, analytics or external libraries. It uses rules for questions and a second arithmetic pass for totals. Only the Python app includes the anomaly model, text retrieval and separate SQL verification of individual evidence records.

## Try the investigation

1. Load the synthetic sample. Its 80 settlements include 16 review cases. Filter by refund variance and open SET-8121. Its bank gap is zero but the merchant expected ₹2,000 and recorded ₹1,500. This is a review flag, not proof of a customer loss.
2. Find SET-8131. Preview excluding a second payment entry with identical event details. The sample matched count rises from 64 to 65. Verify the batch and exit preview. No changes are written to source data.
3. Select SET-8155 and inspect SET-8156 via the shared bank reference. The shared reference alone cannot establish a duplicate credit.
4. Move the observation cutoff earlier. Only evidence known by that timestamp contributes to the view. Missing credits can be legitimate delays. Clicking Latest restores the full batch.
5. Export the JSON to inspect the exact rows, amounts, cutoff and proposal. Keep exported files private. The verification button checks the active view against the supplied CSV, not a signed original file.

## Data contract

UTF-8 CSV, single-line fields, one merchant per batch. Maximum 2 MB and 10,000 rows. See example.csv. Required headers are row_id, settlement, kind, reference, paise, occurred and observed. Use ISO 8601 timestamps with timezone offsets. Each row ID must be unique. Amounts are integer paise from 0 to 100,000,000,000. References identify events within a kind and must have at most 30 uses.

Net = payment − refund − fee − tax. Gap = net − bank. The displayed absolute bank gaps sum the magnitude of each difference, including missing evidence. Optional fee_due and refund_due provide one expected total per settlement per kind, separately from the bank calculation. Provide only amounts allocated to that settlement. Multiple expectations trigger review. Always map bank references to settlement IDs before import. Net outflows require manual review. Multi-currency, bank debits and external postings are unsupported.

## How decisions work

A shared-reference graph connects settlements. Deterministic rules flag missing records, repeated references, amount mismatches and merchant expectation disagreements. No flags means matched within the supplied evidence. On the Python server, a separate SQLite calculation checks totals, flags, links and rows. Isolation Forest ranks unusual fee and refund ratios with 30 or more paid groups and at least three distinct ratio pairs. This can highlight an entry outside the exception queue. Anomaly rank does not establish cause or influence closure. Local TF-IDF phrase retrieval routes short questions to read-only calculations. No hosted AI or Razorpay account is connected.

## Reproduce

    python -m unittest -v
    python build.py
    python check_release.py

The last check also needs Node.js. It compares standalone calculations to in-process API responses including a historical cutoff and preview. It does not test browser rendering. sample.py regenerates example.csv with a fixed seed. synthetic.csv is a separate 60-settlement test fixture. Neither dataset measures accuracy on real merchants.

For command line checks use `python engine.py example.csv`, optionally with `--as-of 2026-12-07T17:00:00+05:30` or `--preview-exclude evt-839813560966`.

## Guided workspace
Open the sample to compare merchant targets with gateway events. Use the opening story to inspect a refund, preview a duplicate or follow linked credits. Overview opens the batch and its filters. Cases shows the queue, evidence and questions. Connections groups repeated identifiers. Replay shows evidence at the selected cutoff. Import files or export evidence from **Batch**. The sample stories disappear on import. **Replay late credit** jumps to the last observation before the bank record, then Show arrival advances one observation. Amber ticks indicate records observed after occurrence. Click the gap bar for a breakdown. The session log records batch calculations and verification actions in memory only. **Batch → Commands** lists shortcuts including A for the Python anomaly plot and L for the log.

Run `node check_ui.cjs` after building for guided-flow checks with a simulated DOM. These checks do not validate rendered layout.

## Settlement trace and Razorpay files
Choose Late credit in the sample, replay the trace, then choose Show arrival. Each 4.4-second pass follows the calculation, not elapsed payment time. It stops at the gateway without bank evidence. Pause or replay at any time. Reduced-motion preferences disable automatic playback.

Razorpay JSON accepts a sanitized collection from https://razorpay.com/docs/api/settlements/fetch-recon for one merchant. Supply complete settlements, not partial pages. Count checks cannot prove completeness. Supported entries are settled, unheld INR payments, refunds, transfers and adjustments. Only unambiguous UTRs can link bank credits. The adapter checks net deductions against fee and tax, rejects unsupported items, and uses settled_at as the observation proxy. It drops unused fields. Only an independent bank CSV supplies credits. CSV format (synthetic example, no quoting):

    utr,paise,occurred,observed
    utr1,87100,2019-09-12T12:00:00Z,2019-09-12T12:00:00Z

The [test collection](fixtures/razorpay-docs.json) preserves the relevant fields and values from the [public Razorpay API example](https://razorpay.com/docs/api/settlements/fetch-recon). It is documentation data, not a merchant export. The net is 97,100 minus 242,500 minus 100,296 plus 1,012 = -244,684 paise. Both versions flag this for manual review. A UTR is a reference that can connect a payout with a bank entry. A null UTR supplies no bank evidence.

## Optional Gemini question routing

Run `python start_local.py` from a terminal after installing dependencies. Enter a key privately at the masked prompt or press Enter to skip. Answer y only to send a single non-sensitive test question. A Gemini label confirms a model response. A local label means the fallback ran. Stop with Ctrl+C. The public static build does not use this service.

The Python server reads GEMINI_API_KEY from its process environment. Keep keys out of source code, chat and HTML. Use an unbilled project for zero-cost testing. Only check Ask Gemini on non-sensitive questions. The question is sent to Google with the routing instructions, never the uploaded records. A basic identifier filter is not a privacy guarantee. Gemini 3.1 Flash-Lite proposes up to three allowed checks. The app computes answers locally. Missing credentials, timeout and invalid responses revert to local retrieval. Offline HTML uses rules only.

## Reproducible challenge set
Run `python evaluate.py` to score a separate synthetic batch through the Python investigation endpoint. The generator labels each scenario before calling the engine. It does not reuse the demo data or read the engine output to create labels. There are 721 records across 120 settlements. The positive class is an injected discrepancy. A review flag is a positive prediction. This evaluates the whole rule-based review decision, not Isolation Forest ranking or Gemini. Throughput is timed locally including CSV parsing, scoring and SQL verification, excluding network transport.

| Decision | Caught / 42 | False alarms / 78 | Precision | Recall | Accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| Nonzero bank gap | 24 | 0 | 100% | 57.1% | 85.0% |
| Ariadne review flags | 38 | 6 | 86.4% | 90.5% | 91.7% |

The 14 additional detections were 8 refund and 6 fee differences where the bank agreed with the gateway. Six approved split allocations shared a bank reference and triggered review. Four short refunds omitted the merchant target, leaving no evidence of the expected amount. These are deliberate blind spots. The JSON output identifies every mistake. The sample mix is designed to test these cases and does not estimate merchant prevalence or real-world accuracy. The UI match rate measures the share left unflagged in the current batch.

## Hosted Python demo

[Deploy to Render](https://render.com/deploy?repo=https://github.com/SNB-777/Ariadne) uses the free web service in render.yaml. Enter GEMINI_API_KEY only in the private configuration prompt. Use an unbilled Gemini project. No key is bundled with the repository. Check /health for hosted mode and key configuration. An actual assisted question is needed to verify the API connection.

The hosted edition accepts synthetic or anonymized inputs only. Up to 2,000 normalized rows are sent to the Python server for in-memory processing. For browser-only processing use the GitHub Pages edition. Hosted Gemini routing allows four requests per rolling minute and 50 per rolling day across the single server process. Counters reset on restart. These limits are not billing controls. If unavailable, questions fall back to local retrieval. Free hosting can take about a minute to wake.
