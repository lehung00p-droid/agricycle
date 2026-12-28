const {chromium}=require('playwright'),{spawn}=require('node:child_process'),fs=require('fs');
(async()=>{let browser,server;try{
 const base='http://127.0.0.1:3487';
 const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54329',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'placeholder-key-for-build',NEXT_PUBLIC_SITE_URL:base,PAYMENT_PROVIDER:'none',NEXT_TELEMETRY_DISABLED:'1'};
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3487','-H','127.0.0.1'],{env,stdio:['ignore','ignore',fs.openSync('../server.log','w')]});
 browser=await chromium.launch({channel:'chrome',headless:true});
 const p=await browser.newPage();await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 for(let path of ['/terms','/login','/register','/phuong-phap-tinh','/cart','/','/browse','/logistics','/ai','/carbon']){
 try{const res=await p.goto(base+path,{timeout:18000});const title=await p.locator('h1').first().innerText({timeout:2500}).catch(()=>'-');let overflow=[];for(let w of [360,375,390,430,768,1024,1440,1920]){await p.setViewportSize({width:w,height:850});if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))overflow.push(w)}console.log(path,res.status(),title.replaceAll('\n',' '),JSON.stringify(overflow))}catch(e){console.log(path,e.message.slice(0,120))}}
 }finally{if(browser)await browser.close();if(server)server.kill()}})();
