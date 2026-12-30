// Read-only batch controller. State belongs to one exact input and one policy version.
// Keep manual decisions on this device. Never persist the source file or a credential.
let review=null, running=null
function ratioText(detail){
 const c=detail.comparison
 if(!c)return 'This ranking only sets review order.'
 const pct=value=>(value*100).toFixed(3)+'%'
 const comparison=['Fees','Refunds'].map((k,i)=>k+' '+pct(c.shares[i])+' vs '+pct(c.medians[i])+' median').join('. ')
 return comparison+' as a share of payments. '+(c.driver?'Check the '+c.driver+' share first. Changing it to the median reduced the model score most.':'Neither share stands out clearly in the model check.')+' Only source evidence can confirm an error.'
}
function rankingEvidence(d){
 if(!d.rank||!d.comparison)return ''
 const c=d.comparison
 return '<details class="explainRank"><summary>Why this rank? · '+d.rank+' of '+c.population+'</summary><p>'+esc(ratioText(d))+'</p><small>Isolation Forest score '+d.score+'. Replacing each share separately with the batch median changes the score by '+(-c.drops[0]).toFixed(4)+' for fees and '+(-c.drops[1]).toFixed(4)+' for refunds. Ranking never clears a settlement.</small></details>'
}
function priorityReason(item){
 const d=state.details[item.settlement], driver=d.comparison?.driver
 if(!driver||!state.rows[item.index].issues.includes('missing_'+driver+'_target'))return item.next
 const index=driver==='fee'?0:1
 return (index?'Refunds':'Fees')+' · '+(d.comparison.shares[index]*100).toFixed(3)+'% vs '+(d.comparison.medians[index]*100).toFixed(3)+'% median'
}
function resetController(){
 review=null
 running=null
}
const missingTargets=new Set(['missing_fee_target','missing_refund_target','incomplete_refund_links'])
const approvedActions=['accept','escalate','reopen']
function planInvestigation(r,detail){
 const checks=['Recalculate gateway net','Compare bank credits','Check fee and refund targets']
 if(r.evidence.some(x=>x.kind==='refund_item_due')||r.evidence.filter(x=>x.kind==='refund').length>1)checks.push('Join approvals by refund reference')
 if(r.issues.includes('reused_reference'))checks.push('Trace repeated identifiers')
 const late=r.evidence.filter(e=>e.kind==='bank'&&Date.parse(e.observed)>Date.parse(e.occurred))
 if(late.length)checks.push('Check delayed bank evidence')
 const incomplete=r.issues.some(k=>missingTargets.has(k))
 const candidates=detail.candidates.filter(id=>r.evidence.some(e=>e.row_id===id&&['payment','refund','fee','tax'].includes(e.kind)))
 const findings=r.issues.map(k=>names[k])
 const open=r.issues.length>0
 const tasks=[]
 if(incomplete){
  const needed=[]
  if(r.issues.includes('missing_fee_target'))needed.push('fee total')
  if(r.issues.includes('missing_refund_target'))needed.push('refund total')
  if(r.issues.includes('incomplete_refund_links'))needed.push('approvals by refund ID')
  tasks.push('Request '+needed.join(' and '))
 }
 if(r.issues.includes('awaiting_bank_evidence'))tasks.push('Request the next bank export')
 if(r.issues.includes('missing_gateway_evidence'))tasks.push('Obtain gateway records')
 if(r.issues.includes('refund_item_variance'))tasks.push('Compare each refund to its approval')
 if(r.issues.some(k=>k.includes('conflicting_')))tasks.push('Confirm the authoritative target')
 if(r.issues.includes('refund_variance'))tasks.push('Confirm the approved refund')
 if(r.issues.includes('fee_variance'))tasks.push('Check the fee agreement')
 if(r.issues.includes('reused_reference'))tasks.push('Verify the shared allocation')
 if(r.issues.includes('amount_mismatch'))tasks.push('Trace the bank difference')
 if(r.issues.includes('negative_net'))tasks.push('Review outgoing adjustments')
 const rank=detail.rank||null
 // Use the model only to sequence missing approvals, never to infer an amount.
 const driver=detail.comparison?.driver
 const priority=driver&&r.issues.includes('missing_'+driver+'_target')&&r.issues.every(k=>missingTargets.has(k))
 if(priority&&r.issues.length>1)tasks[0]='Request the '+driver+' target first, then confirm all missing approvals'
 if(open&&rank)checks.push('Compare fee and refund ratios')
 return {settlement:r.settlement,open,checks,findings,rank,comparison:detail.comparison,
   evidence:r.evidence.map(e=>e.row_id),bankGapPaise:r.gap,
   outcome:!open?'cleared':r.issues.every(k=>missingTargets.has(k))?'insufficient evidence':'review',
   next:open?tasks.join(' · ')||'Inspect the source records':late.length?'Late credit reconciled':'All required checks passed',
   candidate:candidates.length===1&&!incomplete&&r.issues.every(k=>['amount_mismatch','reused_reference','refund_variance','fee_variance'].includes(k))?candidates[0]:null}
}
async function batchKey(csv,rows){
 if(!globalThis.crypto?.subtle)return null
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ariadne-v2\n'+JSON.stringify(rows.map(r=>r.settlement))+'\n'+csv))
 return 'ariadne-review-'+Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
}
function readDecisions(key){
 if(!key)return []
 const events=JSON.parse(localStorage.getItem(key)||'[]')
 if(!Array.isArray(events))throw Error('Invalid decision log')
 return events.filter(x=>x&&Number.isInteger(x.index)&&approvedActions.includes(x.action)&&Number.isFinite(Date.parse(x.at)))
}
function decisionLabel(a){
 return {accept:'Plan approved',escalate:'Escalated for review',reopen:'Reopened'}[a]||'Awaiting review'
}
function controllerExport(){
 if(!review)return null
 const decisions=review.events.map(({index,action,at})=>({settlement:state.rows[index]?.settlement,action,at}))
 return {runAt:review.at,investigationMs:review.elapsed,records:state.records,settlements:state.summary.total,
  matchRate:state.summary.matched/state.summary.total,reconciliationMs:state.milliseconds,verification:review.verification,scope:'Supplied evidence only. Plan approvals do not change the ledger.',decisions,
  cleared:review.items.filter(x=>!x.open).map(x=>x.settlement),
  priorityRequests:requestQueue().map(x=>x.settlement),
  unresolved:review.items.filter(x=>x.open),checks:review.items.map(x=>({settlement:x.settlement,checks:x.checks,next:x.next}))}
}
async function investigateBatch(){
 if(!state||running||request.exclude||(request.cutoff&&request.cutoff!==state.timeline.at(-1)))return
 $('error').hidden=true
 const start=performance.now()
 const input=state,opts={data:request.data},flag={}
 running=flag;review=null;controllerView()
 try{
  const result=await post('verify',{...opts,rows:input.rows})
  if(running!==flag)return
  if(!result.verified)throw Error('Batch verification failed. No cases cleared.')
  const items=input.rows.map((row,index)=>({...planInvestigation(row,input.details[row.settlement]),index}))
  const order=(a,b)=>Math.abs(b.bankGapPaise)-Math.abs(a.bankGapPaise)||
   Number(a.outcome==='insufficient evidence')-Number(b.outcome==='insufficient evidence')||
   (a.rank||Infinity)-(b.rank||Infinity)
  items.sort(order)
  // Bound speculative work. Only a fully verified rerun can support a recommendation.
  const candidates=items.filter(x=>x.candidate)
  for(const x of candidates.slice(0,5)){
   if(running!==flag)return
   x.checks.push('Recalculate without one possible duplicate')
   const hypothetical=await post('investigate',{...opts,exclude:x.candidate})
   if(running!==flag)return
   const after=hypothetical.rows.find(r=>r.settlement===x.settlement)
   if(after&&!after.issues.length&&hypothetical.records===input.records-1&&
      hypothetical.summary.matched===input.summary.matched+1&&
      (hypothetical.verified===true||typeof offlinePost==='function'&&auditAmounts({...opts,exclude:x.candidate,rows:hypothetical.rows}))){
     x.preview={exclude:x.candidate,matched:hypothetical.summary.matched,bankGapPaise:after.gap}
     x.next='Confirm duplicate import before excluding one copy'
   }
  }
  if(running!==flag)return
  let key=null,events=[]
  try{key=await batchKey(opts.data,input.rows);events=readDecisions(key).filter(e=>input.rows[e.index]?.issues.length)}catch{key=null}
  if(running!==flag)return
  review={items,events,key,elapsed:Math.round(performance.now()-start),at:new Date().toISOString(),verification:typeof offlinePost==='function'?'Browser amount check':'Python + SQLite'}
  running=null
  traceLog('Batch investigation completed')
  controllerView()
  renderList()
 }catch(e){
  if(running!==flag)return
  running=null;controllerView();renderList()
  fail(e)
 }
}
function requestQueue(){
 return review.items.filter(x=>x.outcome==='insufficient evidence'&&x.rank).sort((a,b)=>a.rank-b.rank).slice(0,10)
}
// Re-run the same synthetic batch with and without independent merchant records.
let withheldSample=null
function sampleComparison(root){
 if(running||(!sampleMode&&request.data!==withheldSample?.partial))return
 const full=sampleMode?request.data:withheldSample.full
 const partial=sampleMode?full.split(/\r?\n/).filter(line=>!line.includes('_due,')).join('\n'):request.data
 const restore=!sampleMode
 root.insertAdjacentHTML('beforeend','<div class="contrast"><button id="compareTargets">'+(restore?'Restore 160 merchant records':'Try without merchant targets')+' →</button><small>'+(restore?'Bank evidence is unchanged. Missing targets block clearance.':'Sample experiment · see which cases depend on merchant records.')+'</small></div>')
 $('compareTargets').onclick=async()=>{
  withheldSample={full,partial}
  await run({data:restore?full:partial},restore?'SYNTHETIC SAMPLE':'SYNTHETIC SAMPLE · TARGETS WITHHELD',true,restore)
  if(request.data!==(restore?full:partial))return
  go('overview')
  await investigateBatch()
 }
}
function controllerView(){
 const root=$('controller')
 if(request.exclude||(request.cutoff&&request.cutoff!==state.timeline.at(-1))){
  root.innerHTML='<p class="note">Return to the latest batch and exit previews to run an investigation.</p>';return
 }
 if(!review){
  root.innerHTML='<div class="row between"><div><h2>Investigate the batch</h2><p>Verify each settlement, test up to five duplicate corrections and queue uncertain cases.</p></div><button id="runAgent" class="primary" '+(running?'disabled':'')+'>'+(running?'Verifying records…':'Run investigation →')+'</button></div>'
  $('runAgent').onclick=investigateBatch
  sampleComparison(root)
  return
 }
 const open=review.items.filter(x=>x.open),proposals=open.filter(x=>x.preview)
 const pending=open.filter(x=>!['accept','escalate'].includes(review.events.findLast(e=>e.index===x.index)?.action))
 const waiting=open.filter(x=>x.outcome==='insufficient evidence')
 const evidence=waiting.length
 const priority=requestQueue()
 const headline=pending.length?pending.length+' pending decision'+(pending.length===1?'':'s'):open.length?'All plans reviewed':'All checks passed'
 const info=[proposals.length&&proposals.length+' verified duplicate previews',evidence&&evidence+' waiting only for evidence',open.length&&!pending.length&&'Open cases still require corrected evidence'].filter(Boolean).join(' · ')
 root.innerHTML='<div class="row between"><div><div class="label">'+review.verification+' · '+(review.elapsed/1000).toFixed(2)+' s investigation</div><h2>'+headline+'</h2>'+(info?'<p>'+info+'</p>':'')+'</div>'+
 '<div class="row">'+(open.length?'<button id="agentNext" class="primary">'+(pending.length?'Review next':'Inspect open cases')+' →</button>':'')+'<button id="openReport">View report</button></div></div>'+
 (priority.length?'<details id="requests"><summary>Prioritise evidence requests · Isolation Forest</summary><p>Most unusual fee or refund ratios among cases waiting only for merchant targets. Ranking cannot establish an error.</p>'+priority.map(x=>'<button class="agentItem" data-investigation="'+x.index+'"><b>'+esc(x.settlement)+'</b><span>'+esc(priorityReason(x))+'</span><small>Batch rank '+x.rank+'</small></button>').join('')+'</details>':'')+
 '<details id="decisions"><summary>Investigation log · '+review.events.length+' reviewer actions</summary><p>Review larger bank gaps first. For equal gaps, check flagged discrepancies before missing approvals. Anomaly rank breaks ties when available. Plan approval never changes a balance.</p>'+
 review.items.map(x=>'<button class="agentItem" data-investigation="'+x.index+'"><b>'+esc(x.settlement)+'</b><span>'+esc(x.next)+'</span><small>'+(x.open?decisionLabel(review.events.findLast(e=>e.index===x.index)?.action):'Cleared')+'</small></button>').join('')+'</details>'
 sampleComparison(root)
 if(open.length)$('agentNext').onclick=()=>selectCase((pending[0]||open[0]).settlement)
 $('openReport').onclick=showReport
 root.querySelectorAll('[data-investigation]').forEach(b=>b.onclick=()=>selectCase(state.rows[b.dataset.investigation].settlement))
}
function controllerCase(r){
 if(!review)return ''
 const x=review.items.find(y=>y.settlement===r.settlement)
 const events=review.events.filter(e=>e.index===x.index)
 const label=x.open?decisionLabel(events.at(-1)?.action):'Automatically cleared'
 const preview=x.preview?'<p>Excluding '+esc(x.candidate)+' in a verified preview removes the gap and raises matches to '+x.preview.matched+'. Check the import history before changing any record.</p>':''
 const acted=['accept','escalate'].includes(events.at(-1)?.action)
 return '<section class="decision"><div class="label">'+label+'</div><h3>'+esc(x.next)+'</h3>'+preview+
 '<details><summary>'+x.checks.length+' checks · '+events.length+' actions</summary><p>'+esc(x.checks.join(' → '))+'</p>'+events.map(e=>'<p>'+date(e.at)+' IST · '+decisionLabel(e.action)+'</p>').join('')+'</details>'+
 (x.open?'<div class="row">'+(acted?'<button data-decision="reopen">Reopen decision</button>':'<button class="primary" data-decision="accept">Approve plan</button><button data-decision="escalate">Mark for escalation</button>')+'<button id="backToReport">Batch report ↗</button></div><small>Records stay open. No payments or messages are sent. '+(review.key?'Decisions saved in this browser.':'Session only. Export to keep decisions.')+'</small>':'')+'</section>'
}
function wireControllerCase(r){
 if(!review)return
 const run=review
 const x=review.items.find(y=>y.settlement===r.settlement)
 if(!x.open)return
 $('backToReport').onclick=showReport
 document.querySelectorAll('[data-decision]').forEach(b=>b.onclick=()=>{
  if(run!==review||selected!==x.settlement||!approvedActions.includes(b.dataset.decision))return
  const event={at:new Date().toISOString(),index:x.index,action:b.dataset.decision}
  if(run.key){
   try{
    const prior=readDecisions(run.key)
    if(JSON.stringify(prior)!==JSON.stringify(run.events)){run.events=prior;renderList();fail(Error('Decisions changed in another tab. Review before retrying.'));return}
    localStorage.setItem(run.key,JSON.stringify([...run.events,event]))
   }catch{run.key=null}
  }
  run.events.push(event)
  traceLog(decisionLabel(event.action)+' · '+x.settlement)
  renderList()
 })
}
