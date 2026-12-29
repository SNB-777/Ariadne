import csv
import io
import os
from threading import Lock
from collections import deque
from time import monotonic
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from engine import read_csv, instant
from investigation import report
from verify import verify

app = FastAPI(title="Ariadne")
ROOT = Path(__file__).resolve().parent
DEMO = os.getenv("ARIADNE_DEMO") == "1" or os.getenv("RENDER") == "true"
SAMPLE = (ROOT/"example.csv").read_text()
PROMPTS = (
    "Which refund amount differs from the merchant target?",
    "How does the bank gap relate to fees and refunds?",
    "Which references repeat?",
    "Which records arrived late?",
    "What should I check next?",
    "How unusual is this settlement?",
)
calls = deque()
answer_lock = Lock()

@app.get("/health")
def health():
    return {"status":"ok","hosted":DEMO,"gemini_configured":bool(os.getenv("GEMINI_API_KEY"))}

class Request(BaseModel):
    data: str = Field(max_length=2_000_000)
    cutoff: str | None = None
    exclude: str | None = None

class Check(Request):
    rows: list[dict]

def parse(req):
    events = read_csv(io.StringIO(req.data.removeprefix("\ufeff")))
    if DEMO and len(events)>2000:
        raise ValueError("Hosted limit is 2,000 rows. Use the local edition for larger files.")
    if not 1<=len(events)<=10000:
        raise ValueError("Please supply 1–10,000 data rows")
    if len({e.row_id for e in events})!=len(events):
        raise ValueError("Row IDs must be unique. Repeated source references may use distinct row IDs.")
    from collections import Counter
    if max(Counter((e.kind,e.reference) for e in events).values()) > 30:
        raise ValueError("A reference occurs more than 30 times. Check the export before importing.")
    return events

@app.get("/example")
def example():
    return {"data":SAMPLE,"demo":DEMO,"prompts":PROMPTS if DEMO else [],
            "gemini":bool(os.getenv("GEMINI_API_KEY"))}

@app.post("/investigate")
def investigate_csv(req:Request):
    try:
        events = parse(req)
        result = report(events,req.cutoff,req.exclude)
        dates = sorted({instant(e.observed) for e in events})
        result["timeline"] = [d.isoformat() for d in dates]
        return result
    except (ValueError,csv.Error,OverflowError) as e:
        raise HTTPException(422,str(e)) from e

@app.post("/verify")
def check(req:Check):
    try:
        events = parse(req)
        if req.exclude:
            from engine import preview_duplicate
            preview_duplicate([e for e in events if not req.cutoff or instant(e.observed)<=instant(req.cutoff)],req.exclude)
            events = [e for e in events if e.row_id!=req.exclude]
        return {"verified":verify(events,req.rows,req.cutoff)}
    except (ValueError,csv.Error,KeyError,TypeError,AttributeError,OverflowError):
        return {"verified":False}

class Question(BaseModel):
    assisted: bool = False
    question: str = Field(max_length=240)

@app.post("/ask")
def ask(req:Question):
    from questions import route, assisted_route
    if DEMO and req.assisted and os.getenv("GEMINI_API_KEY"):
        # Single worker. Refill only after the rolling time windows expire.
        with answer_lock:
            now = monotonic()
            while calls and now-calls[0] >= 86400:
                calls.popleft()
            if len(calls) >= 50 or sum(now-t < 60 for t in calls) >= 4:
                return {**route(req.question), "model":"Local search · demo Gemini limit reached"}
            calls.append(now)
    if req.assisted:
        return assisted_route(req.question)
    return route(req.question)

app.mount("/",StaticFiles(directory=ROOT/"web",html=True),name="ui")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app,host="127.0.0.1",port=8766)
