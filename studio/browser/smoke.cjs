const assert=require('node:assert/strict'),{load}=require('./view.cjs')
load(async({browser,url,observe,errors})=>{
const page=await browser.newPage({viewport:{width:+process.argv[2]||1280,height:900},locale:'zh-CN'})
page.setDefaultTimeout(4000)
observe(page)
const get=k=>page.locator(':is(body:not(.modal-open),#modal[open]) [data-do="'+k+'"]:visible').first()
const click=k=>get(k).click()
const view=async(name)=>{
 console.log(name,await page.locator('#modal').innerText().then(x=>x.slice(0,120).replaceAll('\n',' ')))
 await page.screenshot({path:'ui-checks/'+name+(+process.argv[2]||1280)+'.png'})
}
const answer=async()=>{await page.locator('#modal .result-grid').waitFor({timeout:30000}).catch(async e=>{await view('unexpected');throw e})}
await page.goto(url)
try{
await click('solve');await view('solve')
await click('start-solver');await answer();await view('answer')
if(await get('use-result').isEnabled()){
  await click('use-result');assert.match(await page.title(),/自动轴/)
  await click('undo')
}else await click('close')
await click('share');await get('copy-link').waitFor()
await page.waitForFunction(()=>document.querySelector('#copy-link')?.value.length>10)
const link=await page.inputValue('#copy-link')
await view('share');await click('poster')
await page.waitForSelector('#poster-preview canvas');await view('poster')
await click('close')
await page.keyboard.press("Control+s")
await click('save-now')
await click('library');await view('library');await click('close')
await click('import');await click('import-demo');await view('import');await click('apply-import')
await click('solve');await page.fill('[name=minGap]','0.35');await page.fill('[name=drawGap]','0.25');await page.selectOption('[name=budget]','240');await page.click('details.fold>summary');await page.selectOption('[name=workers]','2');await page.selectOption('[name=cards]','full')
await click('start-solver');await answer();await view('search2');await click('close')
await page.goto(url+link.slice(link.indexOf('#p=')))
await get('take-link').waitFor();await view('linked');await click('take-link')
assert.equal(await page.locator('.cast').count(),11)
assert.equal(errors.length,0)
} catch(e){await view('failed');throw e}
}).catch(e=>{console.error(e);process.exitCode=1})
