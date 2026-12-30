let scene=0, page='story', cluster=0
function story(){
 const by=id=>state.rows.find(r=>r.settlement===id)
 const first=by(sampleIds[0]), duplicate=by(sampleIds[1]), shared=[by(sampleIds[2]),by('SET-8156')]
 const payments=duplicate.evidence.filter(e=>e.kind==='payment')
 const refund=state.details[first.settlement].totals
 const difference=refund.refund_due-refund.refund
 const compact=n=>money(n).replace(/\.00$/,'')

 const stories=[
 [first,`${compact(first.gap)} bank gap.`,`${compact(difference)} refund gap.`,`The merchant expected a ${compact(refund.refund_due)} refund. The ledger shows ${compact(refund.refund)}. The bank credit matches the gateway exactly.`,'Review refund','Refund check','Expected refund','Recorded refund','Refund below target',refund.refund_due,refund.refund],
 [duplicate,'One payment.','Two entries.','The same payment appears twice. Preview the effect of excluding one copy while keeping the original records intact.','Preview correction','Payment check','Payment entry','Second entry','Bank gap',payments[0].paise,payments[1].paise],
 [shared[0],'Two settlements.','One bank reference.','Two separate credits share a reference. Follow the evidence before deciding whether either belongs elsewhere.','Explore links','Reference check','First credit','Second credit','Shared reference',shared[0].credited,shared[1].credited]]
 const [r,h,h2,copy,cta,title,a,b,out,x,y]=stories[scene]
 const value=scene===2?esc(r.evidence.find(e=>e.kind==='bank').reference):money(scene===0?difference:Math.abs(r.gap))
 return `<section class="hero"><div><div class="label">Settlement investigations · Sample</div><h1>${h}<br><span>${h2}</span></h1><p>${copy}</p><div class="row"><button class="blue" id="inspect">${cta} &nbsp; →</button><button id="batchView">Investigate batch ↗</button></div>
 <button id="startTour"><svg viewBox="0 0 24 24" width="19" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path fill="currentColor" stroke="none" d="M10 7l7 5-7 5z"/></svg>Start guided tour <small>60 sec</small></button></div>
<canvas id="silk" aria-hidden="true"></canvas>
 <section class="ledger3" aria-label="${title}">
 <div class="sheet"><div class="row between"><small>${title}</small><small>0${scene+1} / 03</small></div>
 ${[a,b].map((txt,i)=>`<div class="sums"><span>${txt}</span><b>${money(i?y:x)}</b></div><div class="meter" aria-hidden="true"><i style="width:${100*(i?y:x)/Math.max(x,y)}%"></i></div>`).join('')}</div>
 <div class="stamp row between"><div><small>${out}</small><strong>${value}</strong></div><div class="detail">${scene===0?'Bank credit<br>'+money(first.credited):scene===1?'Preview only':'Check allocation'}</div></div>
 </section></section>

 <section class="journey">${['Hidden refund','Duplicate entry','Linked credits'].map((n,i)=>`<button class="${scene===i?'on':''}" data-scene="${i}"><i>0${i+1}</i><div><b>${n}</b><span>${['Compare merchant and ledger','Test a correction safely','Follow a shared reference'][i]}</span></div></button>`).join('')}</section>`
}
let stopSurface=()=>{}
function surface(){
 stopSurface()
 const canvas=document.getElementById('silk')
 if(!canvas?.getContext)return
 const stage=canvas.parentElement,stack=stage.querySelector('.ledger3'),ctx=canvas.getContext('2d')
 if(!ctx)return
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)')
 let x=0,y=0,tx=0,ty=0,frame=0,w,h,ratio
 const clamp=n=>Math.max(-1,Math.min(1,n))
 // Project a ribbon twisted around its longitudinal axis into the hero.
 function paint(){
  ctx.clearRect(0,0,w,h)
  const small=w<960,W=small?w*1.35:w,H=small?420:h
  const originX=small?w*.53:w*.70,originY=small?h-207:h*.5
  const yaw=x*.14,pitch=y*.21,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  const color=ctx.createLinearGradient(originX-W*.39,0,originX+W*.4,0)
  ;[[0,'#b4e0ff'],[.22,'#4773f8'],[.49,'#1ad3ca'],[.77,'#2740e7'],[1,'#9e70ff']].forEach(([n,c])=>color.addColorStop(n,c))
  const uSteps=170, vertices=[]
  for(let i=0;i<=uSteps;i++){
   const t=i/uSteps,U=t-.59
   const a=U*10+x*.5+scene*.32
   const X=U*W*1.18, Y=H*(.33*Math.sin(7.9*U+.3+scene*.38)+.057*Math.cos(a*2)), Z=H*.32*Math.cos(8*U)
   const twist=U*11+.28*Math.cos(a)+.48+y*.53
   const span=H*(.19+.065*Math.sin(12*U+.8))
   vertices.push([X,Y,Z,Math.cos(twist)*span,Math.sin(twist)*span])
  }
  ctx.lineCap='round'
  const lines=84
  for(let j=0;j<=lines;j++){
   const v=j/lines*2-1
   ctx.beginPath()
   for(let i=0;i<=uSteps;i++){
    const [X,Y,Z,dy,dz]=vertices[i]
    const Y1=Y+v*dy, Z1=Z+v*dz
    const X2=cy*X+sy*Z1,Z2=cy*Z1-sy*X
    const Y2=cp*Y1-sp*Z2, depth=cp*Z2+sp*Y1
    const scale=1/(1-depth/Math.max(1000,W*1.1))
    const px=originX+X2*scale+x*W*.026,py=originY+Y2*scale+y*H*.09
    if(!i)ctx.moveTo(px,py);else ctx.lineTo(px,py)
   }
   ctx.globalAlpha=.28+.25*Math.abs(v)
   ctx.lineWidth=j%6===0?1.4:.8
   ctx.strokeStyle=color;ctx.stroke()
  }
  ctx.globalAlpha=1
  stack.style.transform=`perspective(1150px) rotateY(${-10+x*9}deg) rotateX(${5-y*8}deg) rotateZ(-3deg) translate3d(${x*9}px,${y*7}px,0)`
 }
 function fit(){
  const box=canvas.getBoundingClientRect()
  w=box.width;h=box.height;ratio=Math.min(2,devicePixelRatio||1)
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
  ctx.setTransform(ratio,0,0,ratio,0,0)
  paint()
 }
 function animate(){
  frame=0
  x+=(tx-x)*.13;y+=(ty-y)*.13
  if(Math.abs(x-tx)+Math.abs(y-ty)<.002){x=tx;y=ty}
  else frame=requestAnimationFrame(animate)
  paint()
 }
 function move(e){
  if(reduce.matches||e.pointerType==='touch')return
  const box=canvas.getBoundingClientRect()
  tx=clamp(2*(e.clientX-box.left)/w-1)
  ty=clamp(2*(e.clientY-box.top)/h-1)
  if(!frame)frame=requestAnimationFrame(animate)
 }
 function rest(){
  tx=ty=0
  if(reduce.matches){cancelAnimationFrame(frame);frame=x=y=0;paint()}
  else if(!frame&&(x||y))frame=requestAnimationFrame(animate)
 }
 const watcher=new ResizeObserver(fit)
 watcher.observe(canvas)
 stage.addEventListener('pointermove',move)
 stage.addEventListener('pointerleave',rest)
 reduce.addEventListener('change',rest)
 fit()
 stopSurface=()=>{
  watcher.disconnect();cancelAnimationFrame(frame);reduce.removeEventListener('change',rest)
  stage.removeEventListener('pointermove',move);stage.removeEventListener('pointerleave',rest)
  stopSurface=()=>{}
 }
}

