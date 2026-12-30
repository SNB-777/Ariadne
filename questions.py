"""Route a local question to a small set of read-only operations."""
from functools import lru_cache
import re
import urllib.error
import ssl
import socket
import http.client
from sklearn.feature_extraction.text import TfidfVectorizer

EXAMPLES = {
    "fee": ["fees", "processing fee variance", "merchant charges", "fee charged", "why are fees higher"],
    "refund": ["refund", "refunds", "approved refund", "returns", "refund mismatch", "refund difference"],
    "linked": ["duplicate rows", "which references repeat", "shared reference", "linked entries", "linked records", "reused reference", "duplicates"],
    "gap": ["gap", "signed gap", "why is the balance off", "bank credit", "how does this add up", "expected amount", "explain the mismatch", "how is net calculated", "calculation", "difference", "bank reconciliation"],
    "action": ["next steps", "why flagged", "investigate this", "what should I check next", "how to resolve", "recommendation", "issues", "what happened"],
    "timing": ["which records arrived late", "late evidence", "delays", "timing", "delay", "when did it arrive", "late payments", "observed times"],
    "risk": ["anomaly", "outlier", "unusual ratios", "ML ranking", "risk score", "isolation forest"],
}

@lru_cache(maxsize=1)
def index():
    examples = [(k,x) for k,phrases in EXAMPLES.items() for x in phrases]
    vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(3,5))
    matrix = vectorizer.fit_transform([x for k,x in examples])
    return vectorizer, matrix, [k for k,x in examples]

def route(question):
    # Explicit accounting terms beat generic similarities like "merchant".
    terms = list(dict.fromkeys(re.findall(r"\b(refund|fee)s?\b", question.lower())))
    if terms:
        return {"model":"Local text search","tool":terms[0],"checks":terms}
    vectorizer, matrix, keys = index()
    scores = (matrix @ vectorizer.transform([question]).T).toarray().ravel()
    best = scores.argmax()
    return {"model":"Local text search","tool":keys[best] if scores[best]>=0.34 else "unknown"}

def key_format_ok(key):
    # AI Studio auth keys can include periods. Google validates the credential.
    return bool(re.fullmatch(r"[A-Za-z0-9._~+/-]+={0,2}", key))


def assisted_route(question):
    """Only a user-approved question can leave the process. No data or tools."""
    import json
    import os
    import urllib.request
    key = os.getenv("GEMINI_API_KEY")
    reason = "no Gemini key"
    if re.search(r"[0-9@₹_]|https?://", question):
        reason = "possible private data"
    elif key:
        key = key.strip()
        if not key_format_ok(key):
            return {**route(question), "model":"Local text search · unexpected key characters. Paste only the key."}
        options = list(EXAMPLES) + ["unknown"]
        body = {
            "systemInstruction": {"parts": [{"text":
                "Choose ONE read-only check unless multiple checks are explicitly requested (maximum three). A refund target comparison requires only refund. Do not add speculative checks. "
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
            with urllib.request.urlopen(req, timeout=15) as response:
                result = json.load(response)
            parts = result["candidates"][0]["content"]["parts"]
            choices = json.loads("".join(p["text"] for p in parts if "text" in p and not p.get("thought")))
            if (isinstance(choices,list) and 1 <= len(choices) <= 3
                    and all(x in options for x in choices)
                    and len(set(choices)) == len(choices)
                    and ("unknown" not in choices or len(choices)==1)):
                return {"model":"Gemini · local calculations", "tool":choices[0], "checks":choices}
            reason = "Gemini returned unsupported checks"
        except urllib.error.HTTPError as exc:
            # Never print raw response bodies, URLs or exceptions.
            detail = {400:"request rejected",401:"authentication failed",
                      403:"access denied",404:"model or endpoint unavailable",
                      429:"rate limit or quota reached",503:"service unavailable"}.get(exc.code,"request failed")
            try:
                raw = exc.read(16384)
                if b"API_KEY_INVALID" in raw:
                    detail = "API key rejected"
                elif b"API_KEY_SERVICE_BLOCKED" in raw:
                    detail = "key restricted for this service"
            except (OSError, http.client.HTTPException):
                pass
            finally:
                exc.close()
            reason = f"Gemini HTTP {exc.code} · {detail}"
        except (OSError, http.client.HTTPException) as exc:
            cause = getattr(exc, "reason", exc)
            reason = "Gemini connection failed"
            if isinstance(cause, TimeoutError):
                reason = "Gemini request timed out"
            elif isinstance(cause, ssl.SSLError):
                reason = "Gemini TLS verification failed"
            elif isinstance(cause, socket.gaierror):
                reason = "Gemini DNS lookup failed"
        except (ValueError, KeyError, IndexError, TypeError, AttributeError):
            reason = "Gemini returned no usable structured answer"
    return {**route(question), "model":"Local text search · "+reason}
