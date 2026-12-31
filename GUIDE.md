# Working with Ariadne

## First visit

The automatic sample tour has three chapters. **Refund check** compares the two source records and lets you edit a suggested question. **Trace evidence** opens the matrix, connections and a late bank credit. **Batch report** verifies the latest records and opens a printable report. The walkthrough never approves a decision, imports files or enables Gemini automatically.

Click the highlighted controls directly or use the guide buttons. Choose **Batch only** on the first step to jump straight to verification and reporting.

Choose **Skip tour** or press Escape to leave. Return using **Guide → Full sample tour** on the sample, or **Guide → Guide me on this page** for the current tab. On a small screen select the question mark. The first-visit flag is stored in this browser. If storage is blocked, a reload can show the tour again. For imported records, use the page guides to keep your batch in place.

## Data contract

UTF-8 CSV, single-line fields, one merchant per batch. Maximum 2 MB and 10,000 rows. See example.csv. Required headers are row_id, settlement, kind, reference, paise, occurred and observed. Use ISO 8601 timestamps with timezone offsets. Each row ID must be unique. Amounts are integer paise from 0 to 100,000,000,000. References identify events within a kind and must have at most 30 uses.

Net = payment + incoming adjustments − refund − fee − tax − transfer − outgoing adjustments. Gap = net − bank. The displayed absolute bank gaps sum the magnitude of each difference, including missing evidence. A bank match can be calculated without merchant targets. To clear a settlement, supply one fee_due and one refund_due per settlement, including explicit zeroes. Multiple refunds require refund_item_due approvals using the same references as the individual refund rows. An unmatched reference blocks clearance. Provide only amounts allocated to that settlement. Multiple expectations trigger review. Always map bank references to settlement IDs before import. Net outflows require manual review. Multi-currency, bank debits and external postings are unsupported.

## Settlement trace and Razorpay files
Choose Replay → Replay late credit → Show arrival. Select Review settlement → Play trace to see the calculation. Each 4.4-second pass follows the calculation, not elapsed payment time. It stops at the gateway without bank evidence. Pause or replay at any time. Playback starts only on request.

Razorpay JSON accepts a sanitized collection from https://razorpay.com/docs/api/settlements/fetch-recon for one merchant. Supply complete settlements, not partial pages. Count checks cannot prove completeness. Supported entries are settled, unheld INR payments, refunds, transfers and adjustments. Only unambiguous UTRs can link bank credits. The adapter checks net deductions against fee and tax, rejects unsupported items, and uses settled_at as the observation proxy. It drops unused fields. Only an independent bank CSV supplies credits. CSV format (synthetic example, no quoting):

    utr,paise,occurred,observed
    utr1,87100,2019-09-12T12:00:00Z,2019-09-12T12:00:00Z

### Reproduce a hidden refund error

Load [gateway JSON](fixtures/crossed.json), [bank credits](fixtures/bank.csv) and [merchant targets](fixtures/targets.csv) together in **Batch → Razorpay JSON**. These are synthetic examples. Confirm the example includes all pages. Two refunds of ₹1,500 add up to the approved ₹3,000 but differ from the individual approvals by ₹500 each. Select the case to see both comparisons. Omit the third file to see which checks lack evidence.

The third file uses `settlement,kind,reference,paise,observed`. The time is when the approval became available. Use one row for each settlement total and one per refund ID for multiple refunds. A matching count cannot prove a collection is complete. The checkbox records the user's assertion in the import flow only.

### Review decisions

Run **Overview → Run investigation** on the latest batch. The controller rechecks the report, tests up to five individual duplicate candidates on separate copies, and clears only unflagged settlements. A preview cannot change the source. **Approve plan** records agreement with the next step. **Mark for escalation** records a local decision. Neither sends a message or edits a ledger. Reimport corrected evidence and run again for a new result.

The browser stores action types, row positions and timestamps under a fingerprint of the import and settlement order. Reinvestigate the identical batch in the same browser to restore the log. Private mode, clearing storage, another device or a changed file can remove that continuity. Use **View report → Download JSON** for a portable record. **Print / Save PDF** opens the browser print dialog. Choose Save as PDF to keep the readable exception list. Both exports include identifiers. Review them before sharing.

The report shows the match rate for this batch, along with reconciliation time and throughput. Reconciliation timing covers processing inside the engine and excludes network time. The investigation duration covers a separate recheck and candidate previews. The synthetic challenge in the README measures accuracy against known labels. Browser history is editable and does not authenticate reviewers.

The [test collection](fixtures/razorpay-docs.json) preserves the relevant fields and values from the [public Razorpay API example](https://razorpay.com/docs/api/settlements/fetch-recon). It is documentation data, not a merchant export. The net is 97,100 minus 242,500 minus 100,296 plus 1,012 = -244,684 paise. Both versions flag this for manual review. A UTR is a reference that can connect a payout with a bank entry. A null UTR supplies no bank evidence.


## Optional Gemini question routing

Run `python start_local.py` from a terminal after installing dependencies. Enter a key privately at the masked prompt or press Enter to skip. Answer y only to send a single non-sensitive test question. A Gemini label confirms a model response. A local label means the fallback ran. Stop with Ctrl+C. The public static build does not use this service.

The Python server reads GEMINI_API_KEY from its process environment. Keep keys out of source code, chat and HTML. Use an unbilled project for zero-cost testing. Only check Ask Gemini on non-sensitive questions. The question is sent to Google with the routing instructions, never the uploaded records. A basic identifier filter is not a privacy guarantee. Gemini 3.1 Flash-Lite proposes up to three allowed checks. The app computes answers locally. Missing credentials, timeout and invalid responses revert to local retrieval. Offline HTML uses rules only.

## Hosted Python demo

[Deploy to Render](https://render.com/deploy?repo=https://github.com/SNB-777/Ariadne) uses the free web service in render.yaml. Enter GEMINI_API_KEY only in the private configuration prompt. Use an unbilled Gemini project. No key is bundled with the repository. Check /health for hosted mode and key configuration. An actual assisted question is needed to verify the API connection.

The hosted edition accepts synthetic or anonymized inputs only. Up to 2,000 normalized rows are sent to the Python server for in-memory processing. For browser-only processing use the GitHub Pages edition. Hosted Gemini routing allows four requests per rolling minute and 50 per rolling day across the single server process. Counters reset on restart. These limits are not billing controls. If unavailable, questions fall back to local retrieval. Free hosting can take about a minute to wake.
