"""Cross-engine fixture checks, including an ASGI request without localhost access."""
import asyncio
import json
import subprocess
from pathlib import Path
from server import app

async def post(endpoint, payload):
    result = []
    async def send(message):
        result.append(message)
    async def receive():
        return dict(type="http.request", body=json.dumps(payload).encode(), more_body=False)
    await app(dict(type="http", asgi={"version":"3.0"}, http_version="1.1",
                   method="POST",scheme="http",path=endpoint,query_string=b"",
                   headers=[(b"content-type",b"application/json")]),receive,send)
    assert result[0]["status"]==200, result[-1]["body"][:200]
    return json.loads(result[-1]["body"])

async def check():
    js=Path("../outputs/Ariadne.html").read_text(encoding="utf8").split("<script>")[-1].split("</script>")[0]
    subprocess.run(["node","--check"],input=js.encode(),check=True)
    data=Path("example.csv").read_text()
    full=await post("/investigate",dict(data=data))
    exclude=full["details"]["SET-8131"]["candidates"][0]
    sets=[{},dict(exclude=exclude),dict(cutoff=full["timeline"][90]),dict(cutoff=full["timeline"][0])]
    adapter=Path("web/recon.js").read_text(encoding="utf8").split("$('recon')")[0]
    adapter+='console.log(reconCSV(require("./fixtures/razorpay-docs.json")))'
    imported=subprocess.check_output(["node","-"],input=adapter.encode()).decode()
    sets.append({"data":imported})
    convert=adapter.split("console.log")[0]+"""
    const fs=require('fs')
    console.log(reconCSV(require('./fixtures/crossed.json'),
      fs.readFileSync('fixtures/bank.csv','utf8'),fs.readFileSync('fixtures/targets.csv','utf8')))
    """
    crossed=subprocess.check_output(["node","-"],input=convert.encode()).decode()
    assert (await post("/investigate",dict(data=crossed)))["rows"][0]["issues"]==["refund_item_variance"]
    sets.append({"data":crossed})
    sets.append({"data":"\n".join(line for line in crossed.splitlines() if not line.startswith("merchant-"))})
    code=js.split("const $=id=>")[0]+"""
    const batches=JSON.parse(process.argv[2])
    console.log(JSON.stringify(batches.map(params=>{
      const req={data:sampleCSV,...params}
      const {rows,summary}=staticReport(req)
      if(!auditAmounts({...req,rows}))throw Error("Failed independent check")
      const copy=structuredClone(rows)
      copy[0].gap++
      if(auditAmounts({...req,rows:copy}))throw Error("Missed altered report")
      return {rows,summary}
    })))
    """
    result=subprocess.run(["node","-",json.dumps(sets)],input=code.encode(),stdout=subprocess.PIPE,check=True)
    for args,offline in zip(sets,json.loads(result.stdout)):
        live=await post("/investigate",{"data":data,**args})
        assert live["summary"]==offline["summary"] and live["rows"]==offline["rows"]
        assert (await post("/verify",{"data":data,"rows":offline["rows"],**args}))["verified"]
        print("Verified","Recon import" if "data" in args else args,live["summary"]["matched"],"/",len(live["rows"]))
    assert (await post("/ask",dict(question="which references repeat?")))["tool"]=="linked"

asyncio.run(check())
