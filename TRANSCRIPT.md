# Ariadne | Video transcript

Shrey Brahmbhatt · Razorpay AI Buildathon · Track 04 · AI Finance Controller

[Try the demo](https://ariadne-settlements.onrender.com/) · [Source and data](https://github.com/SNB-777/Ariadne)

## 00:00 — The ₹500 message

“Hey, I think you refunded me ₹500 extra.” Imagine you’re Aarav. You run a clothing store, and that message lands just as you’re closing up. You approved two refunds.

Two thousand rupees and one thousand.

The total on your dashboard? Three thousand. Exactly right.

Then you open the individual records.

Fifteen hundred. Fifteen hundred. Who’s gonna tell the other customer?

## 00:24 — Why I built Ariadne

I’m Shrey Brahmbhatt. I built Ariadne for Razorpay’s AI Finance Controller track. Here it is catching both discrepancies, even though the totals match. In a Zoho Payments survey of over 700 Indian businesses, one in five reported spending three to six hours a day on reconciliation. Razorpay already lists individual refunds. You can compare them with your approvals in Excel, or configure matching rules in a platform like Oracle.

I wanted a merchant to bring three files and get a list of cases worth investigating.

## 00:57 — Two errors that cancel out

Let’s try it with Aarav’s shop. This is a fictional story, and you can reproduce it with the synthetic files in my repository. Here’s the settlement report in Razorpay’s format. Here’s what reached the shop’s bank account.

And here’s the file that changes the answer.

It tells us what Aarav approved for each refund. Watch what happens when I import all three. The bank gap is zero.

But follow this refund ID.

The recorded amount is ₹500 below approval. The other is ₹500 above. Aarav now has both references to check with his payment provider before issuing another refund.

## 01:35 — Investigating 528 records

How often would a bank check miss something? In this larger sample, nine of the sixteen open settlements have no bank gap at all. I’ll run the investigation on all 528 records. They cover 80 settlements.

64 match.

That’s an 80% match rate. Here’s one that looks like a duplicate. Ariadne tests what would happen if we removed the entry from a copy.

The numbers balance. That gives the reviewer a lead. The original stays untouched.

Finally, Ariadne generates a downloadable report containing the unresolved exceptions, supporting evidence and recommended next steps.

## 02:13 — Architecture and AI decisions

I built the service in Python with FastAPI. It calculates in whole paise to avoid rounding errors, then uses SQLite to independently check the totals and evidence links. When approvals are missing, I use Isolation Forest to rank unusual fee and refund patterns without needing labelled training data. In one test, it tied a simple fee rule. Both found six problem cases in their first ten picks.

So it helps order the queue.

It can’t clear a settlement. Gemini can optionally choose which checks to run for a question.

The app does the maths.

## 02:48 — The missing evidence bug

Here’s the bug that worried me most. I took away all 80 fee targets and 80 refund targets. My first version cleared seven more settlements. I’d accidentally made it easier to pass a check by leaving out the evidence.

I changed the rule and added a regression test.

Let’s try that same experiment now. Zero cleared. Restore the records, and we’re back to 64.

## 03:12 — Accuracy and limitations

I tested the rules separately on 721 records covering 120 settlements. Of 42 problem settlements, checking bank gaps alone caught 24, with zero false alarms.

Ariadne caught 38 and missed four.

It also flagged six of the 78 clean settlements. That’s 91.7% accuracy. These are synthetic tests.

Next, I’d validate the exceptions with merchants before building a live Razorpay connection.

## 03:42 — Back at the shop

Back at Aarav’s shop, only one customer wrote in. When he opens the report, he has two refunds to follow up on.

---

## Source notes

Aarav is fictional. The demo and separate labelled evaluation both use synthetic data. The app reads a Razorpay-format file without connecting to a live merchant account.

- [Zoho Payments survey](https://www.zoho.com/payments/academy/industry-trends/indian-merchant-payments-survey-2026.html)
- [Reproduce the refund case](https://github.com/SNB-777/Ariadne/tree/main/fixtures)
- [Evaluation results](https://github.com/SNB-777/Ariadne/blob/main/evaluation.json)
- [Ranking comparison](https://github.com/SNB-777/Ariadne/blob/main/ranking.json)
- [Regression tests](https://github.com/SNB-777/Ariadne/blob/main/test_review.py)
