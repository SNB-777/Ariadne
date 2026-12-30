const ledgerMode=typeof offlinePost==='function'?'Offline · rules':'Local · ML + SQL'
let sampleMode=false, arrivals=[], historyLog=[], matrix=false
const sampleIds=['SET-8121','SET-8131','SET-8155','SET-8149']
const traceLog=label=>historyLog.unshift(date(new Date())+' · '+label)
function selectCase(id){
 if(matrix)setMatrix(false)
 go('cases')
 $('search').value='';$('filter').value='all';selected=id
 renderList()
 $('list').scrollTop=$('list').querySelector('.active')?.offsetTop||0
 if(innerWidth<851)$('case').scrollIntoView({block:'start'})
}
async function launch(i){
 const id=sampleIds[i]
 let opts={data:request.data}
 if(i===3){
  const point=arrivals.find(x=>x.id===id)
  if(point)opts.cutoff=state.timeline[point.index-1]
 }
 selected=id
 $('search').value='';priorFilter='all'
 await run(opts)
 if(state.details[id]&&sampleMode&&request.data===opts.data){selectCase(id);if(i===3)go('replay')}
}
function updateArrival(){
 const next=arrivals.find(a=>a.index===Number($('clock').value)+1&&a.id===selected)
 $('arrive').hidden=!next
 $('arrive').onclick=next?()=>{priorFilter='all';move(next.index)}:null
}
function batchTools(reset){
 const times=state.timeline
 if(reset){
  historyLog=[]
  const indices=new Map(times.map((t,i)=>[Date.parse(t),i]))
  arrivals=state.rows.flatMap(r=>r.evidence.filter(e=>Date.parse(e.observed)>Date.parse(e.occurred)).map(e=>({id:r.settlement,kind:e.kind,index:indices.get(Date.parse(e.observed))})))
  $('guide').hidden=!sampleMode
 }
 const flags=state.rows.filter(r=>r.issues.length)
 const parts=[0,0,0]
 for(const r of flags)parts[r.issues.includes('awaiting_bank_evidence')?0:r.issues.includes('reused_reference')?1:2]+=Math.abs(r.gap)
 const labels=['Missing bank','Repeated reference','Other gaps']
 const total=state.summary.absolute_gap
 const zero=flags.filter(r=>!r.gap).length
 const bands=document.querySelectorAll('.metric')
 bands[2].querySelector('small').textContent=zero+' of '+flags.length+' have a ₹0 bank gap'
 bands[3].insertAdjacentHTML('beforeend','<button class="bands" aria-label="Inspect absolute gap breakdown">'+parts.map((p,i)=>'<i style="width:'+(total?100*p/total:0)+'%"></i>').join('')+'</button>')
 document.querySelector('.bands').onclick=()=>modal('Absolute bank gaps',parts.map((v,i)=>'<p>'+labels[i]+' <b>'+money(v)+'</b></p>').join('')+'<p>Each gap counts once, in the first applicable group above. This is a reconciliation difference, not confirmed loss.</p>')
 $('ticks').innerHTML=arrivals.map(a=>'<i title="'+esc(a.id)+' · delayed '+a.kind+'" style="left:'+a.index*100/Math.max(1,times.length-1)+'%"></i>').join('')
 updateArrival()
 if(state.prior){
  $('preview').innerHTML='<b>Preview only · '+esc(request.exclude)+'</b> &nbsp; Source unchanged <button id="undo">Exit preview</button><div class="diff"><span>Matched <b>'+state.prior.matched+' → '+state.summary.matched+'</b></span><span>Absolute gaps <b>'+money(state.prior.absolute_gap)+' → '+money(state.summary.absolute_gap)+'</b></span></div>'
  $('undo').onclick=()=>run({...request,exclude:null})
 }
 traceLog((request.exclude?'Preview '+request.exclude:'Review')+' · '+date(times[$('clock').value])+' IST · '+state.summary.matched+' matched')
}
function bridge(r,t){
 const steps=[['payment','Payments',t.payment||0],['fee','Fees',-(t.fee||0)],['tax','Tax',-(t.tax||0)],['refund','Refunds',-(t.refund||0)],['net','Gateway net',r.expected],['bank','Bank credit',r.credited]]
 for(const [k,label,sign] of [['transfer','Transfers',-1],['adjustment_debit','Adj. debit',-1],['adjustment_credit','Adj. credit',1]]){
  if(t[k])steps.splice(1,0,[k,label,t[k]*sign])
 }
 let sum=0
 const ranges=steps.map(([k,label,v],i)=>{
   if(k==='net'||k==='bank')sum=0
   const start=sum;sum+=v
   return [k,label,v,start,sum]
 })
 const points=ranges.flatMap(s=>s.slice(3))
 const lo=Math.min(...points),span=Math.max(...points)-lo||1
 const plot=ranges.map(([k,label,v,a,b])=>{
  const missing=k==='bank'&&t.bank===undefined
  return '<button class="step '+k+'" data-kind="'+k+'"><span>'+label+'</span><svg viewBox="0 0 400 16" preserveAspectRatio="none" aria-hidden="true"><rect x="'+400*(Math.min(a,b)-lo)/span+'" width="'+400*Math.abs(v)/span+'" height="16" rx="2"/></svg><b>'+(missing?(r.expected<0?'Review':'Awaiting'):money(v))+'</b></button>'
 }).join('')
 const checks=['fee','refund'].map(k=>{
  const due=t[k+'_due'],rec=t[k]||0
  if(due===undefined)return '<p class="warn">No '+k+' target supplied</p>'
  if(r.issues.includes('conflicting_'+k+'_totals'))return '<p>Conflicting '+k+' expectations</p>'
  if(k==='refund'&&r.issues.includes('refund_item_variance'))return '<button data-kind="refund" class="target variance"><b>Refund lines differ</b><span>Compare approvals below</span></button>'
  const delta=due-rec
  return '<button data-kind="'+k+'" class="target '+(delta?'variance':'')+'"><b>'+k+' · '+(delta?money(Math.abs(delta))+(delta>0?' below':' above')+' target':'agrees')+'</b><span>Merchant '+money(due)+' &nbsp; / &nbsp; Recorded '+money(rec)+'</span><span class="gauge"><i style="width:'+100*Math.min(rec,due)/Math.max(1,rec,due)+'%"></i></span></button>'
 }).reverse().join('')
 return '<div class="bridge"><div>'+plot+'</div><div class="targets"><span class="label">SIGNED BANK GAP</span><strong>'+money(r.gap)+'</strong>'+checks+'</div></div>'
}
function refundLines(r){
 const refunds=r.evidence.filter(e=>e.kind==='refund')
 const items=r.evidence.filter(e=>e.kind==='refund_item_due')
 if(!items.length&&refunds.length<=1)return ''
 const index=rows=>new Map(rows.map(e=>[e.reference,e.paise]))
 const a=index(refunds),b=index(items)
 if(a.size!==refunds.length||b.size!==items.length)return '<p class="warn">Repeated refund reference. Resolve duplicates before comparing individual amounts.</p>'
 const amount=n=>n===undefined?'Missing':money(n)
 return '<h3>Refunds by reference</h3><div class="scroll"><table><thead><tr><th>Reference</th><th>Approved</th><th>Recorded</th><th>Difference</th></tr></thead><tbody class="pairs">'+
 [...new Set([...a.keys(),...b.keys()])].map(k=>'<tr><td>'+esc(k)+'</td><td>'+amount(b.get(k))+'</td><td>'+amount(a.get(k))+'</td><td class="'+(a.get(k)!==b.get(k)?'warn':'')+'">'+(a.has(k)&&b.has(k)?money(b.get(k)-a.get(k)):'Unverified')+'</td></tr>').join('')+'</tbody></table></div>'
}
function graph(r){
 const peers=new Map()
 for(const e of r.evidence)for(const id of e.also_linked){
  const target=state.rows.find(x=>x.evidence.some(y=>y.row_id===id))
  if(target&&target!==r)peers.set(target.settlement,e.reference)
 }
 if(!peers.size)return ''
 return '<section class="network"><h3>Shared references</h3>'+Array.from(peers,([id,ref])=>'<div><b>'+esc(selected)+'</b><span>'+esc(ref)+'</span><button class="link" data-peer="'+esc(id)+'">'+esc(id)+' ↗</button></div>').join('')+'<small>A shared reference alone cannot establish a duplicate credit.</small></section>'
}
function highlight(test){
 document.querySelectorAll('#case tbody:not(.pairs) tr').forEach((row,i)=>row.classList.toggle('lit',test(i)))
}
function wireEvidence(r){
 document.querySelectorAll('[data-peer]').forEach(b=>b.onclick=()=>selectCase(b.dataset.peer))
 document.querySelectorAll('[data-kind]').forEach(b=>{
  const k=b.dataset.kind
  b.onfocus=b.onmouseenter=()=>highlight(i=>matches(r.evidence[i],k))
  b.onblur=b.onmouseleave=()=>highlight(()=>false)
  b.onclick=()=>{b.onfocus();document.querySelector('.lit')?.scrollIntoView({block:'nearest'})}
 })
 document.querySelectorAll('#case tbody:not(.pairs) tr').forEach((tr,i)=>{
  const e=r.evidence[i],lag=(Date.parse(e.observed)-Date.parse(e.occurred))/3600000
  if(lag>0)tr.cells[3].insertAdjacentHTML('beforeend',' <b class="warn">+'+(lag>=1?+lag.toFixed(2)+'h':Math.round(lag*60)+'m')+'</b>')
  tr.onmouseenter=()=>document.querySelectorAll('[data-kind]').forEach(b=>b.classList.toggle('lit',b.dataset.kind===e.kind.replace('_due','')))
  tr.onmouseleave=()=>document.querySelectorAll('[data-kind]').forEach(b=>b.classList.remove('lit'))
 })
}
// Narrow a model's suggestions to named topics. Preserve its first choice
// for implicit questions such as "Why does this look strange?".
function relevantChecks(question, proposals){
 const patterns={
  refund:/\b(refunds?|refunded|returns?)\b/i,
  fee:/\b(fees?|charges?|commission)\b/i,
  gap:/\b(gaps?|bank|credits?|balance|net|arithmetic|add up)\b/i,
  linked:/\b(links?|linked|shared|references?|duplicates?|utr|repeat\w*)\b/i,
  timing:/\b(when|timing|late|delay\w*|arriv\w*)\b/i,
  risk:/\b(risks?|anomal\w*|outliers?|rank\w*|unusual)\b/i,
  action:/\b(next|resolve|recommend\w*|should i|what to do)\b/i
 }
 if(proposals[0]==='unknown')return ['unknown']
 const named=proposals.filter(k=>patterns[k]?.test(question))
 return named.length?named:proposals.slice(0,1)
}
function matches(e,k){
 if(k==='timing')return Date.parse(e.observed)>Date.parse(e.occurred)
 if(k==='linked')return e.also_linked.length>0
 if(k==='net'||k==='gap')return !e.kind.endsWith('_due')&&(k==='gap'||e.kind!=='bank')
 return [k,k+'_due'].includes(e.kind)||(k==='refund'&&e.kind==='refund_item_due')
}
function commands(){
 modal('Workspace commands','<div class="commands">'+[['/','Search queue'],['j','Next case'],['k','Previous case'],['[','Earlier evidence'],[']','Later evidence'],['v','Verify batch'],['m','Toggle matrix'],['l','Session log'],['a','Anomaly plot']].map(([k,t])=>'<button data-key="'+k+'">'+t+' <kbd>'+k+'</kbd></button>').join('')+'</div>')
 document.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>{$('close').click();shortcut(b.dataset.key)})
}
function shortcut(k){
 if(['/','j','k','m'].includes(k))go('cases')
 if(['[',']'].includes(k))go('replay')
 if(k==='/' )$('search').focus()
 if(k==='v')$('verify').click()
 if(k==='['||k===']')$(k==='['?'prev':'next').click()
 if(k==='?' )commands()
 if(k==='l')modal('Session log · IST',historyLog.map(x=>'<p>'+esc(x)+'</p>').join(''))
 if(k==='m')$('matrix').click()
 if(k==='a')anomalies()
 if(['j','k'].includes(k)){
  const buttons=[...document.querySelectorAll('.item')]
  const b=buttons[buttons.findIndex(x=>x.classList.contains('active'))+(k==='j'?1:-1)]
  if(b){b.click();if(!matrix)document.querySelector('.item.active')?.scrollIntoView({block:'nearest'})}
 }
}
function anomalies(){
 const ranked=Object.entries(state.details).filter(([,d])=>d.rank).sort((a,b)=>a[1].rank-b[1].rank)
 if(!ranked.length)return modal('Unusual ratios','<p>Isolation Forest ranking requires the Python edition with 30 paid settlements and three distinct ratio pairs.</p>')
 modal('Unusual ratios','<p>Rank → · Higher dots indicate more unusual fee and refund ratios. Scores do not determine matches.</p><svg width="100%" viewBox="0 0 450 130">'+ranked.map(([id,d],i)=>'<circle data-id="'+esc(id)+'" cx="'+(8+434*i/ranked.length)+'" cy="'+(124-d.score*116)+'" r="3" fill="#1D4ED8"><title>'+esc(id)+' · '+d.score+'</title></circle>').join('')+'</svg><div class="commands">'+ranked.map(([id,d])=>'<button data-id="'+esc(id)+'">'+esc(id)+' · '+d.score+'</button>').join('')+'</div>')
 document.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{$('close').click();selectCase(b.dataset.id)})
}
document.addEventListener('keydown',e=>{
 if(!state||tourIndex>=0||!$('statement').hidden||document.querySelector('dialog').open)return
 if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();return commands()}
 if(e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,select,textarea'))return
 if('/jk[]v?mla'.includes(e.key)){e.preventDefault();shortcut(e.key)}
})
$('commands').onclick=commands
function setMatrix(on){
 matrix=on
 $('cases').classList.toggle('wide',on)
 $('list').classList.toggle('grid',on)
 $('matrix').textContent=on?'List':'Matrix'
 $('toMatrix').hidden=!on
}
$('matrix').onclick=()=>{
 setMatrix(!matrix)
 renderList()
 $('list').scrollTop=0
 $('cases').scrollIntoView({block:'start'})
}
$('toMatrix').onclick=()=>{
 const active=$('list').querySelector('.active')
 active?.focus({preventScroll:true})
 active?.scrollIntoView({block:'center'})
}
$('mode').textContent=ledgerMode
$('late').onclick=()=>launch(3)
