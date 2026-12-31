const $=id=>document.getElementById(id)
const fmt=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'})
const money=n=>fmt.format(n/100)
const date=s=>new Date(s).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const names={missing_fee_target:'Missing fee target',missing_refund_target:'Missing refund target',incomplete_refund_links:'Missing refund links',refund_item_variance:'Refund line mismatch',negative_net:'Net outflow · manual review',fee_variance:'Fee variance',refund_variance:'Refund variance',reused_reference:'Shared reference',amount_mismatch:'Amount mismatch',awaiting_bank_evidence:'Awaiting bank evidence',missing_gateway_evidence:'Missing gateway records',conflicting_fee_totals:'Conflicting fee totals',conflicting_refund_totals:'Conflicting refund totals'}
const status=r=>r.issues.map(k=>names[k]).join(' · ')||'Matched'
let hosted=false, aiReady=true, suggestions=[]
let state, request, source, selected, sequence=0, priorFilter
function modal(title,body){
 $('message').innerHTML='<h2 id="dialogTitle">'+title+'</h2>'+body
 $('close').parentElement.showModal()
}
$('close').onclick=()=>$('close').parentElement.close()
function fail(e){$('loading').hidden=true;if(!state)$('retry').hidden=false;$('error').textContent=e.message;$('error').hidden=false}
async function post(url,body){
 const res=await fetch('/'+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await res.json()
 if(!res.ok)throw Error(typeof data.detail==='string'?data.detail:'Invalid request. Check the CSV format and size.')
 return data
}
async function run(options,label=source,reset=false,isSample=false){
 const seq=++sequence
 $('error').hidden=true
 try{
  const data=await post('investigate',options)
  if(seq!==sequence)return
  state=data;request=options;source=label
  resetController()
  if(reset){priorFilter=null;sampleMode=isSample;selected=isSample?sampleIds[0]:null;$('search').value='';$('list').scrollTop=0}
  $('retry').hidden=true
  $('main').hidden=false
  $('source').textContent=label+'  /  '+data.records+' RECORDS'
  const s=data.summary
  const metric=(label,value,note,cls='')=>'<div class="metric"><span class="label">'+label+'</span><strong class="'+cls+'">'+value+'</strong><small>'+note+'</small></div>'
  $('metrics').innerHTML=metric('SETTLEMENTS',s.total,'Visible at this cutoff')+
    metric('MATCH RATE',s.total?(100*s.matched/s.total).toFixed(1)+'%':'—',s.matched+' matched','good')+
    metric('NEED REVIEW',s.total-s.matched,Object.keys(s.exceptions).length+' exception categories','warn')+
    metric('ABSOLUTE BANK GAPS',money(s.absolute_gap),'Includes missing credits · not loss')
  const times=data.timeline
  $('clock').max=times.length-1
  $('clock').value=options.cutoff?times.indexOf(options.cutoff):times.length-1
  showTime()
  batchTools(reset)
  const filter=reset?(s.total===s.matched?'all':'open'):options.exclude?'all':priorFilter||$('filter').value
  priorFilter=null
  $('filter').innerHTML=Object.entries({open:'Needs review',all:'All settlements',matched:'Matched',risk:'ML · unusual ratios',...Object.fromEntries(Object.keys(s.exceptions).map(k=>[k,names[k]+' ('+s.exceptions[k]+')']))}).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
  $('filter').value=filter
  if(!$('filter').value)$('filter').value='all'
  $('preview').hidden=!data.prior
  renderList()
  refreshPages(reset)
  if(reset&&isSample)welcomeTour()
  if(reset||options.exclude)$('list').scrollTop=0
 }catch(e){
  if(seq!==sequence)return
  if(state&&request){$('clock').value=request.cutoff?state.timeline.indexOf(request.cutoff):state.timeline.length-1;showTime()}
  fail(e)
 }
}
function showTime(){
 const i=Number($('clock').value)
 $('date').textContent=date(state.timeline[i])
 $('prev').disabled=i===0;$('next').disabled=$('latest').disabled=i===state.timeline.length-1
}
function move(i){
 const a=state.timeline
 if(i<0||i>=a.length)return
 return run({...request,cutoff:a[i],exclude:null})
}
$('prev').onclick=()=>move(Number($('clock').value)-1)
$('next').onclick=()=>move(Number($('clock').value)+1)
$('latest').onclick=()=>move(state.timeline.length-1)
$('clock').oninput=showTime
$('clock').onchange=e=>move(Number(e.target.value))
function renderList(){
 const filter=$('filter').value
 const q=$('search').value.trim().toLowerCase()
 const rows=state.rows.filter(r=>{
  if(q&&![r.settlement,...r.evidence.flatMap(e=>[e.reference,e.row_id])].some(s=>s.toLowerCase().includes(q)))return false
  switch(filter){
   case 'all':return true
   case 'matched':return !r.issues.length
   case 'risk':return !!state.details[r.settlement].rank
   case 'open':return r.issues.length
   default:return r.issues.includes(filter)
  }
 }).sort((a,b)=>filter==='risk'?state.details[a.settlement].rank-state.details[b.settlement].rank:
    Number(!!b.issues.length)-Number(!!a.issues.length)||Math.abs(b.gap)-Math.abs(a.gap))
 if(!matrix && filter!=='risk' && selected && (request.exclude || (sampleMode && sampleIds.includes(selected)))){
  const pos=rows.findIndex(r=>r.settlement===selected)
  if(pos>0)rows.unshift(...rows.splice(pos,1))
 }
 if(!rows.some(r=>r.settlement===selected))selected=rows[0]?.settlement
 $('count').textContent=rows.length
 $('list').innerHTML=rows.map((r,i)=>{
  const total=state.details[r.settlement].totals
  const key=['fee','refund'].find(k=>r.issues.includes(k+'_variance'))
  const value=filter==='risk'?'#'+state.details[r.settlement].rank:
    key?money(Math.abs(total[key+'_due']-(total[key]||0))):r.gap?money(r.gap):''
  const label=state.details[r.settlement].candidates.length?'Possible duplicate':status(r)
  if(matrix){
   const tone=!r.issues.length?'clear':r.gap?'gap':'flag'
   const caption=filter==='risk'?'Anomaly rank':key?key+' variance':!r.issues.length?'Bank credit':'Bank gap'
   const amount=value||money(!r.issues.length?r.credited:r.gap)
   return `<button class="item ${tone} ${r.settlement===selected?'active':''}" data-index="${i}" data-settlement="${esc(r.settlement)}" aria-pressed="${r.settlement===selected}">
    <span class="cardStatus">${label}</span><strong>${amount}</strong><small>${caption}</small>
    <span class="cardMeta">${date(r.evidence[0].occurred)} IST <b aria-hidden="true">↗</b></span></button>`
  }
  return `<button data-index="${i}" class="item ${r.settlement===selected?'active':''}" title="${esc(r.settlement)}"><span class="bar">${label}<span class="spacer"></span>${value}</span><small>${date(r.evidence[0].occurred)} IST</small></button>`
 }).join('')||'<p class="note">No results. Try another filter.</p>'
 $('list').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{selected=rows[i].settlement;renderList();if(matrix||innerWidth<851){$('case').focus({preventScroll:true});$('detailsPane').scrollIntoView({block:'start'})}})
 const row=rows.find(r=>r.settlement===selected)
 if(row){renderCase(row);wireEvidence(row);wireFlow()}
 else $('case').innerHTML='<h2>No settlements in this view</h2><p>Change the cutoff, search or filter.</p>'
}
$('filter').onchange=$('search').oninput=()=>{$('list').scrollTop=0;renderList()}
function casePrompts(r,d){
 const prompts=[]
 if(r.issues.some(k=>k.includes('refund')))prompts.push(promptText)
 if(r.issues.some(k=>k.includes('fee')))prompts.push('How do fees compare with the target?')
 if(r.issues.includes('reused_reference'))prompts.push('Which references repeat?')
 if(r.evidence.some(e=>Date.parse(e.observed)>Date.parse(e.occurred)))prompts.push('Which records arrived late?')
 if(d.rank&&d.comparison&&d.rank<=10)prompts.push('How unusual is this settlement?')
 return [...new Set([...prompts,'How does this add up?','What should I check next?',...suggestions,promptText])].slice(0,3)
}
function renderCase(r){
 const d=state.details[r.settlement], t=d.totals
 const variance=['refund','fee'].filter(k=>r.issues.includes(k+'_variance')).map(k=>{
  const delta=t[k+'_due']-(t[k]||0)
  return '<strong class="varianceLabel">'+money(Math.abs(delta))+(delta>0?' below ':' above ')+k+' target</strong>'
 }).join('')
 $('case').innerHTML='<div class="bar"><h2>'+status(r)+'</h2><small>'+esc(selected)+'</small>'+variance+'<span class="spacer"></span><small>'+r.evidence.length+' records</small></div>'+
 controllerCase(r)+flowPanel(r,t)+bridge(r,t)+refundLines(r)+graph(r)+
 '<h3>Rule findings</h3><div class="note">'+d.notes.map(x=>'<p>'+x+'</p>').join('')+
 (!request.exclude?d.candidates.map((id,i)=>'<button class="primary candidate" data-i="'+i+'">Preview excluding '+esc(id)+' →</button>').join(' '):'')+'</div>'+
 rankingEvidence(d)+
 (typeof offlinePost==='function'||!aiReady?'':'<label class="assist"><input type="checkbox" id="assist"> Ask Gemini to choose checks · sends question text only. Omit private details.</label>')+
 '<form id="ask"><input required maxlength="240" placeholder="Ask about the gap, linked entries, fees or timing…" aria-label="Question about this settlement"><button>Ask ↗</button></form><div id="answer" aria-live="polite"></div>'+
 '<div class="bar details"><h3>Source records</h3><span class="spacer"></span><small>Times in IST</small></div>'+
 '<div class="scroll"><table><thead><tr><th>Event / Row</th><th>Reference</th><th>Occurred</th><th>Observed</th><th>Amount</th></tr></thead><tbody>'+
 r.evidence.map(e=>'<tr class="'+(e.also_linked.length?'highlight':'')+'"><td>'+e.kind.replace('_due',' target')+'<br><small>'+esc(e.row_id)+'</small></td><td>'+esc(e.reference)+(e.also_linked.length?'<br><small>Also '+esc(e.also_linked.join(', '))+'</small>':'')+'</td><td>'+date(e.occurred)+'</td><td>'+date(e.observed)+'</td><td>'+money(e.paise)+'</td></tr>').join('')+'</tbody></table></div>'
 wireControllerCase(r)
 document.querySelectorAll('.candidate').forEach((b,i)=>b.onclick=()=>{priorFilter=$('filter').value;run({...request,exclude:d.candidates[i]})})
 {
  const block=document.createElement('div')
  block.className='prompts'
  const prompts=casePrompts(r,d)
  for(const prompt of prompts){
   const button=document.createElement('button')
   button.textContent=prompt
   button.onclick=()=>{const q=$('ask').querySelector('input');q.value=prompt;q.focus()}
   block.append(button)
  }
  $('ask').before(block)
 }
 $('ask').onsubmit=async event=>{
   event.preventDefault()
   const answer=$('answer')
   answer.className='note'
   answer.textContent='Checking the selected evidence…'
   const ticket=Symbol()
   answer.ticket=ticket
   try{
    const question=event.target.querySelector('input').value
    const res=await post('ask',{question,assisted:!!$('assist')?.checked})
    if(answer!==$('answer')||ticket!==answer.ticket)return
    const actions={
     gap:()=> 'Payments '+money(t.payment||0)+(t.adjustment_credit?' + adjustment '+money(t.adjustment_credit):'')+(t.adjustment_debit?' - adjustment '+money(t.adjustment_debit):'')+(t.transfer?' - transfers '+money(t.transfer):'')+' − fees '+money(t.fee||0)+' − tax '+money(t.tax||0)+' − refunds '+money(t.refund||0)+' = '+money(r.expected)+'. '+(t.bank===undefined?'No bank credit is linked.':'Bank credit '+money(r.credited)+'. Gap '+money(r.gap)+'.'),
     linked:()=>r.evidence.filter(x=>x.also_linked.length).map(e=>e.row_id+' shares '+e.reference+' with '+e.also_linked.join(', ')).join('. ')||'No references shared with another row.',
     timing:()=>r.evidence.filter(e=>Date.parse(e.observed)>Date.parse(e.occurred)).map(e=>e.row_id+' observed '+Math.round((Date.parse(e.observed)-Date.parse(e.occurred))/60000)+' min after occurrence.').join(' ')||'No observation delays in visible rows. Missing entries may still arrive.',
     action:()=>review?review.items.find(x=>x.settlement===r.settlement).next:d.notes.join(' '),
     risk:()=> d.rank?'Anomaly rank '+d.rank+'. '+ratioText(d):'Ranking needs the Python edition and enough comparable settlements.',
     unknown:()=> 'Try “How does this add up?”, “Which references repeat?” or “What should I check next?”'
    }
    for(const k of ['fee','refund']) actions[k]=()=> 'Recorded '+k+': '+money(t[k]||0)+'. '+(t[k+'_due']===undefined?'No expected total supplied.':r.issues.includes('conflicting_'+k+'_totals')?'Conflicting expectations. Review required.':'Merchant total '+money(t[k+'_due'])+'. Difference '+money(t[k+'_due']-(t[k]||0))+'.')+(k==='refund'&&r.issues.includes('refund_item_variance')?' Individual approvals differ. Check the comparison by reference.':'')
    const checks=relevantChecks(question,res.checks||[res.tool])
    highlight(i=>checks.some(k=>matches(r.evidence[i],k)))
    const labels={refund:'Refund comparison',fee:'Fee comparison',gap:'Bank reconciliation',risk:'Anomaly ranking',timing:'Observation delays',linked:'Linked references',action:'Next step',unknown:'Try another question'}
    answer.innerHTML='<small>'+esc(res.model)+'</small>'+checks.map(k=>'<p><b>'+labels[k]+'</b><br>'+esc(actions[k]())+'</p>').join('')
    tourAnswer(checks)
   }catch(e){if(answer===$('answer')&&answer.ticket===ticket){answer.textContent=e.message;tourAnswer([])}}
 }
}
$('verify').onclick=async()=>{
 try{
 const reportBeingChecked=state
 const result=await post('verify',{...request,rows:state.rows})
 if(reportBeingChecked!==state)return
 traceLog(result.verified?'Verification passed':'Verification failed')
 modal(result.verified?'Recalculation passed':'Verification failed','<p>SQLite independently checks the settlement amounts, exception flags, row links and source evidence against this CSV. It does not certify the original source or the ML ranking.</p>')
 }catch(e){fail(e)}
}
function save(name,data,type='application/octet-stream'){
 const url=URL.createObjectURL(new Blob([data],{type}))
 const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
$('download').onclick=()=>save('evidence.json',JSON.stringify({source,...state,investigation:controllerExport()},null,2))
$('format').onclick=()=>{modal('CSV format','<p>One merchant per file. Provide row_id, settlement, kind, reference, paise, occurred, observed. Timestamps need an offset. Each row ID must be unique.</p><p>Use payment, fee, tax, refund, transfer, adjustment_credit, adjustment_debit and bank. Supply one fee_due and refund_due per settlement, including zero. For multiple refunds, add refund_item_due for each refund reference. Missing targets stay open. All amounts are unsigned integer paise.</p><p>Only import synthetic or anonymized data. '+(hosted?'The hosted Python server processes up to 2,000 rows in memory.':'The local app processes your file in memory.')+'</p><button id="template">Sample CSV</button>');$('template').onclick=async()=>save('example.csv',(await (await fetch('/example')).json()).data)}
$('import').onclick=()=>$('upload').click()
$('upload').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 e.target.value=''
 if(hosted&&!confirm('Send this CSV to the hosted service? Use synthetic or anonymized records only. Maximum 2,000 rows.'))return
 if(file.size>2000000)return fail(Error('Maximum CSV size is 2 MB.'))
 await run({data:await file.text()},file.name,true)
}
$('sample').onclick=async()=>{
 try{
  const config=await (await fetch('/example')).json()
  $('files').hidden=false
  hosted=!!config.demo
  aiReady=config.gemini!==false
  suggestions=config.prompts||[]
  if(hosted){
   $('mode').textContent='Hosted · ML + SQL'+(aiReady?' + Gemini':'')
   $('processing').textContent='Hosted processing · anonymized data only · no money movement '
   $('source').title='Only use synthetic or anonymized data.'
  }
  await run({data:config.data},'SYNTHETIC SAMPLE',true,true)
 }catch(e){fail(e)}
}
$('retry').onclick=()=>$('sample').click()
window.addEventListener('DOMContentLoaded',()=>{$('files').hidden=true;$('sample').click()})
