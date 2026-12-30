// Static edition: all table operations run locally. No network access needed.
const fields="row_id settlement kind reference paise occurred observed".split(" ")
const deductions=['transfer','adjustment_debit','fee','tax','refund']
function parseRows(csv){
 const lines=csv.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(x=>x.trim())
 const split=line=>{
   const row=[];let buf='',quoted=false
   for(let i=0;i<line.length;i++){
     const c=line[i]
     if(c==='"'){
       if(quoted&&line[i+1]==='"'){buf+='"';i++}
       else quoted=!quoted
     }else if(c===','&&!quoted){row.push(buf.trim());buf=''}
     else buf+=c
   }
   if(quoted)throw Error("Unclosed quote or multiline value")
   return [...row,buf.trim()]
 }
 const headers=split(lines.shift()||'')
 if(headers.length!==7||fields.some(f=>!headers.includes(f)))throw Error("Use these CSV headers: "+fields.join(', '))
 if(lines.length<1||lines.length>10000)throw Error("Supply between 1 and 10,000 rows.")
 const ids=new Set()
 return lines.map((line,i)=>{
  const parts=split(line)
  const e=Object.fromEntries(headers.map((h,j)=>[h,parts[j]]))
  if(parts.length!==7||parts.some(x=>!x||x.length>120)||ids.has(e.row_id)||
     !['payment','adjustment_credit','bank','fee_due','refund_due','refund_item_due',...deductions].includes(e.kind)||
     !/^\d+$/.test(e.paise)||Number(e.paise)>1e11||
     [e.observed,e.occurred].some(s=>!/(Z|[+-]\d\d:\d\d)$/.test(s)||!Number.isFinite(Date.parse(s)))||
     Date.parse(e.occurred)>Date.parse(e.observed))throw Error('Invalid or repeated row ID, amount, event or timestamp on line '+(i+2))
  ids.add(e.row_id)
  e.paise=Number(e.paise)
  return e
 })
}
function group(items,fn){
 const m=new Map()
 for(const x of items){const k=fn(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}
 return m
}
function staticReport(req){
 const started=performance.now(),raw=parseRows(req.data)
 const timeline=Array.from(new Set(raw.map(e=>Date.parse(e.observed)))).sort((a,b)=>a-b).map(n=>new Date(n).toISOString())
 const visible=raw.filter(e=>!req.cutoff||Date.parse(e.observed)<=Date.parse(req.cutoff))
 const seen=new Set(), candidates=new Set()
 for(const e of visible.slice().sort((a,b)=>Date.parse(a.observed)-Date.parse(b.observed))){
   const k=JSON.stringify([e.settlement,e.kind,e.reference,e.paise,Date.parse(e.occurred)])
   if(seen.has(k))candidates.add(e.row_id)
   seen.add(k)
 }
 if(req.exclude&&!candidates.has(req.exclude))throw Error("No verified duplicate")
 const retained=visible.filter(e=>e.row_id!==req.exclude)
 const refs=group(retained,e=>e.kind+':'+e.reference)
 const bySid=group(retained,e=>e.settlement)
 const edges=new Map(),details=Object.create(null),rows=[]
 const summary={total:bySid.size,matched:0,net:0,absolute_gap:0,exceptions:{}}
 for(const [sid,batch] of bySid){
   const t={}, issues=[], notes=[], neighbours=new Set()
   edges.set(sid,neighbours)
   const evidence=batch.map(e=>{
    t[e.kind]=(t[e.kind]||0)+e.paise
    const same=refs.get(e.kind+':'+e.reference)
    if(same.length>30)throw Error("Check source. A reference appears more than 30 times.")
    same.forEach(x=>neighbours.add(x.settlement))
    return {...e,also_linked:same.filter(z=>z!==e).map(z=>z.row_id)}
   })
   const dup=batch.filter(x=>candidates.has(x.row_id)).map(x=>x.row_id)
   function flag(code,msg){issues.push(code);notes.push(msg);summary.exceptions[code]=(summary.exceptions[code]||0)+1}
   const expected=(t.payment||0)+(t.adjustment_credit||0)-(t.transfer||0)-(t.adjustment_debit||0)-(t.tax||0)-(t.fee||0)-(t.refund||0),credited=t.bank||0,gap=expected-credited
   if(evidence.some(e=>e.also_linked.length))flag('reused_reference',dup.length?'Identical rows share a source reference. Check import history before excluding a copy.':'Shared source reference. Confirm its allocation before closing the case.')
   if(expected<0)flag('negative_net','Net outflow. Review the complete settlement and offsets manually.')
   else if(t.bank===undefined)flag('awaiting_bank_evidence','No credit is linked by this cutoff. Check the next bank export before escalating.')
   if(!['payment','adjustment_credit',...deductions].some(k=>k in t))flag('missing_gateway_evidence','Retrieve the gateway settlement report.')
   if(gap&&expected>=0&&t.bank!==undefined&&!issues.includes('missing_gateway_evidence'))flag('amount_mismatch','The bank credit differs from reported movements. Check adjustments and the transfer reference.')
   for(const k of ['fee','refund']){
    if(!(k+'_due' in t)&&!issues.includes('missing_gateway_evidence'))flag('missing_'+k+'_target','Request the merchant’s '+k+' total, including an explicit zero if none was approved.')
    if(batch.filter(e=>e.kind===k+'_due').length>1)flag('conflicting_'+k+'_totals','Confirm the authoritative '+k+' total.')
    else if(k+'_due' in t&&t[k+'_due']!==(t[k]||0))flag(k+'_variance','The '+k+' differs from the merchant total. Compare the source lines against the approved amount.')
   }
   const refunds=batch.filter(e=>e.kind==='refund'), approvals=batch.filter(e=>e.kind==='refund_item_due')
   if(approvals.length||refunds.length>1){
    const index=items=>new Map(items.map(e=>[e.reference,e.paise]))
    const actual=index(refunds),approved=index(approvals)
    if(actual.size!==approved.size||[...actual.keys()].some(k=>!approved.has(k)))flag('incomplete_refund_links','Request one approval per refund reference.')
    if(actual.size===refunds.length&&approved.size===approvals.length&&[...actual].some(([k,v])=>approved.has(k)&&approved.get(k)!==v))flag('refund_item_variance','Individual refunds differ from their approvals. Inspect the amounts by reference.')
   }
   if(!issues.length){summary.matched++;notes.push('All supplied amounts agree. This check covers only the provided evidence.')}
   summary.net+=gap;summary.absolute_gap+=Math.abs(gap)
   rows.push({settlement:sid,expected,credited,gap,issues:issues.sort(),evidence})
   details[sid]={totals:t,candidates:dup,notes}
 }
 for(const sid of edges.keys()){
   if(details[sid].group)continue
   const connected=new Set([sid])
   for(const s of connected)edges.get(s).forEach(id=>connected.add(id))
   const members=[...connected].sort()
   for(const s of connected)details[s].group=members
 }
 const prior=req.exclude?staticReport({...req,exclude:null}).summary:null
 return {rows,details,summary,prior,cutoff:req.cutoff,excluded:req.exclude,records:retained.length,timeline,milliseconds:performance.now()-started}
}
// Recompute balances from raw rows in a separate pass. Ignore annotations and ML.
function auditAmounts(req){
 const sums=new Map()
 for(const row of parseRows(req.data)){
   if(row.row_id===req.exclude||(req.cutoff&&Date.parse(row.observed)>Date.parse(req.cutoff)))continue
   const a=sums.get(row.settlement)||[0,0,0]
   if(row.kind==='bank')a[1]+=row.paise
   else if(row.kind==='payment'||row.kind==='adjustment_credit')a[0]+=row.paise
   else if(!row.kind.endsWith('_due'))a[0]-=row.paise
   a[2]++
   sums.set(row.settlement,a)
 }
 for(const r of req.rows){
  const a=sums.get(r.settlement)
  if(!a||r.expected!==a[0]||r.credited!==a[1]||r.gap!==a[0]-a[1]||r.evidence.length!==a[2])return false
  sums.delete(r.settlement)
 }
 return sums.size===0
}
function offlinePost(url,body){
 if(url==='investigate')return staticReport(body)
 if(url==='verify')return {verified:auditAmounts(body)}
 const q=body.question.toLowerCase()
 const match=Object.entries({fee:/fee|charge/,refund:/refund|return/,timing:/delay|late|time|when|arriv/,linked:/link|duplic|repeat|refer|shared/,gap:/gap|add|calcul|bank|balance|amount|difference/,action:/action|next|check|why|issue/}).find(([,regex])=>regex.test(q))
 return {tool:match?.[0]||'unknown',model:'Offline rules'}
}
