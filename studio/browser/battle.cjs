const assert=require('node:assert/strict'),{load}=require('./view.cjs')
load(async({browser,url,observe,errors})=>{
const w=+process.argv[2]||1280, page=await browser.newPage({viewport:{width:w,height:900},locale:'zh-CN'})
page.setDefaultTimeout(4500)
observe(page)
const get=(k,v)=>page.locator(':is(body:not(.modal-open),#modal[open]) [data-do="'+k+'"]'+(v!=null?'[data-v="'+v+'"]':'')+':visible').first()
const click=(k,v)=>get(k,v).click()
const view=async(name,el='#modal')=>{
 console.log(name,await page.locator(el).innerText().then(x=>x.slice(0,115).replaceAll('\n',' ')))
 if(el!=='#modal')await page.locator(el).scrollIntoViewIfNeeded()
 await page.screenshot({path:'ui-checks/'+name+w+'.png'})
}
await page.goto(url)
try{
await click('pane','damage');await view('damage','#sim')
await click('unit-hits',1);await view('unit');await click('close')
await click('step-hits',2);await view('hits');assert.equal(await page.locator('.hits tbody tr').count(),11)
await click('hit-detail');await view('single');await click('step-hits');await click('check-video')
await view('video');await click('ref-tab','hand')
await view('hand');await click('ref-tab','end');await view('end')
for(const name of ['otogi','snow','yumi','hestia','field','city','yeming']){
  await page.selectOption('#ref-video',name)
  await click('ref-tab','hand')
  console.log(name,await page.locator('#modal .summary-grid').innerText().then(t=>t.replaceAll('\n',' ')))
}
await click('ref-use');await click('pane','events')
await page.selectOption('#log-type','damage');await page.fill('#log-query','未花')
await view('events','#sim')
await click('event-detail');await click('goto-event')
await click('pane','events');await page.selectOption('#log-type','ex');await page.fill('#log-query','')
await click('event-detail');await view('event')
assert.equal(errors.length,0)
} catch(e){await view('badbattle','body');throw e}
}).catch(e=>{console.error(e);process.exitCode=1})
