// Reuse the reviewed snapshot. Never recompute or clear cases on export.
function statementBody(){
 const result=controllerExport()
 const {total,matched,absolute_gap}=state.summary
 const open=result.unresolved
 const latest=new Map(result.decisions.map(e=>[e.settlement,e]))
 const pending=open.filter(x=>!['accept','escalate'].includes(latest.get(x.settlement)?.action)).length
 const zero=open.filter(x=>!x.bankGapPaise).length
 const throughput=result.reconciliationMs>0?Math.round(1000*result.records/result.reconciliationMs).toLocaleString('en-IN')+' records/s':'Below timer resolution'
 const rows=open.map(x=>{
  const e=latest.get(x.settlement),d=state.details[x.settlement],t=d.totals
  const amounts=['refund','fee'].filter(k=>state.rows[x.index].issues.includes(k+'_variance')).map(k=>
   '<small>'+k+' target '+money(t[k+'_due'])+' · recorded '+money(t[k]||0)+'</small>').join('')
  const lineDetail=state.rows[x.index].issues.includes('refund_item_variance')?refundLines(state.rows[x.index]):''
  return `<div class="reportItem">
   <div><b>${esc(x.settlement)}</b><small>Bank gap ${money(x.bankGapPaise)}</small></div>
   <div><b>${esc(x.findings.join(' · '))}</b>${amounts}<p>${esc(x.next)}</p>
   ${x.preview?'<small>Preview only · excluding '+esc(x.preview.exclude)+' balances this case.</small>':''}</div>
   <div>${decisionLabel(e?.action)}${e?'<small>'+date(e.at)+' IST</small>':''}</div>
  </div>${lineDetail}`
 }).join('')
 return `<div class="reportHead"><div class="label">ARIADNE &nbsp; / &nbsp; ${esc(source)}</div>
 <h1 id="reportTitle" tabindex="-1">Settlement report</h1>
 <p>Investigated ${date(result.runAt)} IST · ${esc(result.verification)} · ${result.records} source records</p></div>
 <div class="reportNumbers">
 <div>Matched<strong>${matched} / ${total}</strong></div><div>Match rate<strong>${(result.matchRate*100).toFixed(1)}%</strong></div>
 <div>Unresolved<strong>${open.length}</strong></div><div>Absolute bank gaps<strong>${money(absolute_gap)}</strong></div>
 </div>
 <p class="reportNote">${open.length?zero+' of '+open.length+' unresolved settlements have a zero bank gap. '+pending+' still need a reviewer decision.':'All settlements match the supplied records.'} Absolute gaps include missing bank credits. They do not establish a loss.</p>
 <h2>Exceptions to review</h2>
 ${rows?'<div class="reportCols"><span>Settlement</span><span>Findings and next step</span><span>Reviewer decision</span></div>'+rows:'<p>No exceptions in this batch.</p>'}
 <div class="reportEnd"><h2>Verification scope</h2>
 <p>Reconciliation took ${result.reconciliationMs.toFixed(2)} ms (${throughput}). The separate investigation took ${(result.investigationMs/1000).toFixed(2)} s including previews. Match rate measures agreement with supplied records. Source authenticity and completeness remain unverified.</p>
 <p>INR · Gap = gateway net minus bank credits. Approving a plan leaves the case open. No records were edited or money moved.</p></div>`
}
let reportOrigin
function showReport(){
 if(!review)return
 endTour()
 reportOrigin={element:document.activeElement,y:window.scrollY}
 const sheet=$('statement')
 sheet.innerHTML=`<div class="reportBar row"><button id="leaveReport">← Back</button><span class="spacer"></span>
 <button id="agentExport">Download JSON</button><button id="printReport" class="primary">Print / Save PDF</button></div>
 <details class="reportHelp"><summary>How to read this report</summary>
 <p>Check the match rate, then review every exception, including those with a zero bank gap. Back returns you to the workspace. Open a case there to review its evidence or record a decision.</p>
 <p>Use Print / Save PDF and choose Save as PDF in your browser. Download JSON includes all cleared IDs and decision history. Both exports can contain settlement identifiers.</p></details>
 <div class="reportPaper">${statementBody()}</div>`
 document.body.classList.add('reporting')
 sheet.hidden=false
 window.scrollTo(0,0)
 $('reportTitle').focus({preventScroll:true})
 $('leaveReport').onclick=closeReport
 $('printReport').onclick=()=>window.print()
 $('agentExport').onclick=()=>save('investigation.json',JSON.stringify(controllerExport(),null,2),'application/json')
}
function closeReport(){
 $('statement').hidden=true
 $('statement').innerHTML=''
 document.body.classList.remove('reporting')
 reportOrigin?.element?.focus({preventScroll:true})
 window.scrollTo(0,reportOrigin?.y||0)
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('statement').hidden)closeReport()
})
