import csv
import io
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from engine import read_csv, instant
from investigation import report
from verify import verify

app = FastAPI(title="Ariadne")
ROOT = Path(__file__).resolve().parent

class Request(BaseModel):
    data: str = Field(max_length=2_000_000)
    cutoff: str | None = None
    exclude: str | None = None

class Check(Request):
    rows: list[dict]

def parse(req):
    events = read_csv(io.StringIO(req.data.removeprefix("\ufeff")))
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
    return {"data":(ROOT/"example.csv").read_text()}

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
    if req.assisted:
        return assisted_route(req.question)
    return route(req.question)

app.mount("/",StaticFiles(directory=ROOT/"web",html=True),name="ui")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app,host="127.0.0.1",port=8766)
