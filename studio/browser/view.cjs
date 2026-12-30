const {chromium}=require('playwright-core'),fs=require('node:fs'),http=require('node:http')
process.chdir(require('node:path').resolve(__dirname,'../..'))
fs.mkdirSync('ui-checks',{recursive:true})
async function load(fn){
 const server=http.createServer((req,res)=>{
   const path=req.url.split('?')[0]
   const file=path==='/binah/'?'binah/index.html':path==='/'?'index.html':'404.html'
   for(const line of fs.readFileSync('public/_headers','utf8').trim().split('\n').slice(1)){
     const i=line.indexOf(':');res.setHeader(line.slice(0,i).trim(),line.slice(i+1).trim())
   }
   res.setHeader('Content-Type','text/html; charset=utf-8')
   res.writeHead(file==='404.html'?404:200);res.end(fs.readFileSync('public/'+file))
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 let url='http://127.0.0.1:'+server.address().port+'/'
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage']}).catch(error=>{server.close();throw error})
 const errors=[]
 function observe(p){
  p.on('pageerror',e=>{console.log('PAGE ERROR',e.message.slice(0,220),e.stack.slice(0,340));errors.push(e.message)})
  p.on('console',m=>{if(['warning','error'].includes(m.type())){console.log(m.type(),m.text().slice(0,240));errors.push(m.text())}})
 }
 try{await fn({browser,url,observe,errors})}finally{await browser.close();server.close()}
}
module.exports={load}
if(require.main===module)load(async({browser,url,observe})=>{
 const sizes=process.argv.slice(2)
 for(const w of sizes.length?sizes:[1440,1280,390]){
  const width=+w
  let p=await browser.newPage({viewport:{width,height:width>=1000?970:870},locale:'zh-CN'})
  observe(p)
  await p.goto(url);await p.waitForTimeout(240)
  const info=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight,document.querySelectorAll('.cast').length,...['squad','stage','sim','sequence','track-scroll'].map(id=>{const el=document.getElementById(id);return el&&[el.clientWidth,el.clientHeight]})])
  console.log(width,info)
  await p.screenshot({path:'ui-checks/screen'+w+'.png',fullPage:true})
  await p.close()
 }
})
