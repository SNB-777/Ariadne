[![Ariadne · Settlement investigations for merchants · Razorpay AI Buildathon 2026, Track 04 AI Finance Controller](docs/ariadne.svg)](https://ariadne-settlements.onrender.com/)

<p align="center">
<strong><a href="https://ariadne-settlements.onrender.com/">Open live demo ↗</a></strong>
&nbsp; · &nbsp; <a href="https://snb-777.github.io/Ariadne/">Instant browser demo</a>
&nbsp; · &nbsp; <a href="DEMO.md#architecture">Architecture</a>
&nbsp; · &nbsp; <a href="TRANSCRIPT.md">Transcript</a>
&nbsp; · &nbsp; <a href="#run-locally">Run locally</a>
</p>

A shop approves refunds of **₹2,000 and ₹1,000**. The gateway records **₹1,500 each**. The bank total matches, yet both refunds need review.

Ariadne checks settlement reports against bank credits and merchant approvals, down to each refund reference. It gives finance teams a report of unresolved cases, the evidence behind each one and what to check next. [Reproduce the two refunds](GUIDE.md#reproduce-a-hidden-refund-error).

## Investigate a batch in one minute

Open the demo and choose **Batch only** in the tour, or **Investigate batch → Run investigation → View report**. The Python service may take a minute to wake up. Both demos use synthetic data and require no sign-in or live Razorpay connection.

| Records | Settlements | Matched | Open for review |
|---:|---:|---:|---:|
| 528 | 80 | **64 (80%)** | **16**, including 9 with a ₹0 bank gap |

[![Ariadne batch overview showing settlement coverage, exceptions and duplicate previews](docs/batch.jpg)](https://ariadne-settlements.onrender.com/)

Try a **duplicate preview**. The match count rises from 64 to 65 on a copy. The original stays intact. Export the report as PDF or JSON. No money moves.

## Why did removing evidence clear seven more settlements?

I removed 80 fee targets and 80 refund targets. The first version skipped comparisons it could no longer make. That let seven more settlements pass.

![With targets removed, the old version cleared 71 of 80 settlements. The corrected version clears zero. Restoring the targets brings both back to 64.](docs/evidence.svg)

Choose **Try without merchant targets** to repeat the test. Missing targets now block clearance until evidence arrives. [Regression test](test_review.py) · [Other failures and fixes](DEMO.md#what-broke)

## What the checks caught

A [separate labelled test](evaluate.py) covers 721 synthetic records across 120 settlements. It measures detection accuracy. The 80% above measures how much of the demo batch cleared.

| Review method | Caught / 42 | False alarms / 78 | Precision | Recall | Accuracy |
|---|---:|---:|---:|---:|---:|
| Nonzero bank gap | 24 | 0 | 100% | 57.1% | 85.0% |
| Ariadne rules | **38** | 6 | 86.4% | **90.5%** | 91.7% |

Ariadne found **14 additional problems** at the cost of six false alarms. The [recorded local run](evaluation.json) processed **4,787 records/s** including parsing, ranking and SQLite checks. Network time was excluded.

<details>
<summary><strong>Which cases were missed or flagged incorrectly?</strong></summary>

The evaluation clears 72 cases. Another 44 trigger discrepancy checks. Four more lack refund targets and remain open. Those four still count as missed detections in the table above because the available evidence cannot establish a short refund.

| Example | What happened | Missing evidence |
|---|---|---|
| EV-001 · one of six false alarms | Two approved allocations used the same bank reference. | Split approval |
| EV-020 · one of four misses | A short refund balanced against the bank. | Merchant refund target |

[All errors and timing](evaluation.json) · [Ranking comparison](ranking.json) · [What broke during development](DEMO.md#what-broke)

</details>

## Where AI helps

Isolation Forest ranks requests for missing evidence. In one test it tied a simple fee rule at six problems in the first ten reviews. Optional Gemini routes questions to read-only checks. **Neither model can clear a settlement.** Python calculates in whole paise and SQLite checks the results independently.

<details>
<summary><strong>Architecture, model comparisons and limitations</strong></summary>

![Ranking experiment and data flow](docs/architecture.jpg)

[Full system diagram](DEMO.md#architecture) · [Ranking experiment](ranking.json)

- **Prioritization.** Isolation Forest ranks fee and refund ratios within the current batch. In the [first ten reviews](compare_ranking.py) on the same challenge, largest absolute bank gap found 10 discrepancies. The model found 7, including 2 fee errors with zero gap. Start with the gap queue for obvious differences. Use the anomaly view for a second pass. The model fits the batch it ranks, so this measures ordering on one batch.
- **Explaining a rank.** Expand **Why this rank?** in Cases. Ariadne holds the trained forest fixed and replaces each share separately with its batch median. If one change lowers the score clearly more than the other, that share suggests which missing approval to request first. This measures sensitivity, without establishing that a fee or refund is wrong.
- **Requesting missing evidence.** With all merchant targets withheld, 90 settlements needed targets alone. Of those, 18 had injected discrepancies. Isolation Forest surfaced six in its first ten picks, tying a simple fee-ratio deviation rule. The first document suggestion agreed with the injected error type on all six discrepancies. The other four requests were for clean cases. Random selection would average two discrepancies. This one synthetic batch shows no advantage over the simpler rule. In the Python workspace the model prioritises requests and never decides closure.
- **Investigation.** Try **Ask Ariadne** on the refund case. Local text retrieval or opt-in Gemini selects read-only checks. The browser calculates the answer from the selected evidence and highlights the relevant rows. With Gemini enabled, Google receives the question and routing instructions. Keep identifiers and private data out of questions.
- **Closure.** Python calculates in integer paise. A separate SQLite pass checks amounts, flags and row links. Model scores and generated text cannot alter a match, issue a refund or post to a ledger. Verification cannot authenticate the input.

</details>

<details>
<summary><strong>Explore the guided tour, replay and review tools</strong></summary>

The built-in sample opens on a different example with one refund discrepancy. The bank and gateway agree on ₹37,370.49.

![The merchant expected a ₹2,000 refund and the gateway recorded ₹1,500.](docs/refund.svg)

First visit? The sample tour opens automatically. Follow the highlighted controls through three chapters, from a refund discrepancy to the full batch report. Choose **Batch only** for the four steps from verification to report, or **Skip tour** to explore freely. Select **Guide** (the question mark on mobile) for a short walkthrough of the current tab, import and export help, or a fresh sample tour. Page guides work on imported batches too.

For a self-guided review, try these steps.

1. **Review refund** → select the amber refund comparison. The source table highlights the target and the recorded amount. The difference warrants review. It cannot establish what the customer received.
2. **Overview** → inspect the amber squares. Of 528 records grouped into 80 settlements, 64 match and 16 need review. **Nine of the 16 have a zero bank gap.** Select any square to inspect its evidence.
3. **Replay → Replay late credit → Show arrival.** A ₹41,172.76 gap disappears when the bank record becomes visible. No money moved during replay.
4. **Ariadne → Duplicate entry → Preview correction.** Excluding one candidate raises matches from 64 to 65 in the preview. Choose **Batch → Verify batch**, then exit the preview. The source stays intact.

**Connections** groups entries that reuse an identifier. A reference can belong to a legitimate split. The reviewer decides whether to investigate an allocation. **Batch → Export evidence** downloads the current report, including unresolved cases.

</details>

## Run locally

From the repository root with Python 3.14, run

```sh
python -m pip install -r requirements.txt
python server.py
```

Open [localhost](http://127.0.0.1:8766/). For optional Gemini routing, use `python start_local.py` instead of `python server.py`. The key prompt is masked.

For [CSV](example.csv) or [Razorpay Settlement Recon JSON](fixtures/razorpay-docs.json), see the [input contract and limits](GUIDE.md). Use only anonymized or synthetic data. The hosted service processes up to 2,000 normalized rows. The Razorpay fixture comes from public documentation. There is no live merchant connection.

<details>
<summary><strong>Reproduce the results and run the tests</strong></summary>

```sh
python -m unittest -v
python build.py
node check_ui.cjs
python check_release.py
python evaluate.py
python compare_ranking.py
```

Build before running the Node.js checks. The build generates `docs/index.html` and `../outputs/Ariadne.html`. Tests cover simulated UI flows, the Razorpay fixture, historical cutoffs, duplicate previews and agreement between the browser and Python engines. Timing varies by machine.

Optional end-to-end test with Google Chrome installed and the local server running on port 8766 in another terminal.

```sh
python -m pip install playwright
python check_browser.py
```

This runs both editions in fresh Chrome contexts, including narrow screens, guide navigation, saved decisions, a missing-evidence batch, report export and the three synthetic import files.

</details>
