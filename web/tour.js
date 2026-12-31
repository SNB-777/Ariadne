// Walk through the real sample. Context help never imports files or replaces a user's batch.
let tourIndex=-1,tourBusy=false,activeSteps=[],tourSession=0,welcomeChecked=false
const promptText='Which refund amount differs from the merchant target?'
const seenKey='ariadne-guide-v4'
function welcomeTour(){
 if(welcomeChecked||!sampleMode||typeof document.body==='undefined')return
 welcomeChecked=true
 try{if(localStorage.getItem(seenKey))return}catch{}
 startTour()
}
const tourSteps=[
 ['#inspect','Why flag a matching deposit?','The bank deposit matches. Select Review refund to compare what the merchant approved with what the ledger shows.','Start review →',()=>selectCase(sampleIds[0])],
 ['.target[data-kind="refund"]','Compare the two amounts','Select the highlighted refund to trace both amounts back to their source rows.','Show records'],
 ['#case .scroll','₹500 needs review','The target is ₹2,000. The recorded refund is ₹1,500. We still need proof of what the customer received.','Try a question'],
 ['#ask','Ask about this settlement','Edit the question or press Ask. Ariadne calculates the difference using these records.','Ask'],
 ['#answer','Check the answer','Compare the answer with both source amounts. Next, see how often a bank match hides a discrepancy.','See overview',()=>go('overview')],
 ['#review','Find exceptions across the batch','64 of 80 settlements match. Nine of the 16 open cases have no bank gap. Select Review cases to open the matrix.','Open matrix',()=>{
  $('review').onclick()
  if(!matrix)$('matrix').onclick()
 }],
 ['#list .guideCredit','Two credits, one reference','Select the highlighted shared reference to trace the credits behind it.','Trace credits →',()=>{
  cluster=linkedGroups(state.rows).findIndex(g=>g.some(({r,e})=>r.settlement===sampleIds[2]&&e.kind==='bank'))
  go('connections')
 }],
 ['.branches','Compare the credits','Select the other amount. Both credits use the same reference, so check how they were allocated.','Replay a delay',()=>launch(3)],
 ['#arrive','When did the bank record arrive?','The bank record is missing. Select Show arrival to see whether the ₹41,172.76 gap closes.','Show arrival',()=>move(Number($('clock').value)+1)],
 ['#moment .figures','The gap is now ₹0','The bank entry is now visible. The settlement matches without moving money. Return to the latest records for a full investigation.','Latest batch',async()=>{
   await run({data:request.data})
   if(!request.cutoff)go('overview')
 }],
 ['#runAgent','Verify all 80 settlements','Select Run investigation. Ariadne verifies the batch and tests duplicate removals on copies.','Run investigation',()=>investigateBatch()],
 ['#agentNext','Review a proposed action','Inspect the evidence before deciding.','Review next',()=>$('agentNext').onclick()],
 ['.decision','You decide what happens','Inspect the checks. You can approve or escalate a plan later. Continue without recording a decision.','See report',()=>go('overview')],
 ['#openReport','Share the exceptions','Select View report for amounts and next steps. Save a PDF or download JSON. Guide is available on every tab.','View report',()=>showReport()]
]
function pageSteps(){
 const steps={
  story:[['#inspect','Follow the evidence','Open the selected example or switch stories below. Each one starts with a different question.'],
   ['#batchView','Check the whole batch','Open Overview to see matches and unresolved settlements.']],
  overview:[['#metrics','Read your results','Match rate is the share with no open flags. A zero bank gap can still hide a refund or fee discrepancy.'],
   [review?'#openReport':running?'#controller':$('runAgent')?'#runAgent':'#controller','Investigate and export',review?'View report opens a printable list of all exceptions. Use Review next to record a decision.':'Run investigation at the latest cutoff to verify records, test possible duplicates and prepare a printable report.'],
   ['#review','Explore the exceptions','Review cases opens the queue. Select a square for one settlement or an exception category to filter the list.']],
  cases:[['#filter','Narrow the queue','Filter by exception or search for a settlement or reference. Matrix switches between a list and cards.'],
   ['#case .trace','Trace one settlement','Select a case, then inspect the bank gap and compare the fee and refund amounts against approvals.'],
   ['.decision','Record a decision','Approve a proposed plan or mark it for escalation. The financial exception stays open.'],
   ['#ask','Ask a question','Try “How does this add up?” Press Ask to see the calculation. Gemini is optional in the Python edition.'],
   ['#case .scroll:last-child','Check the source','Compare the event time with the time each record became visible. Hover over an amount in the calculation to trace its rows.']],
  connections:[['#group','Choose a reference','This list contains identifiers used more than once. Pick a reference to see its entries.'],
   ['.branches','Compare linked entries','Select an amount to read its source. A reference may be shared by legitimate split credits.'],
   ['#linkedCase','Inspect the allocation','Open the linked settlement to compare the bank credit and ledger.'],
   ['#connections>.panel','No shared identifiers','No reference repeats in the visible records. Change the replay cutoff or check another batch.']],
  replay:[['#late','Try the late credit example','Choose Replay late credit, then Show arrival to see a missing credit become visible.'],
   ['.time','Change the cutoff','Drag the slider or use the arrows. Only records observed by this point count. Latest restores the full timeline.'],
   ['#moment','Read the result','Compare the gateway net with the bank credit. Open Review settlement to inspect the available records.']]
 }
 return steps[page].filter(([s])=>document.querySelector(s)?.getClientRects().length)
}
function endTour(){
 if(tourIndex<0)return
 tourSession++
 tourIndex=-1
 tourBusy=false
 $('coach').hidden=true
 clearSpot()
 document.body.classList.remove('guiding')
 shortPath=false
 if($('coach').contains(document.activeElement))$('guideMenu').focus({preventScroll:true})
}
async function startTour(){
 if(!sampleMode)return
 endTour()
 if(request.cutoff||request.exclude){
  await run({data:request.data},source,true,true)
  if(!sampleMode||request.cutoff||request.exclude)return
 }
 if(matrix)setMatrix(false)
 scene=0
 go('story')
 activeSteps=tourSteps
 guideStep(0)
}
// Keep the control live in its original DOM. The hole also passes pointer events.
let guideFrame=0, guideObserver, focusArea, shortPath=false
function clearSpot(){
 cancelAnimationFrame(guideFrame)
 guideFrame=0
 guideObserver?.disconnect()
 focusArea=null
 $('veil').hidden=$('spot').hidden=$('pointer').hidden=true
 document.querySelectorAll('.tourFocus,.refundOnly').forEach(el=>{
  el.classList.remove('tourFocus','refundOnly')
  el.removeAttribute('aria-describedby')
 })
}
function followSpot(){
 if(!focusArea||guideFrame)return
 guideFrame=requestAnimationFrame(()=>{
  guideFrame=0
  if(!focusArea)return
  if(!focusArea.isConnected||!focusArea.getClientRects().length){
   if(!tourBusy)endTour()
   return
  }
  placeCoach(false)
 })
}
function spotlight(target,full,i){
 let area=target
 // Include nearby evidence where it helps explain the action.
 if(full){
  const group={0:'.hero>div:first-child',5:'#coverage .panel',7:'.map',8:'.time',10:'#controller>.row',11:'#controller>.row',13:'#controller>.row'}
  if(group[i])area=document.querySelector(group[i])||target
 }
 focusArea=area
 $('veil').hidden=$('spot').hidden=false
 placeCoach(true)
 if(typeof ResizeObserver!=='undefined'){
  guideObserver??=new ResizeObserver(followSpot)
  guideObserver.observe(area)
  guideObserver.observe($('coach'))
 }
}
function placeCoach(center){
 const card=$('coach'),spot=$('spot'),pointer=$('pointer')
 const active=document.querySelector('.tourFocus')
 if(!active||!focusArea)return
 const viewport=window.visualViewport
 const width=Math.min(document.documentElement.clientWidth,viewport?.width||innerWidth)
 const height=viewport?.height||innerHeight,base=viewport?.offsetTop||0
 const w=card.offsetWidth,h=card.offsetHeight,edge=12,gap=24
 const bound=(v,a,b)=>Math.max(a,Math.min(v,b))
 const room=height-h-gap-2*edge
 let box=focusArea.getBoundingClientRect()
 const sideRoom=b=>Math.max(width-b.right,b.left)>w+gap+edge+8
 if(box.height>room-16&&!sideRoom(box)&&active!==focusArea)box=active.getBoundingClientRect()
 const side=sideRoom(box)
 const maxHeight=side?height-2*edge:Math.max(44,room)
 const bh=Math.min(box.height+16,maxHeight)
 if(center){
  const margin=Math.max(edge,(height-bh-(side?0:h+gap))/2)
  const above=!side&&box.top-base>h+gap+edge+8&&box.bottom-base<height-20
  const fits=box.top-base>edge+8&&box.bottom-base<height-edge-8&&(side||above||box.bottom-base<room)
  if(!fits){
   const shift=Math.round(box.top-base-8-margin)
   window.scrollBy({top:shift,behavior:'instant'})
   const after=(focusArea.getBoundingClientRect())
   box=after.height>room-16&&!sideRoom(after)?active.getBoundingClientRect():after
  }
 }
 const x=bound(box.left-8,8,width-8),r=bound(box.right+8,x+1,width-8)
 const y=bound(box.top-8,base+8,base+height-8),b=bound(box.top-8+bh,y+1,base+height-8)
 const cx=(x+r)/2,cy=(y+b)/2
 const radius=Math.min(14,(r-x)/2,(b-y)/2)
 const px=n=>Math.round(n)+'px'
 Object.assign(spot.style,{left:px(x),top:px(y),width:px(r-x),height:px(b-y)})
 const cut='M '+x+' '+(y+radius)+' Q '+x+' '+y+' '+(x+radius)+' '+y+
  ' H '+(r-radius)+' Q '+r+' '+y+' '+r+' '+(y+radius)+' V '+(b-radius)+
  ' Q '+r+' '+b+' '+(r-radius)+' '+b+' H '+(x+radius)+' Q '+x+' '+b+' '+x+' '+(b-radius)+' Z'
 $('veil').style.clipPath='path(evenodd, "M 0 0 H '+innerWidth+' V '+innerHeight+' H 0 Z '+cut+'")'
 let left,top,ax,ay
 if(side){
  const right=width-r>=x
  left=right?r+gap:x-gap-w
  top=bound(cy-h/2,base+edge,base+height-h-edge)
  ax=right?left:left+w
  ay=bound(cy,top+28,top+h-28)
 }else{
  const below=b+gap+h<=base+height-edge||y-base<h+gap+edge
  left=bound(cx-w/2,edge,width-edge-w)
  top=bound(below?b+gap:y-gap-h,base+edge,base+height-h-edge)
  ax=bound(cx,left+28,left+w-28)
  ay=below?top:top+h
 }
 Object.assign(card.style,{left:px(left),top:px(top)})
 pointer.hidden=box.bottom<base||box.top>base+height
 Object.assign(pointer.style,{left:px(ax),top:px(ay)})
}
window.addEventListener('scroll',followSpot,{passive:true,capture:true})
function resizeSpot(){
 if(!focusArea)return
 cancelAnimationFrame(guideFrame)
 guideFrame=requestAnimationFrame(()=>{guideFrame=0;placeCoach(true)})
}
window.addEventListener('resize',resizeSpot)
window.visualViewport?.addEventListener('resize',resizeSpot)
window.visualViewport?.addEventListener('scroll',followSpot)
function guideStep(i){
 clearSpot()
 tourIndex=i
 const [selector,title,body,label]=activeSteps===tourSteps&&i===10&&review?
  ['#controller','Batch verified','This batch already has a verified investigation. Continue to inspect the proposed actions.','See plans']:activeSteps[i]
 if(activeSteps===tourSteps&&i===6){
  const items=[...$('list').querySelectorAll('.item')]
  const target=items.find(el=>el.dataset.settlement===sampleIds[2])
  if(target){
   target.classList.add('guideCredit')
   const list=$('list')
   list.scrollTop+=target.getBoundingClientRect().top-list.getBoundingClientRect().top-(list.clientHeight-target.offsetHeight)/2
  }
 }
 const target=document.querySelector(selector)
 if(!target||!target.getClientRects().length)return endTour()
 const full=activeSteps===tourSteps
 if(full&&i===2){
  target.classList.add('refundOnly')
  const evidence=state.rows.find(r=>r.settlement===selected).evidence
  target.querySelectorAll('tbody tr').forEach((tr,n)=>tr.classList.toggle('tourRecord',matches(evidence[n],'refund')))
 }
 if(full&&i===3){
  const field=target.querySelector('input')
  if(!field.value)field.value=promptText
 }
 $('coach').hidden=false
 $('coach').scrollTop=0
 $('shortTour').hidden=!full||i!==0
 $('tourProgress').firstElementChild.style.width=100*(shortPath?i-9:i+1)/(shortPath?4:activeSteps.length)+'%'
 document.body.classList.add('guiding')
 const [chapter,start,stop]=!full?[(headings[page]||'Home').toUpperCase(),0,activeSteps.length]:
  i<5?['REFUND CHECK',0,5]:i<10?['TRACE EVIDENCE',5,10]:['BATCH REPORT',10,14]
 $('stepCount').textContent=chapter+'   /   '+(i-start+1)+' OF '+(stop-start)
 $('tipTitle').textContent=title
 $('tipBody').textContent=body
 if(full&&i===3&&target.querySelector('input').value!==promptText)$('tipBody').textContent='Edit your question or press Ask to check the selected records.'
 if(full&&i===11){
  const count=review.items.filter(x=>x.preview).length
  $('tipBody').textContent=(count?count+' duplicate previews balance individual cases. ':'')+'Select the next open case to see the evidence and proposed action.'
 }
 $('stepBack').hidden=i===0
 $('stepBack').disabled=i===0
 $('stepNext').disabled=false
 $('stepNext').textContent=label||((i===activeSteps.length-1)?'Done':'Next →')
 $('skipTour').textContent='Skip tour'
 target.classList.add('tourFocus')
 target.setAttribute('aria-describedby','tipTitle tipBody')
 spotlight(target,full,i)
 const focus=target.matches('button')?target:full&&i===3?target.querySelector('input'):$('tipTitle')
 focus.focus({preventScroll:true})
 if(full&&i===0)try{localStorage.setItem(seenKey,'seen')}catch{}
}
function tourAnswer(checks){
 if(activeSteps!==tourSteps||tourIndex!==3)return
 if(!checks.length){
  $('stepNext').disabled=false
  $('tipBody').textContent='The check failed. Try Ask again or skip the tour to keep exploring.'
  return
 }
 guideStep(4)
 if(!checks.includes('refund'))$('tipBody').textContent='Your question selected a different check. Use Back to try the refund question or continue to the batch.'
}
async function tourTransition(next,action){
 if(tourBusy)return
 const session=tourSession
 tourBusy=true
 $('stepNext').disabled=$('stepBack').disabled=true
 if(action)$('stepNext').textContent='Working…'
 try{
  if(action)await action()
  if(session!==tourSession)return
  if(next>=activeSteps.length)return endTour()
  if(!$('error').hidden)return endTour()
  guideStep(next)
 }catch(e){if(session===tourSession){endTour();fail(e)}}
 finally{if(session===tourSession)tourBusy=false}
}
function advanceTour(){
 if(tourIndex<0||tourBusy)return
 if(activeSteps===tourSteps&&tourIndex===3)return $('ask').requestSubmit()
 const action=activeSteps===tourSteps&&tourIndex===10&&review?null:activeSteps[tourIndex][4]
 return tourTransition(tourIndex+1,action)
}
$('stepNext').onclick=advanceTour
$('stepBack').onclick=()=>{
 if(tourIndex<=0)return
 if(shortPath&&tourIndex===10){shortPath=false;return tourTransition(0,()=>go('story'))}
 const back={
  1:()=>go('story'),5:()=>go('cases'),6:()=>go('overview'),
  7:()=>go('cases'),8:()=>go('connections'),9:()=>launch(3),
  10:async()=>{await launch(3);await move(Number($('clock').value)+1)},
  11:()=>go('overview'),12:()=>go('overview'),13:()=>go('cases')
 }
 return tourTransition(tourIndex-1,activeSteps===tourSteps?back[tourIndex]:null)
}
$('shortTour').onclick=()=>{
 if(tourIndex!==0||tourBusy)return
 shortPath=true
 tourTransition(10,()=>go('overview'))
}
$('restartTour').onclick=startTour
$('skipTour').onclick=endTour
$('guideMenu').onclick=()=>{
 endTour()
 const title=headings[page]||'Home'
 modal('Guide · '+title,`<p>Choose a walkthrough. You can stop at any time.</p>
 <div class="guideChoices"><button id="hereTour" class="primary">Guide me on this page</button>
 ${sampleMode?'<button id="fullTour">Full sample tour</button>':''}</div>
 <details><summary>Import a batch</summary><p>Open Batch → Import CSV for a combined file. For separate sources choose Razorpay JSON and add bank credits and merchant targets. Include all pages. Missing evidence leaves cases open.</p>
 <p>${hosted?'Use anonymized data only. The hosted service processes records on the server.':'Use synthetic or anonymized records.'} Importing replaces the current view. Save your report first.</p></details>
 <details><summary>Ask Ariadne</summary><p>Choose a settlement, select Ask Ariadne, type “How does this add up?” and press Ask. The answer uses that settlement’s records. Leave optional Gemini off for private questions.</p></details>
 <details><summary>Verify and export</summary><p>Open Overview at the latest cutoff and exit any preview. Select Run investigation → View report → Print / Save PDF. Batch → Export evidence includes the underlying records. Batch → Verify batch rechecks the current view.</p></details>
 ${sampleMode?'':'<p>For the full walkthrough, save your work first and choose Batch → Sample batch.</p>'}`)
 $('hereTour').onclick=()=>{
  $('close').click()
  activeSteps=pageSteps()
  if(activeSteps.length)guideStep(0)
 }
 if(sampleMode)$('fullTour').onclick=()=>{$('close').click();startTour()}
}
document.addEventListener('submit',e=>{
 if(activeSteps===tourSteps&&tourIndex===3&&e.target.id==='ask'){
  $('stepNext').disabled=true
  $('tipBody').textContent='Checking the selected records…'
 }
},true)
document.addEventListener('click',e=>{
 if(tourIndex<0||e.target.closest('#coach,#startTour,#restartTour'))return
 if(activeSteps===tourSteps){
  if(tourIndex===3&&e.target.closest('#ask,.assist,.prompts'))return
  if(tourIndex===7&&e.target.closest('[data-branch]')){
   const button=e.target.closest('[data-branch]')
   $('tipBody').textContent=button.querySelector('b').textContent+' belongs to '+linkedGroups(state.rows)[cluster][Number(button.dataset.branch)].r.settlement+'. A shared bank reference alone cannot prove a duplicate.'
   return
  }
  if(tourIndex===12&&e.target.closest('.decision summary'))return
  if([0,1,5,6,8,10,11,13].includes(tourIndex)&&e.target.closest(activeSteps[tourIndex][0])){
   e.preventDefault()
   e.stopPropagation()
   if(!tourBusy)advanceTour()
   return
  }
 }
 if(e.target.closest('button,summary,select,input'))endTour()
},true)
$('veil').onclick=endTour
document.addEventListener('keydown',e=>{
 if(tourIndex<0)return
 if(e.key==='Escape')return endTour()
 if(e.key!=='Tab')return
 const target=document.querySelector('.tourFocus')
 const controls='button,input,select,summary,[tabindex="0"]'
 const choices=[target,...target?.querySelectorAll(controls)||[],...$('coach').querySelectorAll('button')]
  .filter(el=>el?.matches(controls)&&!el.disabled&&el.getClientRects().length)
 if(!choices.length)return
 const pos=choices.indexOf(document.activeElement)
 const next=pos<0?(e.shiftKey?choices.length-1:0):(pos+(e.shiftKey?-1:1)+choices.length)%choices.length
 e.preventDefault()
 choices[next].focus({preventScroll:true})
})
