"""Package an offline edition with no web service or CDN dependency."""
from pathlib import Path
import json
p = Path(__file__).resolve().parent
def read(f):
    return (p/f).read_text(encoding="utf8")

js = read('web/app.js')
js = js[:js.index("async function post")] + "const post=offlinePost\n" + js[js.index("async function run"):]
js = js.replace("await (await fetch('/example')).json()", "({data:sampleCSV})")
js = js.replace("risk:'ML · unusual ratios',","")
js = js.replace("SQLite independently checks the settlement amounts, exception flags, row links and source evidence against this CSV. It does not certify the original source or the ML ranking.", "An independent browser pass recalculates the totals, gaps and row counts from the CSV. It does not verify labels or the authenticity of the original source.")
html=read("web/index.html").replace('Local processing','Offline · Rule checks only')
html=html.replace('<link rel="stylesheet" href="app.css"><script defer src="app.js"></script>', '<style>'+read('web/app.css')+'</style>')
script="const sampleCSV="+json.dumps(read("example.csv")).replace("<","\\u003c")+";\n"+read("offline.js")+"\n"+js
html=html.replace('<script defer src="ledger.js"></script>','')
script+="\n"+read("web/ledger.js")
for module in ("flow.js","recon.js","workspace.js","tour.js","controller.js","report.js"):
    html=html.replace(f'<script defer src="{module}"></script>','')
    script+="\n"+read("web/"+module)
assert "fetch(" not in script
target=p.parent/"outputs"/"Ariadne.html"
target.parent.mkdir(exist_ok=True)
target.write_text(html.replace("</body>","<script>"+script+"</script></body>"),encoding="utf8")
site=p/"docs"
site.mkdir(exist_ok=True)
(site/"index.html").write_bytes(target.read_bytes())
print(target)
