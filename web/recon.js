// A Razorpay reconciliation collection is gateway evidence only.
function reconCSV(collection,bankText='',merchantText=''){
 const {items,count,entity}=collection||{}
 if(entity!=='collection'||!Array.isArray(items)||!items.length||count!==items.length)
  throw Error('Expected a Razorpay Settlement Recon collection with a matching count.')
 const lines=['row_id,settlement,kind,reference,paise,occurred,observed']
 const valid=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(s)
 const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e11
 const seen=new Set(),utrs=new Map(),settlements=new Map()
 items.forEach((x,i)=>{
  const fail=reason=>{throw Error('Recon item '+(i+1)+': '+reason+'. No import performed.')}
  if(!x||!['payment','refund','transfer','adjustment'].includes(x.type)||x.currency!=='INR'||x.settled!==true||x.on_hold!==false)
   fail('only settled, unheld INR payments, refunds, transfers and adjustments are supported')
  const {entity_id:id,settlement_id:s,settlement_utr:u,amount:g,fee,tax,credit,debit,created_at:c,settled_at:d}=x
  if(![id,s].every(valid)||(u!==null&&!valid(u))||seen.has(id))fail('invalid or duplicate identifier')
  if(u!==null&&((utrs.has(u)&&utrs.get(u)!==s)||(settlements.has(s)&&settlements.get(s)!==u)))fail('ambiguous settlement UTR')
  seen.add(id);if(u!==null){utrs.set(u,s);settlements.set(s,u)}
  if(![g,fee,tax,credit,debit].every(amount)||!g||![c,d].every(n=>Number.isSafeInteger(n)&&n>0&&n<1e10)||c>d)fail('invalid amount or time')
  const incoming=x.type==='payment'||(x.type==='adjustment'&&credit>0)
  const recorded=incoming?g-credit:debit-g
  if((incoming?debit:credit)!==0||recorded<tax||![fee,fee+tax].includes(recorded))fail('unexplained net amount')
  const add=(kind,n)=>lines.push(['rp-'+(i+1)+'-'+kind,s,kind,id,n,new Date(c*1000).toISOString(),new Date(d*1000).toISOString()].join(','))
  add(x.type==='adjustment'?(incoming?'adjustment_credit':'adjustment_debit'):x.type,g)
  if(recorded>tax)add('fee',recorded-tax)
  if(tax)add('tax',tax)
 })
 if(bankText){
  const rows=bankText.trim().split(/\r?\n/)
  if(rows.shift()!=='utr,paise,occurred,observed'||!rows.length)throw Error('Bank headers must be utr,paise,occurred,observed with at least one credit.')
  rows.forEach((line,i)=>{
   const [utr,n,c,d,...extra]=line.split(',')
   if(extra.length||!utrs.has(utr)||!/^\d+$/.test(n)||!amount(Number(n))||Number(n)===0||
     ![c,d].every(t=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(t)&&Number.isFinite(Date.parse(t)))||Date.parse(c)>Date.parse(d))
     throw Error('Unknown UTR or invalid bank record on line '+(i+2))
   lines.push(['bank-'+(i+1),utrs.get(utr),'bank',utr,n,c,d].join(','))
  })
 }
 if(merchantText){
  const rows=merchantText.trim().split(/\r?\n/)
  if(rows.shift()!=='settlement,kind,reference,paise,observed'||!rows.length)
   throw Error('Merchant headers must be settlement,kind,reference,paise,observed.')
  const ids=new Set(items.map(x=>x.settlement_id))
  rows.forEach((line,i)=>{
   const [s,k,ref,n,at,...extra]=line.split(',')
   if(extra.length||!ids.has(s)||!['fee_due','refund_due','refund_item_due'].includes(k)||!valid(ref)||
      !/^\d+$/.test(n)||!amount(Number(n))||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(at)||!Number.isFinite(Date.parse(at)))
     throw Error('Unknown settlement or invalid merchant record on line '+(i+2))
   lines.push(['merchant-'+(i+1),s,k,ref,n,at,at].join(','))
  })
 }
 if(lines.length>10001)throw Error('Split the report into smaller, complete settlements.')
 return lines.join('\n')
}
$('recon').onclick=()=>{
 modal('Razorpay recon','<p>Use one complete, sanitized Settlement Recon API collection. Only settled INR payments, refunds, transfers and adjustments are supported. Settlement time is used as a proxy for when the gateway data became available.</p><p><label>Recon JSON <input id="rpFile" type="file" accept=".json"></label></p><p><label>Independent bank credits (optional) <input id="bankFile" type="file" accept=".csv"></label></p><p>Bank CSV · utr,paise,occurred,observed<br>Use ISO timestamps with seconds and timezone. Missing credits stay open.</p><p><label>Merchant targets <input id="merchantFile" type="file" accept=".csv"></label></p><p>CSV · settlement,kind,reference,paise,observed<br>Include fee_due and refund_due totals, even if zero. For multiple refunds include refund_item_due per refund ID. Missing evidence stays open.</p><p><label><input type="checkbox" id="completeRecon"> I included all pages for these settlements.</label></p><p id="rpError" class="warn" role="alert"></p><button id="rpLoad" class="primary">Review records</button>')
 $('rpLoad').onclick=async()=>{
  try{
   const file=$('rpFile').files[0],bank=$('bankFile').files[0],merchant=$('merchantFile').files[0]
   if(!$('completeRecon').checked)throw Error('Confirm the collection is complete. A page count cannot establish this.')
   if(!file||file.size+(bank?.size||0)+(merchant?.size||0)>2000000)throw Error('Choose files totaling at most 2 MB.')
   const data=reconCSV(JSON.parse(await file.text()),bank?await bank.text():'',merchant?await merchant.text():'')
   if(hosted&&!confirm('Send normalized records to the hosted service? Use synthetic or anonymized records only. Maximum 2,000 rows.'))return
   $('close').click()
   await run({data},'Razorpay recon · settlement time proxy'+(bank?' + bank CSV':' · no bank CSV')+(merchant?' + merchant CSV':''),true)
  }catch(e){$('rpError').textContent=e instanceof SyntaxError?'Invalid JSON.':e.message}
 }
}
