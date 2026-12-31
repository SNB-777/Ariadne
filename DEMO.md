# Ariadne · Follow the demo

[Read the full transcript](TRANSCRIPT.md) · [Open the Python workspace](https://ariadne-settlements.onrender.com/) · [View the source files](fixtures/)

The 3:53 video uses three synthetic datasets. The shop example demonstrates a single settlement. The built-in batch shows the review workflow. A separate labelled batch measures accuracy.

| Time | Scene | Reproduce or inspect |
|---|---|---|
| 0:00 | A customer reports ₹500 extra | Compare two approvals totalling ₹3,000 with two recorded refunds of ₹1,500. |
| 0:24 | Why the totals hide the error | [Survey source and context](TRANSCRIPT.md#source-notes) |
| 0:57 | Check the two refund references | Skip the guided tour. Under **Batch → Razorpay JSON**, [import all three files](GUIDE.md#reproduce-a-hidden-refund-error). Run the investigation and open **View report**. Compare the two rows under **Refunds by reference**. |
| 1:35 | Review 528 records | Choose **Batch → Sample batch**. Run the investigation. Inspect the nine amber cases and preview a possible duplicate on a copy. Exit the preview before exporting the original report. |
| 2:13 | How Ariadne decides | [Follow the evidence through the system](#architecture) and [inspect the ranking comparison](ranking.json). |
| 2:48 | Reproduce the missing evidence bug | On the sample overview choose **Try without merchant targets**. Zero settlements clear. Restore the targets and 64 clear again. [Read the regression test](test_review.py). |
| 3:12 | Check the separate evaluation | Compare the [counts and errors](evaluation.json) with the [bank-gap baseline](README.md#what-the-checks-caught). |
| 3:42 | Back to the shop | Check both refund references with the provider. The report alone cannot prove what either customer received. |

## Architecture

![Ariadne routes source records through Python and SQLite. Isolation Forest prioritises reviews. In the missing-target experiment it tied the simple fee rule at six relevant cases in the first ten.](docs/architecture.jpg)

Python reconciles integer paise and SQLite independently checks the evidence. Isolation Forest ranks cases. Optional Gemini routes questions to read-only checks. Only the rules can clear a settlement.

<details>
<summary>Trace the full data flow</summary>

```mermaid
flowchart TD
  A[CSV] --> D[Validated event rows]
  B[Razorpay recon JSON] --> C[Browser adapter]
  E[Bank credits] --> C
  P[Merchant totals and refund approvals] --> C
  C --> D
  D --> F[Observation cutoff and preview]
  F --> G[Integer reconciliation and reference links]
  F --> H[Independent SQL or browser checks]
  G --> I[Case workspace]
  H --> I
  G --> J[Python anomaly ranking]
  J --> I
  K[Question] --> L[Local routing or opt-in Gemini]
  L --> M[Allowlisted read-only checks]
  M --> I
  I --> N[Batch investigation and duplicate previews]
  N --> Q[Cleared cases or open exceptions]
  Q --> R[Reviewer decisions and report]
```

</details>

## What broke

Removing merchant targets from the demo used to raise the match count from 64 to 71. Missing evidence now blocks clearance. Two recorded refunds of ₹1,500 also used to pass against approvals of ₹2,000 and ₹1,000. The new import joins each approval by refund reference and independently checks it in SQLite. The [regression tests](test_review.py) exercise both failures.

Gemini once returned `refund`, `gap` and `risk` for a question about a refund target. All three were allowed. Schema validation alone could not determine relevance. The browser now intersects the proposed checks with topics named in the question and retains the first suggestion for implicit questions. [Regression checks](check_ui.cjs) cover the original reply and questions with multiple topics. Amounts always come from the evidence. This filter can still miss paraphrases.

Our first animation test reported that the trace restarted after reaching the bank. The test harness kept calling a stale frame callback after the animation stopped requesting frames. We made the harness consume each callback once and require a new request for the next frame. We also checked pause, resume and reduced motion. In Brave we then spotted a separate usability problem. The first screen showed a zero bank gap while the ₹500 discrepancy was below the fold. The case header now exposes the discrepancy immediately.
