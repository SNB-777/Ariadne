# Working with Ariadne

## Data contract

UTF-8 CSV, single-line fields, one merchant per batch. Maximum 2 MB and 10,000 rows. See example.csv. Required headers are row_id, settlement, kind, reference, paise, occurred and observed. Use ISO 8601 timestamps with timezone offsets. Each row ID must be unique. Amounts are integer paise from 0 to 100,000,000,000. References identify events within a kind and must have at most 30 uses.

Net = payment − refund − fee − tax. Gap = net − bank. The displayed absolute bank gaps sum the magnitude of each difference, including missing evidence. Optional fee_due and refund_due provide one expected total per settlement per kind, separately from the bank calculation. Provide only amounts allocated to that settlement. Multiple expectations trigger review. Always map bank references to settlement IDs before import. Net outflows require manual review. Multi-currency, bank debits and external postings are unsupported.

## Settlement trace and Razorpay files
Choose Replay → Replay late credit → Show arrival. Select Review settlement → Play trace to see the calculation. Each 4.4-second pass follows the calculation, not elapsed payment time. It stops at the gateway without bank evidence. Pause or replay at any time. Playback starts only on request.

Razorpay JSON accepts a sanitized collection from https://razorpay.com/docs/api/settlements/fetch-recon for one merchant. Supply complete settlements, not partial pages. Count checks cannot prove completeness. Supported entries are settled, unheld INR payments, refunds, transfers and adjustments. Only unambiguous UTRs can link bank credits. The adapter checks net deductions against fee and tax, rejects unsupported items, and uses settled_at as the observation proxy. It drops unused fields. Only an independent bank CSV supplies credits. CSV format (synthetic example, no quoting):

    utr,paise,occurred,observed
    utr1,87100,2019-09-12T12:00:00Z,2019-09-12T12:00:00Z

The [test collection](fixtures/razorpay-docs.json) preserves the relevant fields and values from the [public Razorpay API example](https://razorpay.com/docs/api/settlements/fetch-recon). It is documentation data, not a merchant export. The net is 97,100 minus 242,500 minus 100,296 plus 1,012 = -244,684 paise. Both versions flag this for manual review. A UTR is a reference that can connect a payout with a bank entry. A null UTR supplies no bank evidence.


## Optional Gemini question routing

Run `python start_local.py` from a terminal after installing dependencies. Enter a key privately at the masked prompt or press Enter to skip. Answer y only to send a single non-sensitive test question. A Gemini label confirms a model response. A local label means the fallback ran. Stop with Ctrl+C. The public static build does not use this service.

The Python server reads GEMINI_API_KEY from its process environment. Keep keys out of source code, chat and HTML. Use an unbilled project for zero-cost testing. Only check Ask Gemini on non-sensitive questions. The question is sent to Google with the routing instructions, never the uploaded records. A basic identifier filter is not a privacy guarantee. Gemini 3.1 Flash-Lite proposes up to three allowed checks. The app computes answers locally. Missing credentials, timeout and invalid responses revert to local retrieval. Offline HTML uses rules only.

## Hosted Python demo

[Deploy to Render](https://render.com/deploy?repo=https://github.com/SNB-777/Ariadne) uses the free web service in render.yaml. Enter GEMINI_API_KEY only in the private configuration prompt. Use an unbilled Gemini project. No key is bundled with the repository. Check /health for hosted mode and key configuration. An actual assisted question is needed to verify the API connection.

The hosted edition accepts synthetic or anonymized inputs only. Up to 2,000 normalized rows are sent to the Python server for in-memory processing. For browser-only processing use the GitHub Pages edition. Hosted Gemini routing allows four requests per rolling minute and 50 per rolling day across the single server process. Counters reset on restart. These limits are not billing controls. If unavailable, questions fall back to local retrieval. Free hosting can take about a minute to wake.
