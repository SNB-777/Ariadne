// The guide follows the real sample controls. No uploads or Gemini calls on launch.
let tourIndex=-1
const promptText='Which refund amount differs from the merchant target?'
const tourSteps=[
 ['#inspect','Would you close this settlement?','Ariadne compares bank credits, gateway records and merchant targets. Click Review refund to see what a zero bank gap can hide.'],
 ['.target[data-kind="refund"]','Check the refund target','The bank agrees with the gateway. Click the highlighted refund comparison to find the two records behind the ₹500 difference.'],
 ['.scroll','Read the highlighted rows','Compare the ₹2,000 refund target with the ₹1,500 recorded refund. This discrepancy needs review. It does not prove what the customer received.'],
 ['#ask','Ask about the evidence','Try “'+promptText+'” in the box. Press Ask to calculate the difference from the records.'],
 ['#answer','Check the answer','The refund check compares the merchant target and recorded amount. Next, see how often a bank match hides an exception.'],
 ['.panels .panel','See the whole batch','Each square represents one settlement. Nine amber squares have a zero bank gap but still need review. Open the matrix to see all 16 flagged cases.']
]
function endTour(){
 if(tourIndex<0)return
 tourIndex=-1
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
 guideStep(0)
}
function guideStep(i){
 document.querySelector('.tourFocus')?.classList.remove('tourFocus')
 tourIndex=i
 const [selector,title,body]=tourSteps[i]
 const target=document.querySelector(selector)
 if(!target||!target.getClientRects().length)return endTour()
 if(i===2){
  const evidence=state.rows.find(r=>r.settlement===selected).evidence
  target.querySelectorAll('tbody tr').forEach((tr,n)=>tr.classList.toggle('tourRecord',matches(evidence[n],'refund')))
 }
 if(i===3){
  const field=target.querySelector('input')
  if(!field.value)field.value=promptText
 }
 $('coach').hidden=false
 document.body.classList.add('guiding')
 $('stepCount').textContent='GUIDED TOUR   /   '+(i+1)+' OF '+tourSteps.length
 $('tipTitle').textContent=title
 $('tipBody').textContent=body
 $('stepBack').disabled=i===0
 $('stepNext').disabled=false
 $('stepNext').textContent=['Next →','Next →','Try a question →','Ask →','See overview →','Open matrix →'][i]
 $('skipTour').textContent=i===5?'Finish':'Skip tour'
 target.classList.add('tourFocus')
 const top=document.querySelector('header').getBoundingClientRect().height+14
 const room=innerHeight-$('coach').offsetHeight-top-42
 const y=target.getBoundingClientRect()
 window.scrollBy(0,y.top-top-Math.max(0,(room-y.height)/2))
 const focus=target.matches('button')?target:i===3?target.querySelector('input'):$('tipTitle')
 focus.focus({preventScroll:true})
}
function tourAnswer(checks){
 if(tourIndex!==3)return
 if(!checks.length){
  $('stepNext').disabled=false
  $('tipBody').textContent='The check failed. Try Ask again or skip the tour to keep exploring.'
  return
 }
 guideStep(4)
 if(!checks.includes('refund')){
  $('ask').querySelector('input').value=promptText
  $('tipBody').textContent='Your question selected a different check. Use Back to try the refund question or continue to the batch.'
 }
}
$('restartTour').onclick=startTour
$('skipTour').onclick=endTour
$('stepBack').onclick=()=>{
 if(tourIndex===1)go('story')
 if(tourIndex===5)go('cases')
 if(tourIndex>0)guideStep(tourIndex-1)
}
$('stepNext').onclick=()=>{
 switch(tourIndex){
  case 0: case 1:document.querySelector(tourSteps[tourIndex][0]).click();break
  case 2:guideStep(3);break
  case 3:$('ask').requestSubmit();break
  case 4:go('overview');guideStep(5);break
  case 5:
   endTour()
   $('review').click()
   if(!matrix)$('matrix').click()
   break
 }
}
document.addEventListener('submit',e=>{
 if(tourIndex===3&&e.target.id==='ask'){
  $('stepNext').disabled=true
  $('tipBody').textContent='Checking the selected records…'
 }
},true)
document.addEventListener('click',e=>{
 if(tourIndex<0||e.target.closest('#coach,#startTour,#restartTour'))return
 if(tourIndex===0&&e.target.closest('#inspect'))return guideStep(1)
 if(tourIndex===1&&e.target.closest('.target[data-kind="refund"]'))return guideStep(2)
 if(tourIndex===3&&e.target.closest('#ask,.assist,.prompts'))return
 if(e.target.closest('button,summary,select,input'))endTour()
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')endTour()})
