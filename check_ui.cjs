const assert=require('node:assert/strict')
const html=require('node:fs').readFileSync('../outputs/Ariadne.html','utf8')
const source=html.split('<script>')[1].split('</script>')[0]
const elements=new Map()
function node(id){
 if(!elements.has(id))elements.set(id,{value:'',hidden:false,
 querySelector:node,querySelectorAll:()=>[],insertAdjacentHTML(){},
 click(){return this.onclick()},showModal(){},scrollIntoView(){}})
 return elements.get(id)
}
global.document={getElementById:node,querySelector:node,querySelectorAll:q=>q==='.metric'?[1,2,3,4].map(node):[],addEventListener(){}}
global.window={addEventListener(){}}
global.innerWidth=1280
eval(source+`
;(async()=>{
 assert.deepEqual(relevantChecks('Which refund amount differs from the merchant target?', ['refund','gap','risk']),['refund'])
 assert.deepEqual(relevantChecks('Refund and bank gap?', ['refund','gap','risk']),['refund','gap'])
 assert.deepEqual(relevantChecks('How unusual is this refund?', ['risk','refund']),['risk','refund'])
 assert.deepEqual(relevantChecks('Issue a refund', ['unknown']),['unknown'])
 const doc=require('./fixtures/razorpay-docs.json')
 const normalized=reconCSV(doc)
 const docReview=staticReport({data:normalized})
 assert.equal(docReview.rows[0].expected,-244684)
 assert.deepEqual(docReview.rows[0].issues,['negative_net'])
 assert.equal(docReview.details[doc.items[0].settlement_id].totals.fee,3150)
 assert.equal(docReview.details[doc.items[0].settlement_id].totals.tax,46)
 assert(auditAmounts({data:normalized,rows:docReview.rows}))
 const debit={...doc.items[3],credit:0,debit:1012}
 const reversed=staticReport({data:reconCSV({...doc,items:[...doc.items.slice(0,3),debit]})})
 assert.equal(reversed.rows[0].expected,-246708)
 const payment={type:'payment',entity_id:'pay_test',settlement_id:'setl_test',settlement_utr:'utr1',amount:100000,fee:2900,tax:400,credit:97100,debit:0,currency:'INR',settled:true,on_hold:false,created_at:1567692556,settled_at:1568176960}
 const refund={...payment,type:'refund',entity_id:'rfnd_test',debit:10000,amount:10000,credit:0,fee:0,tax:0}
 const collection={entity:'collection',count:2,items:[payment,refund]}
 const bank=['utr,paise,occurred,observed','utr1,87100,2019-09-12T12:00:00Z,2019-09-12T12:00:00Z'].join(String.fromCharCode(10))
 const pending=staticReport({data:reconCSV(collection)})
 assert(pending.rows[0].issues.includes('awaiting_bank_evidence'))
 assert.equal(staticReport({data:reconCSV(collection,bank)}).summary.matched,1)
 assert.throws(()=>reconCSV(collection,bank.replace('utr1','utr2')))
 assert.throws(()=>reconCSV({...collection,items:[payment,payment]}))
 assert.throws(()=>reconCSV({...collection,items:[payment,{...refund,type:'unknown'}]}))
 assert.match(flowPanel(pending.rows[0],pending.details.setl_test.totals),/Trace stops/)
 await $('sample').click()
 assert.equal($('error').hidden,true,$('error').textContent)
 assert.equal(selected,'SET-8121')
 assert.match($('case').innerHTML,/500.00 below/)
 console.log('Zero-gap exceptions',state.rows.filter(r=>r.issues.length&&!r.gap).length,'Total',money(state.summary.absolute_gap),arrivals)
 await launch(1)
 await run({...request,exclude:state.details[selected].candidates[0]})
 assert.equal(selected,'SET-8131')
 assert.equal(state.summary.matched,65)
 await launch(2)
 assert.match($('case').innerHTML,/data-peer="SET-8156"/)
 await launch(3)
 assert.equal(selected,'SET-8149')
 assert.equal($('arrive').hidden,false)
 await run({...request,cutoff:state.timeline[Number($('clock').value)+1]})
 assert.equal(state.rows.find(r=>r.settlement===selected).issues.length,0)
 await $('verify').click()
 assert.match($('message').innerHTML,/passed/)
 await run({data:sampleCSV},'import.csv',true)
 assert.equal($('guide').hidden,true)
 const positions=[]
 let callback
 global.requestAnimationFrame=fn=>{callback=fn;return 1}
 global.cancelAnimationFrame=()=>{callback=null}
 global.matchMedia=()=>({matches:false})
 Object.assign(node('route'),{isConnected:true,getTotalLength:()=>600,getPointAtLength:x=>({x:x+90,y:36})})
 node('bead').setAttribute=(k,v)=>{if(k==='transform')positions.push(v)}
 wireFlow()
 callback(1);callback(65)
 assert.notEqual(positions[0],positions[1])
 node('motion').click()
 assert.equal(callback,null)
 node('motion').click()
 for(let i=1;i<=72&&callback;i++){const draw=callback;callback=null;draw(65+i*64)}
 assert.equal(node('motion').textContent,'Replay trace')
 assert.equal(positions.at(-1),'translate(690 36)')
 global.matchMedia=()=>({matches:true})
 wireFlow()
 assert.equal(callback,null)
 console.log('Guided cases, verify and import passed using simulated DOM')
})()
`)

