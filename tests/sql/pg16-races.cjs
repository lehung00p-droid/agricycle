// Run against a brand new native cluster only. No DSN, no external database.
// See docs/PROGRAM1.md for isolated installation of the two test-only dependencies.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {mkdtempSync,readFileSync,readdirSync,writeFileSync,unlinkSync} = require('node:fs');
const {randomBytes} = require('node:crypto');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {Client} = require('pg');
const bin = process.argv[2];
if (!bin || !path.isAbsolute(bin)) throw Error('Expected absolute PostgreSQL 16 bin directory');
const dir = mkdtempSync(path.join(tmpdir(),'agricycle-pg16-'));
const password = randomBytes(32).toString('hex');
const port = 49152 + Math.floor(Math.random()*15000);
const run = (name,args) => execFileSync(path.join(bin,name+(process.platform==='win32'?'.exe':'')),args,
  {windowsHide:true,stdio:name==='pg_ctl'?'ignore':['ignore','pipe','pipe']});
const file = path.join(dir,'init.pw');
const datadir = path.join(dir,'data');
const options = {host:'127.0.0.1',port,user:'postgres',database:'postgres',password,ssl:false,
  options:'-c search_path=public,extensions -c statement_timeout=12000'};
const clients = [new Client(options),new Client(options),new Client(options)];
const [db,a,b] = clients;
const one = async (sql,args=[]) => (await db.query(sql,args)).rows[0];
const seller='00000000-0000-4000-8000-000000000001',buyer='00000000-0000-4000-8000-000000000002';
const small='00000000-0000-4000-8000-000000000003',big='00000000-0000-4000-8000-000000000004';
const user = (id,sql) => "set local role authenticated;set local request.jwt.claim.sub='"+id+"';"+sql;
const service = sql => "set local role service_role;"+sql;
async function contend(first,second,{skip=false,error=''}={}) {
  await a.query('begin');
  await b.query('begin');
  await a.query(first);
  const pending = b.query(second).then(()=>'',e=>e.message);
  if (skip) {
    // The sweep must return without waiting on the order held by the webhook.
    assert.equal(await pending,'');
  } else {
    let blocked=false;
    for(let attempt=0;attempt<150 && !blocked;attempt++) {
      blocked=(await one('select $1=any(pg_blocking_pids($2)) blocked',[a.processID,b.processID])).blocked;
      if (!blocked) await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.ok(blocked,'second connection never blocked on the first');
  }
  await a.query('commit');
  assert.equal(await pending,error);
  await b.query(error?'rollback':'commit');
}
async function place() {
  await db.query('begin;'+user(buyer,''));
  const {id} = await one("select public.place_order($1,$2,'payos','pickup') id",[
    JSON.stringify([small,big].map(listing_id=>({listing_id,quantity:1}))),
    JSON.stringify({phone:'0912345678',full_name:'Test buyer'})]);
  await db.query('commit');
  const {code}=await one('select code from public.claim_payment_intent($1)',[id]);
  await one("select public.finish_payment_intent($1,'L'||$1,false)",[code]);
  const item=(await one('select id from order_items where order_id=$1 and listing_id=$2',[id,big])).id;
  const line=(await one('select id from order_items where order_id=$1 and listing_id=$2',[id,small])).id;
  const receive=service("select public.record_verified_payment('payos','"+code+"','R"+code+"',150000,'L"+code+"')");
  const cancel=user(seller,"select public.update_order_item_status('"+item+"','cancelled')");
  return {id,receive,cancel,line,code};
}
async function main(){
  await Promise.all(clients.map(c=>c.connect()));
  const version=(await one('show server_version')).server_version;
  assert.match(version,/^16\./);
  console.log('PostgreSQL',version,'loopback, isolated');
  await db.query(readFileSync('tests/sql/supabase-stub.sql','utf8'));
  for(const f of readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort())
    await db.query(readFileSync('supabase/migrations/'+f,'utf8'));
  await db.query(`insert into auth.users(id,raw_user_meta_data) values
    ('${seller}','{"role":"farmer"}'), ('${buyer}','{"role":"buyer"}');
    insert into listings(id,farmer_id,title,price,stock) values
    ('${small}','${seller}','Rice',50000,50),('${big}','${seller}','Corn',100000,50)`);
  const last='00000000-0000-4000-8000-000000000005',secondBuyer='00000000-0000-4000-8000-000000000006';
  await db.query("insert into auth.users(id,raw_user_meta_data) values ($1,'{}')",[secondBuyer]);
  await db.query("insert into listings(id,farmer_id,title,price,stock) values ($1,$2,'Last',1,1)",[last,seller]);
  const buy=uid=>user(uid,`select place_order('[{"listing_id":"${last}","quantity":1}]','{"phone":"0912345678","full_name":"Buyer"}','cod','pickup')`);
  await contend(buy(buyer),buy(secondBuyer),{error:'OUT_OF_STOCK:'+last});
  assert.equal((await one("select stock from listings where id=$1",[last])).stock,0);
  assert.equal((await one("select count(*)::int n from orders")).n,1);
  console.log('PASS two buyers compete for the last unit');
  const stock=async()=> (await db.query('select stock from listings where price>1 order by id')).rows.map(r=>r.stock);
  const check=async(id,status,amount,hold)=>{
    const row=await one(`select status,total_amount::int total,captured_amount::int gross,
      reconciliation_hold held,(select count(*)::int from payment_receipts where order_id=o.id) receipts,
      (select count(*)::int from reconciliation_cases where order_id=o.id and resolved_at is null) cases
      from orders o where id=$1`,[id]);
    assert.deepEqual(row,{status,total:amount,gross:150000,held:hold,receipts:1,cases:Number(hold)});
  };
  for(const paymentFirst of [false,true]){
    const [s,l]=await stock();
    const {id,receive,cancel}=await place();
    await contend(...(paymentFirst?[receive,cancel]:[cancel,receive]));
    await check(id,'pending',50000,true);
    assert.deepEqual(await stock(),[s-1,l]);
    console.log('PASS',paymentFirst?'webhook then cancel':'cancel then webhook');
  }
  const sweep=service('select public.expire_unpaid_orders()');
  for(const mode of ['sweep-first','late-webhook-first','timely-webhook-first']){
    const before=await stock();
    const {id,receive}=await place();
    const late=mode!=='timely-webhook-first';
    if(late) await one("update orders set expires_at=now()-interval '1 second' where id=$1",[id]);
    if(mode==='sweep-first') await contend(sweep,receive);
    else await contend(receive,sweep,{skip:true});
    await db.query(sweep.replace('set local role service_role;',''));
    await check(id,late?'cancelled':'pending',late?0:150000,late);
    assert.deepEqual(await stock(),late?before:before.map(x=>x-1));
    console.log('PASS expiry',mode);
  }
  for(const cancelFirst of [true,false]){
    const {id,receive,cancel,line}=await place();
    const move=status=>user(seller,"select public.update_order_item_status('"+line+"','"+status+"')");
    await db.query('begin;'+receive+';commit;begin;'+move('confirmed')+';commit');
    if(cancelFirst) await contend(cancel,move('shipping'),{error:'RECONCILIATION_REQUIRED'});
    else await contend(move('shipping'),cancel);
    await check(id,cancelFirst?'confirmed':'shipping',50000,true);
    console.log('PASS',cancelFirst?'cancel blocks shipping':'shipping then cancel holds completion');
  }
  const {id,receive,cancel}=await place();
  await contend(receive,receive);
  await contend(cancel,cancel,{error:'FORBIDDEN_TRANSITION:cancelled -> cancelled'});
  await check(id,'pending',50000,true);
  console.log('PASS simultaneous replay and double cancel');
  const ids=(await db.query("insert into auth.users(raw_user_meta_data) values ('{}'),('{}') returning id")).rows;
  await db.query("update users set role='admin' where id=any($1::uuid[])",[ids.map(r=>r.id)]);
  await db.query('begin;'+user(ids[0].id,''));
  const decision=(await one("select request_allocation($1,'verified-receipt') as id",[id])).id;
  await db.query('commit');
  const approval=user(ids[1].id,"select approve_allocation('"+decision+"')");
  await contend(approval,approval);
  await check(id,'pending',50000,false);
  assert.equal((await one('select refunded_amount::int r from orders where id=$1',[id])).r,100000);
  console.log('PASS concurrent refund approval retries');
}
async function test(){
  assert.match(String(run('postgres',['--version'])),/16\./);
  writeFileSync(file,password+'\n',{mode:0o600});
  try {run('initdb',['-D',datadir,'-U','postgres','--encoding=UTF8','--locale=C','-A','scram-sha-256','--pwfile='+file]);}
  finally {unlinkSync(file);}
  run('pg_ctl',['-D',datadir,'-l',path.join(dir,'pg.log'),'-o','-h 127.0.0.1 -p '+port,'-w','start']);
  try {await main();}
  finally {
    await Promise.allSettled(clients.map(c=>c.end()));
    run('pg_ctl',['-D',datadir,'-m','immediate','-w','stop']);
  }
}
test().catch(e=>{console.error(e.message,e.stderr?.toString());process.exitCode=1;});
