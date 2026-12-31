# Ariadne · Settlement investigations

**Razorpay AI Buildathon 2026 · Track 04 · AI Finance Controller**

**[Open Ariadne](https://ariadne-settlements.onrender.com/)** · [Instant browser demo](https://snb-777.github.io/Ariadne/) · [Video transcript](TRANSCRIPT.md) · [Architecture](DEMO.md#architecture) · [Run locally](#run-locally)

## The bank gap is ₹0. Two refunds are wrong.

A shop approved ₹2,000 for one customer and ₹1,000 for another. The settlement report lists ₹1,500 for each. Both totals are ₹3,000. A bank check passes.

Ariadne compares each refund with the shop’s approval by reference. It flags **₹500 short on one record and ₹500 over on the other**, then gives the reviewer the references to check before issuing another refund. [Reproduce this case with three files](GUIDE.md#reproduce-a-hidden-refund-error).

| Synthetic run | Result | What needs attention |
|---|---|---|
| [Demo](#investigate-a-batch-in-one-minute) · 528 records | 64 of 80 settlements matched (80%) | 9 of the 16 open settlements had no bank gap |
| [Separate evaluation](#what-the-checks-caught) · 721 records | 110 of 120 classified correctly (91.7%) | 38 of 42 problems found, 4 missed, 6 false alarms |

**Try it without an account.** The Python service can take a minute to wake up. The instant demo runs the rules in your browser. Both start with synthetic data. No live Razorpay account is connected and no money moves.

[Follow the 3:53 walkthrough](DEMO.md) · [See what broke](DEMO.md#what-broke) · [Inspect the evaluation](evaluation.json) · [Import guide](GUIDE.md)

## Investigate a batch in one minute

Choose **Investigate batch → Run investigation**. Ariadne verifies the settlement records and tests possible duplicate removals on separate copies. **Review next** shows the proposed action and its evidence. **View report** opens a printable exception list with amounts, next steps and reviewer decisions. Choose **Print / Save PDF** for a finance handoff or **Download JSON** for checks, cleared IDs and history. No money moves.

| Try this | Expected result |
|---|---|
| Run the 528-row sample | 64 of 80 clear, 16 stay open, 3 verified duplicate previews |
| Choose **Try without merchant targets** | All 80 stay open. Restore the targets to see which cases can clear. |
| [Import three synthetic files](GUIDE.md#reproduce-a-hidden-refund-error) | Two ₹500 errors cancel out at the settlement level. Individual refund checks catch both. |
| Approve a plan, then rerun the same batch in this browser | The decision returns. The discrepancy remains open until the evidence changes. |

## Follow the evidence

The built-in sample opens on a different example with one refund discrepancy. The bank and gateway agree on ₹37,370.49.

![The merchant expected a ₹2,000 refund and the gateway recorded ₹1,500.](docs/refund.svg)

First visit? The sample tour opens automatically. Follow the highlighted controls through three chapters, from a refund discrepancy to the full batch report. Choose **Batch only** for the four steps from verification to report, or **Skip tour** to explore freely. Select **Guide** (the question mark on mobile) for a short walkthrough of the current tab, import and export help, or a fresh sample tour. Page guides work on imported batches too.

For a self-guided review, try these steps.

1. **Review refund** → select the amber refund comparison. The source table highlights the target and the recorded amount. The difference warrants review. It cannot establish what the customer received.
2. **Overview** → inspect the amber squares. Of 528 records grouped into 80 settlements, 64 match and 16 need review. **Nine of the 16 have a zero bank gap.** Select any square to inspect its evidence.
3. **Replay → Replay late credit → Show arrival.** A ₹41,172.76 gap disappears when the bank record becomes visible. No money moved during replay.
4. **Ariadne → Duplicate entry → Preview correction.** Excluding one candidate raises matches from 64 to 65 in the preview. Choose **Batch → Verify batch**, then exit the preview. The source stays intact.

**Connections** groups entries that reuse an identifier. A reference can belong to a legitimate split. The reviewer decides whether to investigate an allocation. **Batch → Export evidence** downloads the current report, including unresolved cases.

## What the checks caught

The **80% demo match rate** is the share of settlements with no flags. Accuracy needs known labels. A [separate generator](evaluate.py) labels 120 synthetic settlements before sending 721 records through the Python investigation endpoint.

| Review method | Caught / 42 | False alarms / 78 | Precision | Recall | Accuracy |
|---|---:|---:|---:|---:|---:|
| Nonzero bank gap | 24 | 0 | 100% | 57.1% | 85.0% |
| Ariadne rules | **38** | 6 | 86.4% | **90.5%** | 91.7% |

The extra 14 detections were eight refund and six fee differences. The recorded local run processed **721 rows in 0.1506 seconds** (4,787 rows/s), including parsing, ranking and SQLite checks. Network time is excluded. This fixed scenario mix measures synthetic behavior only.

The evaluation clears 72 cases. Another 44 trigger discrepancy checks. Four more lack refund targets and remain open. Those four still count as missed detections in the table above because the available evidence cannot establish a short refund.

| Example | What happened | Missing evidence |
|---|---|---|
| EV-001 · one of six false alarms | Two approved allocations used the same bank reference. | Split approval |
| EV-020 · one of four misses | A short refund balanced against the bank. | Merchant refund target |

[All errors and timing](evaluation.json) · [Ranking comparison](ranking.json) · [What broke during development](DEMO.md#what-broke)

## Where AI helps

- **Prioritization.** Isolation Forest ranks fee and refund ratios within the current batch. In the [first ten reviews](compare_ranking.py) on the same challenge, largest absolute bank gap found 10 discrepancies. The model found 7, including 2 fee errors with zero gap. Start with the gap queue for obvious differences. Use the anomaly view for a second pass. The model fits the batch it ranks, so this measures ordering on one batch.
- **Explaining a rank.** Expand **Why this rank?** in Cases. Ariadne holds the trained forest fixed and replaces each share separately with its batch median. If one change lowers the score clearly more than the other, that share suggests which missing approval to request first. This measures sensitivity, without establishing that a fee or refund is wrong.
- **Requesting missing evidence.** With all merchant targets withheld, 90 settlements needed targets alone. Of those, 18 had injected discrepancies. Isolation Forest surfaced six in its first ten picks, tying a simple fee-ratio deviation rule. The first document suggestion agreed with the injected error type on all six discrepancies. The other four requests were for clean cases. Random selection would average two discrepancies. This one synthetic batch shows no advantage over the simpler rule. In the Python workspace the model prioritises requests and never decides closure.
- **Investigation.** Try **Ask Ariadne** on the refund case. Local text retrieval or opt-in Gemini selects read-only checks. The browser calculates the answer from the selected evidence and highlights the relevant rows. With Gemini enabled, Google receives the question and routing instructions. Keep identifiers and private data out of questions.
- **Closure.** Python calculates in integer paise. A separate SQLite pass checks amounts, flags and row links. Model scores and generated text cannot alter a match, issue a refund or post to a ledger. Verification cannot authenticate the input.

## Run locally

From the repository root with Python 3.14, run

```sh
python -m pip install -r requirements.txt
python server.py
```

Open [localhost](http://127.0.0.1:8766/). For optional Gemini routing, use `python start_local.py` instead of `python server.py`. The key prompt is masked.

For [CSV](example.csv) or [Razorpay Settlement Recon JSON](fixtures/razorpay-docs.json), see the [input contract and limits](GUIDE.md). Use only anonymized or synthetic data. The hosted service processes up to 2,000 normalized rows. The Razorpay fixture comes from public documentation. There is no live merchant connection.

## Reproduce the results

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
