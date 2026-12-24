const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const backend='https://desktop-vjt2br2.tail385c9d.ts.net';
const endpoint=backend+'/api/media-share/drops';
const scope='https://firstupc.github.io/media/';
const client=fs.readFileSync(require.resolve('../upload-transport.mjs'),'utf8').replace('export ','');
const worker=fs.readFileSync(require.resolve('../upload-worker.js'),'utf8');

function request(replacement=false){
  const body=new FormData();
  body.append('image',new Blob(['slide'],{type:'image/jpeg'}),'slide.jpg');
  body.append('requestId','request-123');
  body.append('availableStartingDate','2026-12-27');
  body.append('targetServicePeriod','pm');
  if(replacement)body.append('revision','7');
  return {method:'POST',headers:{Authorization:'Bearer test-token'},body};
}

function fixture(){
  const direct=[],posts=[],lifetimes=[],handlers={},registrations=[];
  const self={registration:{scope},addEventListener:(name,fn)=>{handlers[name]=fn;}};
  const active={state:'activated',scriptURL:scope+'upload-worker.js',
    postMessage(data,ports){
      handlers.message({data:structuredClone(data),ports,source:{type:'window',url:scope},
        waitUntil:promise=>lifetimes.push(promise)});
    }};
  const registration={active};
  const serviceWorker={register:async(url,options)=>{registrations.push([url,options.scope]);return registration;}};
  const server={self,FormData,Blob,fetch:async(url,options)=>{
    posts.push({url,options});return {status:202,json:async()=>({id:'saved'})};
  }};
  vm.runInNewContext(worker,server);
  const page={navigator:{serviceWorker},location:{href:scope},URL,MessageChannel,FormData,
    fetch:async(...args)=>{direct.push(args);return {status:200};},setTimeout,clearTimeout};
  vm.runInNewContext(client,page);
  const send=page.createUploadTransport(backend);
  return {send,active,direct,posts,handlers,server,page,registrations,lifetimes};
}

test('registration never delays uploads, and only active MediaShare slide posts use the worker',async()=>{
  const f=fixture();
  assert.deepEqual(f.registrations,[['./upload-worker.js','./']]);
  assert.deepEqual(Object.keys(f.handlers),['message']);
  await f.send(endpoint,request()); // registration promise not resolved yet
  await f.send(endpoint,{method:'GET'});
  await f.send(endpoint+'/old',{method:'PATCH',body:'{}'});
  await f.send(endpoint+'/old',{method:'DELETE'});
  await f.send(endpoint+'/old/edit',request());
  await f.send(endpoint+'?bad',request());
  await f.send(endpoint,{method:'POST',body:new FormData()});
  await f.send('https://example.test/api/media-share/drops',request());
  f.active.scriptURL=scope+'other.js';
  await f.send(endpoint,request());
  assert.equal(f.direct.length,9);
  assert.equal(f.posts.length,0);
});

test('handoff preserves receipt, bytes, authorization, service and replacement revision',async()=>{
  const f=fixture();
  await Promise.resolve();
  for(const replace of [false,true]){
    const url=replace?endpoint+'/existing-id':endpoint;
    const response=await f.send(url,request(replace));
    assert.equal(response.ok,true);assert.equal(response.status,202);
    assert.deepEqual(await response.json(),{id:'saved'});
    const post=f.posts.at(-1);
    assert.equal(post.url,url);
    const {body,method,headers,redirect,cache,credentials}=post.options;
    assert.equal(method,'POST');assert.equal(headers.Authorization,'Bearer test-token');
    assert.equal(cache,'no-store');assert.equal(credentials,'omit');assert.equal(redirect,'error');
    assert.equal(await body.get('image').text(),'slide');
    assert.equal(body.get('requestId'),'request-123');
    assert.equal(body.get('availableStartingDate'),'2026-12-27');
    assert.equal(body.get('targetServicePeriod'),'pm');
    assert.equal(body.get('revision'),replace?'7':null);
  }
  assert.equal(f.lifetimes.length,2);
  assert.equal(f.direct.length,0);
});

test('worker waits for the server even after the page closes its reply port',async()=>{
  const f=fixture();
  let finish,done=false;
  f.server.fetch=()=>new Promise(resolve=>{finish=resolve;});
  const {port1,port2}=new MessageChannel();
  const {headers,body}=request();
  f.active.postMessage({type:'mediashare-upload-v1',id:'',entries:[...body],authorization:headers.Authorization},[port2]);
  port1.close();
  const waiting=f.lifetimes[0].then(()=>{done=true;});
  await Promise.resolve();
  assert.equal(done,false);
  finish({status:202,json:async()=>({id:'saved'})});
  await waiting;
  assert.equal(done,true);
});

test('worker never accepts unrelated clients, path traversal, or an incomplete form',async()=>{
  const f=fixture();
  const {headers,body}=request();
  const data={type:'mediashare-upload-v1',id:'',entries:[...body],authorization:headers.Authorization};
  const port={postMessage(response){assert.equal(response.status,400);},close(){}};
  f.handlers.message({data,ports:[port],source:{type:'window',url:'https://firstupc.github.io/other/'},
    waitUntil:()=>assert.fail('out of scope')});
  const entries=[...request(true).body];
  for(const patch of [{id:'../requests/x',entries},{id:'https://example.test',entries},{entries:[]},{authorization:''}]){
    f.active.postMessage({...data,...patch},[port]);
  }
  await Promise.all(f.lifetimes);
  assert.equal(f.posts.length,0);
});

test('only a synchronous handoff failure can fall back to the page after selecting a worker',async()=>{
  const f=fixture();
  await Promise.resolve();
  f.server.fetch=async()=>({status:409,json:async()=>({error:'stale revision'})});
  const conflict=await f.send(endpoint,request());
  assert.equal(conflict.ok,false);assert.equal(conflict.status,409);
  assert.equal((await conflict.json()).error,'stale revision');
  f.server.fetch=async()=>{throw new Error('lost reply');};
  await assert.rejects(f.send(endpoint,request()),/unconfirmed/);
  f.active.postMessage=()=>{};
  f.page.setTimeout=fn=>setTimeout(fn,1);
  await assert.rejects(f.send(endpoint,request()),/unconfirmed/);
  assert.equal(f.direct.length,0);
  f.active.postMessage=()=>{throw new Error('unable to clone file');};
  await f.send(endpoint,request());
  assert.equal(f.direct.length,1);
});
