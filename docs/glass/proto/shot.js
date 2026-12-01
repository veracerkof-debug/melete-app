const {chromium}=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const dir=__dirname;
const srv=http.createServer((q,r)=>{const f=path.join(dir,q.url.split('?')[0].slice(1)||'page.html');
 r.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');try{r.end(fs.readFileSync(f))}catch(e){r.statusCode=404;r.end()};}).listen(8765,async()=>{
 const b=await chromium.launch({executablePath:process.env.PW_CHROMIUM||'/opt/pw-browsers/chromium'});const p=await b.newPage({viewport:{width:900,height:520}});
 p.on('console',m=>console.log('console:',m.text()));p.on('pageerror',e=>console.log('err',e.message));
 await p.goto('http://localhost:8765/page.html');await p.waitForFunction('window.ready');
 await p.waitForTimeout(500);
 console.log('chromium',b.version(),'genMs',await p.evaluate('window.genMs'));
 await p.screenshot({path:dir+'/glass.png'});await b.close();srv.close();});
