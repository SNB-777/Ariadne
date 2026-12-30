// Walk through the real sample. Context help never imports files or replaces a user's batch.
let tourIndex=-1,tourBusy=false,activeSteps=[],tourSession=0,welcomeChecked=false
const promptText='Which refund amount differs from the merchant target?'
const seenKey='ariadne-guide-v3'
function welcomeTour(){
 if(welcomeChecked||!sampleMode||typeof document.body==='undefined')return
 welcomeChecked=true
 try{if(localStorage.getItem(seenKey))return}catch{}
 startTour()
}
const tourSteps=[
 ['#inspect','Why check a matching deposit?','Ariadne compares the payment ledger, bank credits and merchant approvals. Select Review refund to find the ₹500 difference.','Review refund',()=>selectCase(sampleIds[0])],
 ['.target[data-kind="refund"]','Compare the two amounts','The bank matches the gateway. Select the refund comparison to see which records disagree.','Show records'],
 ['#case .scroll','Read the source rows','The merchant approved ₹2,000. The ledger shows ₹1,500. These rows explain the difference, but cannot prove what the customer received.','Try a question'],
 ['#ask','Ask about this settlement','We filled in a refund question. Edit it or press Ask. The app calculates the answer from the selected records.','Ask'],
 ['#answer','Check the answer','Look for the recorded amount and merchant target. Next, check the entire batch for exceptions.','See overview',()=>go('overview')],
 ['#review','Find exceptions across the batch','64 of 80 settlements match. Nine of the 16 open cases have no bank gap. Select Review cases to open the matrix.','Open matrix',()=>{
  $('review').onclick()
  if(!matrix)$('matrix').onclick()
 }],
 ['#cases aside .bar','Scan the case matrix','Each card shows one settlement. Use the filter to narrow the queue or select a card to see the evidence. Next, trace a repeated reference.','Connections',()=>{cluster=0;go('connections')}],
 ['.branches','Follow a shared reference','Choose either amount to inspect its source. Two credits share an identifier. Check their allocation before assuming a duplicate.','Replay a delay',()=>launch(3)],
 ['#arrive','When did the bank record arrive?','The credit is absent at this point in time. Select Show arrival to advance one observation.','Show arrival',()=>move(Number($('clock').value)+1)],
 ['#moment','A late credit closes the gap','The bank entry is now visible. The settlement matches without moving money. Return to the latest records for a full investigation.','Latest batch',async()=>{
   await run({data:request.data})
   if(!request.cutoff)go('overview')
 }],
 ['#runAgent','Verify all 80 settlements','Run investigation checks the batch again and tests possible duplicate corrections on separate copies. No source records change.','Run investigation',()=>investigateBatch()],
 ['#agentNext','Review a proposed action','Inspect the evidence before deciding.','Review next',()=>$('agentNext').onclick()],
 ['.decision','You decide what happens','Approve a plan, mark it for escalation or leave it pending. Decisions stay in this browser. Nothing is sent. Continue to see the report.','See report',()=>go('overview')],
 ['#openReport','Share the exceptions','View report lists open cases, amounts and next steps. Print or save a PDF, or download JSON. Use Guide on any page to revisit the steps.','View report',()=>showReport()]
]
function pageSteps(){
 const steps={
  story:[['#inspect','Follow the evidence','Open the selected example or switch stories below. Each one starts with a different question.'],
   ['#batchView','Check the whole batch','Open Overview to see matches and unresolved settlements.']],
  overview:[['#metrics','Read your results','Match rate is the share with no open flags. A zero bank gap can still hide a refund or fee discrepancy.'],
   [review?'#openReport':running?'#controller':$('runAgent')?'#runAgent':'#controller','Investigate and export',review?'View report opens a printable list of all exceptions. Use Review next to record a decision.':'Run investigation at the latest cutoff to verify records, test possible duplicates and prepare a printable report.'],
   ['#review','Explore the exceptions','Review cases opens the queue. Select a square for one settlement or an exception category to filter the list.']],
  cases:[['#filter','Narrow the queue','Filter by exception or search for a settlement or reference. Matrix switches between a list and cards.'],
   ['#case','Trace one settlement','Select a case, then inspect the bank gap and compare the fee and refund amounts against approvals.'],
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
 document.querySelector('.tourFocus')?.classList.remove('tourFocus')
 document.body.classList.remove('guiding')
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
function placeCoach(target){
 const top=document.querySelector('header').getBoundingClientRect().height+16
 const room=innerHeight-$('coach').offsetHeight-top-42
 const y=target.getBoundingClientRect()
 if(y.top<top||y.bottom>top+room)window.scrollBy(0,y.top-top-Math.max(0,(room-y.height)/2))
}
function guideStep(i){
 document.querySelector('.tourFocus')?.classList.remove('tourFocus')
 tourIndex=i
 const [selector,title,body,label]=activeSteps===tourSteps&&i===10&&review?
  ['#controller','Batch verified','This batch already has a verified investigation. Continue to inspect the proposed actions.','See plans']:activeSteps[i]
 const target=document.querySelector(selector)
 if(!target||!target.getClientRects().length)return endTour()
 const full=activeSteps===tourSteps
 if(full&&i===2){
  const evidence=state.rows.find(r=>r.settlement===selected).evidence
  target.querySelectorAll('tbody tr').forEach((tr,n)=>tr.classList.toggle('tourRecord',matches(evidence[n],'refund')))
 }
 if(full&&i===3){
  const field=target.querySelector('input')
  if(!field.value)field.value=promptText
 }
 $('coach').hidden=false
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
 placeCoach(target)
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
 const back={
  1:()=>go('story'),5:()=>go('cases'),6:()=>go('overview'),
  7:()=>go('cases'),8:()=>go('connections'),9:()=>launch(3),
  10:async()=>{await launch(3);await move(Number($('clock').value)+1)},
  11:()=>go('overview'),12:()=>go('overview'),13:()=>go('cases')
 }
 return tourTransition(tourIndex-1,activeSteps===tourSteps?back[tourIndex]:null)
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
  if(tourIndex===7&&e.target.closest('[data-branch]'))return
  if([0,1,5,8,10,11,13].includes(tourIndex)&&e.target.closest(activeSteps[tourIndex][0])){
   e.preventDefault()
   e.stopPropagation()
   if(!tourBusy)advanceTour()
   return
  }
 }
 if(e.target.closest('button,summary,select,input'))endTour()
},true)
document.addEventListener('keydown',e=>{if(e.key==='Escape')endTour()})
window.addEventListener('resize',()=>{
 const el=document.querySelector('.tourFocus')
 if(el)placeCoach(el)
})
