# Ariadne · Five-minute walkthrough

Use the synthetic sample. Keep the browser at a readable zoom. For the anomaly plot, run the Python edition. The standalone edition uses browser checks only.

| Time | On screen | Point to make |
| --- | --- | --- |
| 0:00–0:40 | Hidden refund → Review refund | “The gateway and bank agree on ₹37,370.49. Why is this still in review?” Show the merchant target of ₹2,000 beside the recorded ₹1,500. This difference warrants investigation. It cannot prove the customer was underpaid. |
| 0:40–1:15 | Select the refund comparison and inspect highlighted source rows | Show where the figures come from. Nine of the 16 cases requiring review have a zero bank gap. The 80% match rate describes this batch only. |
| 1:15–2:00 | Replay → Replay late credit → Show arrival | Pause at the missing bank record. The bank column says Awaiting. Advance one observation to see ₹41,172.76 arrive. The same settlement now matches. No cash was recovered by clicking. |
| 2:00–2:45 | Latest → Connections, then Ariadne → Duplicate entry → Preview correction | Follow the shared reference to its peer. Explain why a shared reference alone cannot authorize a deletion. In SET-8131 preview excluding the repeated payment. Matches rise from 64 to 65. Verify, then exit preview. |
| 2:45–3:35 | Batch → Commands → Anomaly plot in Python, then ask “Which references repeat?” | Isolation Forest ranks unusual fee and refund shares. Text retrieval chooses a check. Neither decides a monetary amount. Show the rule result and evidence. Only demonstrate Gemini if configured and tested. |
| 3:35–4:30 | Open the README evaluation table and evaluation.json | Distinguish the 120-case challenge from the 80-case demo. Compare 38 detections against 24. Show a false alarm and a miss. Explain what information was missing. |
| 4:30–5:00 | Batch → Verify batch and Batch → Export evidence | Show the verification scope and saved evidence. Close with the limitation that the app cannot authenticate an upstream file or infer a missing approval. |

## Architecture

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

## What broke

Removing merchant targets from the demo used to raise the match count from 64 to 71. Missing evidence now blocks clearance. Two recorded refunds of ₹1,500 also used to pass against approvals of ₹2,000 and ₹1,000. The new import joins each approval by refund reference and independently checks it in SQLite. The [regression tests](test_review.py) exercise both failures.

Gemini once returned `refund`, `gap` and `risk` for a question about a refund target. All three were allowed. Schema validation alone could not determine relevance. The browser now intersects the proposed checks with topics named in the question and retains the first suggestion for implicit questions. [Regression checks](check_ui.cjs) cover the original reply and questions with multiple topics. Amounts always come from the evidence. This filter can still miss paraphrases.

Our first animation test reported that the trace restarted after reaching the bank. The test harness kept calling a stale frame callback after the animation stopped requesting frames. We made the harness consume each callback once and require a new request for the next frame. We also checked pause, resume and reduced motion. In Brave we then spotted a separate usability problem. The first screen showed a zero bank gap while the ₹500 discrepancy was below the fold. The case header now exposes the discrepancy immediately.
