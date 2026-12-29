let flowFrame=0, motionOff=false
function flowPanel(r,t){
 const missing=t.bank===undefined
 const gross=(t.payment||0)+(t.adjustment_credit||0), costs=(t.transfer||0)+(t.adjustment_debit||0)+(t.fee||0)+(t.tax||0)+(t.refund||0)
 const mismatch=['fee','refund'].some(k=>r.issues.includes(k+'_variance'))
 const stages=[
  [t.adjustment_credit?'Inflows':'Payment',t.payment===undefined&&!gross?'No record':money(gross)],
  ['Deductions',money(costs)],['Gateway net',money(r.expected)],
  ['Bank credit',missing?(r.expected<0?'Review':'Awaiting evidence'):money(r.credited)]]
 const xs=[90,290,490,690]
 const end=missing?490:690
 const path='M90 36 C175 36 205 68 290 68 S405 36 490 36'+(missing?'':' S605 68 690 68')
 const status=r.expected<0?'Net outflow · review offsets manually':missing?'Trace stops at gateway · no bank evidence':r.gap?'Bank gap '+money(r.gap):mismatch?'Bank agrees · merchant totals differ':r.issues.length?'Bank agrees · review flags remain':'Bank and gateway agree'
 return '<section class="trace"><div class="bar"><b>Settlement trace</b><span class="spacer"></span><button id="motion">Play trace</button></div>'+
 '<svg viewBox="-10 0 800 100" aria-hidden="true"><defs><linearGradient id="thread"><stop stop-color="#70acff"/><stop offset="1" stop-color="'+(r.gap?'#ffbf66':'#66eaca')+'"/></linearGradient></defs>'+
 '<path d="M90 36 C175 36 205 68 290 68 S405 36 490 36 S605 68 690 68" stroke="#7186a5" stroke-dasharray="5 6" fill="none" stroke-width="2"/>'+
 '<path id="route" d="'+path+'" stroke="url(#thread)" fill="none" stroke-width="3"/>'+
 xs.map((x,i)=>'<g transform="translate('+x+' '+(i%2?68:36)+')"><circle r="13" fill="#102544" stroke="'+(x>end?'#8091a9':'#8ccaff')+'" stroke-width="2"/><circle r="5" fill="'+(x>end?'#8091a9':i===3&&r.gap?'#ffbf66':'#fff')+'"/></g>').join('')+
 '<g id="bead" visibility="hidden"><circle r="17" fill="#57daff" opacity=".24"/><circle r="9" fill="#82f8f0"/><circle r="5" fill="white"/></g></svg>'+
 '<div class="stations">'+stages.map(([label,value])=>'<div>'+label+'<b>'+value+'</b></div>').join('')+'</div><div class="outcome">'+status+'</div></section>'
}
function wireFlow(){
 const path=$('route'), bead=$('bead'), btn=$('motion')
 if(!path?.getTotalLength)return
 cancelAnimationFrame(flowFrame)
 const length=path.getTotalLength()
 const stops=document.querySelectorAll('.stations div')
 let running=false,elapsed=0,last=0
 function pause(){
  running=false
  cancelAnimationFrame(flowFrame)
  btn.textContent='Resume trace'
 }
 function tick(now){
  if(!path.isConnected)return
  if(last)elapsed+=Math.min(now-last,80)
  last=now
  const t=Math.min(1,elapsed/4400)
  const pos=path.getPointAtLength(length*t)
  bead.setAttribute('transform','translate('+pos.x+' '+pos.y+')')
  bead.setAttribute('visibility','visible')
  stops.forEach((s,i)=>s.classList.toggle('current',i===Math.round((pos.x-90)/200)))
  if(t<1)flowFrame=requestAnimationFrame(tick)
  else{
   running=false;btn.textContent='Replay trace'
   bead.setAttribute('visibility','hidden')
   elapsed=0
  }
 }
 function play(){
  running=true;last=0;btn.textContent='Pause trace'
  flowFrame=requestAnimationFrame(tick)
 }
 btn.onclick=()=>{motionOff=running;running?pause():play()}
 if(!motionOff&&!matchMedia('(prefers-reduced-motion: reduce)').matches)play()
}