const headings={overview:'Batch overview',cases:'Settlement review',connections:'Shared references',replay:'Evidence replay'}
function go(next,scroll=true){
 if(!state)return
 if(page==='cases'&&next!=='cases'&&$('motion')?.textContent==='Pause trace')$('motion').click()
 stopSurface()
 page=next
 $('snapshot').hidden=page==='replay'||Number($('clock').value)>=state.timeline.length-1
 $('story').hidden=page!=='story'
 $('workspace').hidden=page==='story'
 $('heading').textContent=headings[page]||''
 for(const id of Object.keys(headings))$(id).hidden=page!==id
 document.querySelectorAll('[data-page]').forEach(b=>{
  if(b.dataset.page===page)b.setAttribute('aria-current','page')
  else b.removeAttribute('aria-current')
 })
 if(page==='story'){
  $('story').innerHTML=story()
  $('inspect').onclick=async()=>{
   if(scene===2){cluster=0;go('connections');return}
   const id=sampleIds[scene]
   selectCase(id)
   if(scene===1)await run({...request,exclude:state.details[id].candidates[0]})
  }
  $('startTour').onclick=startTour
  $('batchView').onclick=()=>go('overview')
  document.querySelectorAll('[data-scene]').forEach(b=>b.onclick=()=>{
   scene=Number(b.dataset.scene)
   go('story',false)
   document.querySelector('[data-scene="'+scene+'"]').focus({preventScroll:true})
  })
  surface()
 }
 if(page==='overview'){coverage();controllerView()}
 if(page==='connections')connections()
 if(page==='replay'){updateArrival();replay()}
 if(scroll)window.scrollTo?.(0,0)
}
function refreshPages(reset){
 $('restartTour').hidden=!sampleMode
 if(reset&&matrix)setMatrix(false)
 if(tourIndex>=0)endTour()

 const {total,matched}=state.summary
 $('caseCount').textContent=total-matched
 $('caseCount').hidden=total===matched
 $('caseCount').title='Settlements needing review'
 $('batchName').textContent=sampleMode?'Synthetic sample':source
 $('batchSize').textContent=state.records+' records · '+total+(total===1?' settlement':' settlements')

 $('loading').hidden=true
 if(reset){scene=cluster=0;page=sampleMode?'story':'overview'}
 const historical=Number($('clock').value)<state.timeline.length-1
 $('snapshot').innerHTML='Historical view · '+date(request.cutoff||state.timeline.at(-1))+' IST <button id="restore">Return to latest</button>'
 $('restore').onclick=()=>$('latest').click()
 if(page==='story'&&(historical||state.prior))page='cases'
 go(page,reset)
}
function coverage(){
 const {summary:s,rows}=state
 const flags=rows.filter(r=>r.issues.length)
 const zero=flags.filter(r=>!r.gap).length
 const issues=Object.entries(s.exceptions).sort((a,b)=>b[1]-a[1])
 const dots=rows.map((r,i)=>{
  const label=status(r)+' · '+date(r.evidence[0].occurred)+' IST · '+r.settlement
  return `<button class="${!r.issues.length?'':r.gap?'gap':'hidden'}" title="${esc(label)}" aria-label="${esc(label)}" data-row="${i}"></button>`
 }).join('')
 $('coverage').innerHTML=`<div class="panels"><section class="panel">
 <div class="row between"><h2>Settlement coverage</h2><button id="review">Review cases →</button></div>
 <div class="dots">${dots}</div>
 <div class="key"><span style="--c:#3870e9">${s.matched} matched</span><span style="--c:#e89123">${zero} zero-gap flags</span><span style="--c:#b5484d">${flags.length-zero} bank gaps</span></div>
 <p>Select a square to inspect its settlement.</p></section>
 <section class="panel"><h2>What needs attention</h2>
 ${issues.map(([key,n])=>`<button class="category" data-filter="${key}">${names[key]}<span><i style="width:${100*n/flags.length}%"></i></span>${n} ›</button>`).join('')||'<p>No open exceptions at this cutoff.</p>'}
 ${issues.length?'<p>A settlement can have several flags.</p>':''}</section></div>
 <div class="feature ink row between"><div><small>Evidence replay</small><h2>${sampleMode?'When did the missing credit arrive?':'What was known at each point in time?'}</h2></div><button id="playback">Open replay →</button></div>`
 $('playback').onclick=()=>sampleMode?launch(3):go('replay')
 const show=key=>{
  $('search').value='';$('filter').value=key
  $('filter').onchange();go('cases')
 }
 $('review').onclick=()=>show(flags.length?'open':'all')
 document.querySelectorAll('[data-row]').forEach(b=>b.onclick=()=>selectCase(rows[b.dataset.row].settlement))
 document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>show(b.dataset.filter))
}
// Match the engine's (event kind, reference) grouping. Never infer transfers.
function linkedGroups(rows){
 const groups=new Map()
 for(const r of rows)for(const e of r.evidence){
  if(!e.also_linked.length)continue
  const key=JSON.stringify([e.kind,e.reference])
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push({r,e})
 }
 return [...groups.values()].sort((a,b)=>Number(b[0].e.kind==='bank')-Number(a[0].e.kind==='bank'))
}
function connections(){
 const groups=linkedGroups(state.rows)
 if(!groups.length){
  $('connections').innerHTML='<div class="panel">No repeated references in the visible records.</div>'
  return
 }
 if(cluster>=groups.length)cluster=0
 const items=groups[cluster], {reference,kind}=items[0].e
 const count=new Set(items.map(x=>x.r.settlement)).size
 const labels=groups.map((g,i)=>`<option value="${i}" ${i===cluster?'selected':''}>${g[0].e.kind} · ${esc(g[0].e.reference)}</option>`)
 $('connections').innerHTML=`<div class="row between"><p>${groups.length} repeated reference${groups.length===1?'':'s'} · Select an entry to inspect it</p>
 <select id="group" aria-label="Repeated reference">${labels.join('')}</select></div>
 <div class="map ink"><section><small>${kind==='bank'?'Bank reference':esc(kind)+' reference'}</small>
 <h2>${esc(reference)}</h2><p>${items.length} entries across ${count} settlement${count===1?'':'s'}</p>
 <div class="branches">${items.map(({e},i)=>`<button data-branch="${i}"><small>${date(e.observed)} IST</small><b>${money(e.paise)}</b></button>`).join('')}</div>
 <p>Lines show shared identifiers. They do not establish a transfer or duplicate.</p></section>
 <section id="record"></section></div>`
 $('group').onchange=e=>{cluster=Number(e.target.value);connections();$('group').focus()}
 function inspect(index){
  const {r,e}=items[index], candidate=state.details[r.settlement].candidates.includes(e.row_id)
  document.querySelectorAll('[data-branch]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
  $('record').innerHTML=`<small>Source record · ${index+1} of ${items.length}</small><h2>${money(e.paise)}</h2>
   <p>${esc(r.settlement)}<br>${esc(e.row_id)}</p><p>${candidate?'The ID, amount and event time repeat. Preview excluding this copy in Cases.':count>1?'Check how this reference was allocated across the linked settlements.':'Compare the amount and event time before excluding a copy.'}</p>
   <button id="linkedCase">Review settlement →</button>`
  $('linkedCase').onclick=()=>selectCase(r.settlement)
 }
 document.querySelectorAll('[data-branch]').forEach((b,i)=>b.onclick=()=>inspect(i))
 inspect(0)
}
function replay(){
 const r=state.rows.find(x=>x.settlement===selected)||state.rows[0]
 if(!r){$('moment').textContent='No evidence at this cutoff.';return}
 const t=state.details[r.settlement].totals
 const delay=r.evidence.find(e=>e.kind==='bank'&&Date.parse(e.observed)>Date.parse(e.occurred))
 const timing=delay?`<p>Bank credit dated ${date(delay.occurred)} IST · first visible ${date(delay.observed)} IST</p>`:''
 $('moment').innerHTML=`<small>${esc(r.settlement)} · ${r.evidence.length} records visible</small>
 <h2>${status(r)}</h2><div class="figures">
 <div>Gateway net<b>${money(r.expected)}</b></div><div>Bank credit<b>${t.bank===undefined?'Awaiting':money(r.credited)}</b></div><div>Bank gap<b>${money(r.gap)}</b></div></div>
 <p>${esc(state.details[r.settlement].notes.join(' '))}</p>${timing}
 <button id="viewMoment">Review settlement →</button>`
 $('viewMoment').onclick=()=>selectCase(r.settlement)
}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page))
$('home').onclick=()=>{
 if(!state)return
 if(!sampleMode)return go('overview')
 if(request.cutoff||request.exclude)return run({data:request.data},source,true,true)
 scene=0;go('story')
}
$('question').onclick=()=>{
 if(!state)return
 if(page==='story')selectCase(sampleIds[scene])
 else if(page==='connections'&&document.querySelector('#linkedCase'))$('linkedCase').click()
 else if(page==='replay')$('viewMoment')?.click()
 else go('cases')
 if(!selected&&state.rows.length)selectCase(state.rows[0].settlement)
 $('ask')?.querySelector('input').focus()
 $('ask')?.scrollIntoView({block:'center'})
}
document.addEventListener('click',e=>{
 if(!e.target.closest('#files summary'))$('files').open=false
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('files').open){
  $('files').open=false
  $('files').querySelector('summary').focus()
 }
})
document.addEventListener('focusin',e=>{
 if(!e.target.closest('#files'))$('files').open=false
})
