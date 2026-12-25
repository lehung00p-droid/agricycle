// After a local production build with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49127
const assert=require('node:assert/strict');
const http=require('node:http');
const {spawn}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const host='127.0.0.1', dbURL='http://127.0.0.1:49127', site='http://127.0.0.1:49128';
let outage=true;
const stub=http.createServer((req,res)=>{
  res.setHeader('Content-Type','application/json');
  res.setHeader('Cache-Control','no-store');
  if (outage) {
    res.writeHead(403);
    res.end(JSON.stringify({code:'42501',message:'sensitive-fixture'}));
  } else {
    res.setHeader('Content-Range','*/0');
    res.end(JSON.stringify(req.url.includes('get_platform_impact')?
      [{total_co2e_kg:0,completed_items:0,farmers:0,buyers:0}]:[]));
  }
});
async function main(){
  assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,dbURL);
  await new Promise((resolve,reject)=>stub.once('error',reject).listen(49127,host,resolve));
  const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H',host,'-p','49128'],{
    windowsHide:true,env:{...process.env,NEXT_PUBLIC_SITE_URL:site,NEXT_TELEMETRY_DISABLED:'1'},
  });
  let logs='';
  child.stdout.on('data',chunk=>logs+=chunk);
  child.stderr.on('data',chunk=>logs+=chunk);
  async function check(path,status,expected,absent='sensitive-fixture'){
    const res=await fetch(site+path,{redirect:'manual',signal:AbortSignal.timeout(15000)});
    const html=await res.text();
    assert.equal(res.status,status,path);
    assert.ok(html.includes(expected),path+' missing '+expected);
    assert.ok(!html.includes(absent),path+' exposed '+absent);
    console.log('PASS',outage?'error':'empty',path,status);
  }
  try{
    for(let n=0;n<200 && !logs.includes('Ready in') && child.exitCode===null;n++) await delay(100);
    assert.ok(logs.includes('Ready in'),'server not ready');
    await check('/browse/invalid-id',404,'Không tìm thấy');
    await check('/healthz',503,'"db":"error"');
    await check('/',200,'Không tải được thống kê','Chưa có sản phẩm nào.');
    await check('/phuong-phap-tinh',200,'Không tải được hệ số');
    outage=false;
    await check('/healthz',200,'"db":"up"');
    await check('/',200,'Chưa có sản phẩm nào.','Không tải được thống kê');
    await check('/phuong-phap-tinh',200,'Chưa có hệ số được công bố.');
    assert.ok(logs.includes('healthz.categories') && !logs.includes('sensitive-fixture'));
    console.log('PASS sanitized server logs');
  } finally {
    child.kill();
    stub.closeAllConnections();
    stub.close();
  }
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});
