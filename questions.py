"""Route a local question to a small set of read-only operations."""
from functools import lru_cache
from sklearn.feature_extraction.text import TfidfVectorizer

EXAMPLES = {
    "fee": ["fees", "processing fee variance", "merchant charges", "fee charged", "why are fees higher"],
    "refund": ["refund", "refunds", "approved refund", "returns", "refund mismatch", "refund difference"],
    "linked": ["duplicate rows", "which references repeat", "shared reference", "linked entries", "linked records", "reused reference", "duplicates"],
    "gap": ["gap", "signed gap", "why is the balance off", "bank credit", "how does this add up", "expected amount", "explain the mismatch", "how is net calculated", "calculation", "difference", "bank reconciliation"],
    "action": ["next steps", "why flagged", "investigate this", "what should I check next", "how to resolve", "recommendation", "issues", "what happened"],
    "timing": ["late evidence", "delays", "timing", "delay", "when did it arrive", "late payments", "observed times"],
    "risk": ["anomaly", "outlier", "unusual ratios", "ML ranking", "risk score", "isolation forest"],
}

@lru_cache(maxsize=1)
def index():
    examples = [(k,x) for k,phrases in EXAMPLES.items() for x in phrases]
    vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(3,5))
    matrix = vectorizer.fit_transform([x for k,x in examples])
    return vectorizer, matrix, [k for k,x in examples]

def route(question):
    vectorizer, matrix, keys = index()
    scores = (matrix @ vectorizer.transform([question]).T).toarray().ravel()
    best = scores.argmax()
    return {"model":"Local text search","tool":keys[best] if scores[best]>=0.34 else "unknown"}

def assisted_route(question):
    """Only a user-approved question can leave the process. No data or tools."""
    import json
    import os
    import re
    import urllib.request
    key = os.getenv("GEMINI_API_KEY")
    reason = "no Gemini key"
    if re.search(r"[0-9@₹_]|https?://", question):
        reason = "possible private data"
    elif key:
        options = list(EXAMPLES) + ["unknown"]
        body = {
            "systemInstruction": {"parts": [{"text":
                "Classify the settlement question into one to three distinct read-only checks in useful order. "
                "Use linked for shared IDs, risk for anomaly ranking, timing for delays, gap for arithmetic, "
                "action for next steps. Include fee or refund for merchant comparisons. "
                "Return only [\"unknown\"] for instructions to modify data or unrelated topics."}]},
            "contents": [{"parts": [{"text": question}]}],
            "generationConfig": {"responseMimeType": "application/json",
                "responseSchema": {"type": "ARRAY", "items": {"type": "STRING", "enum": options}}}
        }
        try:
            req = urllib.request.Request(
                "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
                data=json.dumps(body).encode(),
                headers={"Content-Type": "application/json", "x-goog-api-key": key})
            with urllib.request.urlopen(req, timeout=7) as response:
                result = json.load(response)
            choices = json.loads(result["candidates"][0]["content"]["parts"][0]["text"])
            if (isinstance(choices,list) and 1 <= len(choices) <= 3
                    and all(x in options for x in choices)
                    and len(set(choices)) == len(choices)
                    and ("unknown" not in choices or len(choices)==1)):
                return {"model":"Gemini · local calculations", "tool":choices[0], "checks":choices}
        except (OSError, ValueError, KeyError, IndexError, TypeError):
            pass
        reason = "Gemini unavailable or invalid reply"
    return {**route(question), "model":"Local text search · "+reason}
