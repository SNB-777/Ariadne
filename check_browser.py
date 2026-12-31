"""Optional Chrome regression tests. Run against a local server with synthetic data."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys,os
sys.stdout.reconfigure(encoding="utf-8")
errors=[]
with sync_playwright() as w:
 b=w.chromium.launch(channel='chrome',headless=True)
 for mode,width in [('python',1360),('offline',1280),('python',360),('offline',390)]:
  p=b.new_page(viewport={'width':width,'height':820},reduced_motion='reduce')
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_default_timeout(15000)
  p.goto(os.getenv('ARIADNE_LOCAL_URL','http://127.0.0.1:8766/') if mode=='python' else Path('docs/index.html').absolute().as_uri())
  click=p.click
  def step(i):
   title,start,count=('REFUND CHECK',0,5) if i<=5 else ('TRACE EVIDENCE',5,5) if i<=10 else ('BATCH REPORT',10,4)
   p.get_by_text(title+' / '+str(i-start)+' OF '+str(count),exact=True).wait_for()
   assert p.is_visible('.tourFocus') and p.is_visible('#veil')
   assert p.locator('.tourFocus').evaluate('''el=>{
    const r=el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
   }'''),('Target obscured',i,width)
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(i,width)
  try:
   for i in range(1,15):
    step(i)
    if i==5:assert '500.00' in p.inner_text('#answer')
    if i==7:assert p.inner_text('#count')=='16'
    if i==8:
     click('[data-branch="1"]')
     assert 'SET-8156' in p.inner_text('#tipBody'),p.inner_text('#tipBody')
    if i==10:assert 'Matched' in p.inner_text('#moment')
    if i==12:
     assert '3 verified duplicate previews' in p.inner_text('#controller')
    if width==1280 and i>1:
     click('#stepBack')
     step(i-1)
     click('#stepNext')
     step(i)
    click({1:'#inspect',2:'.target[data-kind=refund]',4:'#ask button',6:'#review',7:'#list .guideCredit',9:'#arrive',11:'#runAgent',12:'#agentNext',14:'#openReport'}.get(i,'#stepNext') if width in (1360,390) else '#stepNext')
   p.wait_for_selector('#reportTitle')
   assert p.locator('.reportItem').count()==16
   assert len(p.pdf(format='A4'))>1000
   click('#leaveReport')
   click('#agentNext')
   click('[data-decision=accept]')
   click('#backToReport')
   assert '15 still need' in p.inner_text('#statement')
   with p.expect_download() as dl:click('#agentExport')
   data=json.loads(dl.value.path().read_text())
   assert len(data['unresolved'])==16 and len(data['decisions'])==1
   p.keyboard.press('Escape')
   for name in ['overview','cases','connections','replay']:
    click('[data-page='+name+']')
    click('#guideMenu')
    click('#hereTour')
    p.wait_for_selector('#coach')
    for _ in range(6):
     if not p.is_visible('#coach'):break
     click('#stepNext')
    assert not p.is_visible('#coach')
   p.reload()
   p.wait_for_selector('#inspect')
   assert not p.is_visible('#coach')
   click('#guideMenu')
   click('#fullTour')
   step(1)
   click('#shortTour')
   step(11)
   click('#stepBack')
   step(1)
   p.keyboard.press('Escape')
   assert not p.is_visible('#veil')
   assert not p.is_visible('#coach')

   click('#batchView')
   click('#runAgent')
   p.wait_for_selector('#openReport')
   assert '15 pending' in p.inner_text('#controller')
   click('#compareTargets')
   p.wait_for_selector('#openReport')
   if mode=='python':
    click('#requests summary')
    assert p.locator('#requests button').count()==10
    p.locator('#requests button').first.click()
    click('.explainRank summary')
    assert 'median' in p.inner_text('.explainRank')
    click('[data-page=overview]')
   click('#openReport')
   assert p.locator('.reportItem').count()==80
   click('#leaveReport')
   click('#files summary')
   click('#recon')
   for k,n in [('rp','crossed.json'),('bank','bank.csv'),('merchant','targets.csv')]:
    p.set_input_files('#'+k+'File','fixtures/'+n)
   click('#completeRecon')
   click('#rpLoad')
   p.get_by_text('Refund line mismatch',exact=False).first.wait_for()
   click('#guideMenu')
   click('#hereTour')
   click('#skipTour')
   click('#runAgent')
   click('#openReport')
   assert p.locator('.reportItem').count()==1
   assert p.locator('#statement .pairs tr').count()==2
   assert '500.00' in p.inner_text('#statement .pairs')
   print(mode,width,'passed',flush=True)
   assert not errors,errors
  except Exception as e:
   print('failure',mode,width,errors,p.inner_text('#coach'),p.inner_text('#error'),flush=True)
   raise
  p.close()
 b.close()
