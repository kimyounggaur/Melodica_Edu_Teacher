import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash, webcrypto} from 'node:crypto';
import vm from 'node:vm';

test('offline preparation commits only a complete hash-verified bundle and detects eviction',async()=>{
  const stores=new Map();
  const keyOf=k=>typeof k==='string'?k:new URL(k.url).pathname;
  const caches={
    async open(name){if(!stores.has(name))stores.set(name,new Map());const m=stores.get(name);return {
      async put(key,value){m.set(keyOf(key),value.clone());},
      async match(key){return m.get(keyOf(key))?.clone();},
    };},
    async keys(){return [...stores.keys()];},
    async delete(name){return stores.delete(name);},
  };
  const contents={'/index.html':'<main>수업</main>','/assets/app.js':'app();'};
  const manifest={version:'test-complete-bundle',files:Object.entries(contents).map(([path,body])=>({path,sha256:createHash('sha256').update(body).digest('hex')}))};
  let failAsset=true;
  const handlers=new Map();
  const self={location:{origin:'https://class.example'},clients:{claim:async()=>{}},addEventListener(type,fn){handlers.set(type,fn);}};
  const fetch=async path=>{
    if(path==='/offline-manifest.json')return new Response(JSON.stringify(manifest));
    if(path==='/assets/app.js'&&failAsset)return new Response('failed',{status:500});
    return new Response(contents[path]??'',{status:path in contents?200:404});
  };
  const context=vm.createContext({self,caches,crypto:webcrypto,fetch,Response,URL,console,setTimeout,clearTimeout});
  vm.runInContext(await readFile(new URL('../public/sw.js',import.meta.url),'utf8'),context);
  async function message(kind){const messages=[];let promise;handlers.get('message')({data:{kind},ports:[{postMessage(data){messages.push(data);}}],waitUntil(p){promise=p;}});await promise;return messages;}
  let replies=await message('PREPARE');
  assert.equal(replies.at(-1).type,'ERROR');
  assert.equal(stores.has('melodica-bundle-test-complete-bundle'),false);
  replies=await message('CHECK');
  assert.equal(replies.at(-1).state.ready,false);
  assert.equal(replies.at(-1).state.count,0);
  failAsset=false;
  replies=await message('PREPARE');
  assert.equal(replies.at(-1).type,'DONE');
  assert.equal(replies.at(-1).state.ready,true);
  assert.equal(replies.at(-1).state.count,2);
  stores.get('melodica-bundle-test-complete-bundle').delete('/assets/app.js');
  replies=await message('CHECK');
  assert.equal(replies.at(-1).state.ready,false);
  assert.equal(replies.at(-1).state.count,1);
});

test('offline navigate requires complete bundle and upgrade retains only active and previous verified bundles',async()=>{
  const stores=new Map();
  const keyOf=k=>typeof k==='string'?k:new URL(k.url).pathname;
  const caches={
    async open(name){if(!stores.has(name))stores.set(name,new Map());const m=stores.get(name);return {
      async put(key,value){m.set(keyOf(key),value.clone());},
      async match(key){return m.get(keyOf(key))?.clone();},
    };},
    async keys(){return [...stores.keys()];},
    async delete(name){return stores.delete(name);},
  };
  const sha=s=>createHash('sha256').update(s).digest('hex');
  const contents={
    '/index.html':'<main>수업</main>',
    '/assets/app.js':'v1();',
    '/assets/v2.js':'v2();',
    '/assets/v3.js':'v3();',
    '/assets/v4.js':'v4();',
  };
  let currentManifest={version:'v1',files:[{path:'/index.html',sha256:sha(contents['/index.html'])},{path:'/assets/app.js',sha256:sha(contents['/assets/app.js'])}]};
  let failPath=null;
  let offlineNetwork=false;
  const handlers=new Map();
  const self={location:{origin:'https://class.example'},clients:{claim:async()=>{}},addEventListener(type,fn){handlers.set(type,fn);}};
  const fetch=async req=>{
    const path=typeof req==='string'?req:new URL(req.url).pathname;
    if(offlineNetwork)throw new Error('offline');
    if(path==='/offline-manifest.json')return new Response(JSON.stringify(currentManifest));
    if(path===failPath)return new Response('failed',{status:500});
    return new Response(contents[path]??'',{status:path in contents?200:404});
  };
  const context=vm.createContext({self,caches,crypto:webcrypto,fetch,Response,URL,console,setTimeout,clearTimeout});
  vm.runInContext(await readFile(new URL('../public/sw.js',import.meta.url),'utf8'),context);
  async function message(kind){const messages=[];let promise;handlers.get('message')({data:{kind},ports:[{postMessage(data){messages.push(data);}}],waitUntil(p){promise=p;}});await promise;return messages;}
  async function requestFetch(path,mode='cors'){
    let promise;
    handlers.get('fetch')({request:{url:`https://class.example${path}`,method:'GET',mode},respondWith(p){promise=p;}});
    return promise;
  }

  let replies=await message('PREPARE');
  assert.equal(replies.at(-1).type,'DONE');
  offlineNetwork=true;
  let nav=await requestFetch('/', 'navigate');
  assert.equal(nav.status,200);
  assert.equal(await nav.text(),'<main>수업</main>');

  stores.get('melodica-bundle-v1').delete('/assets/app.js');
  nav=await requestFetch('/', 'navigate');
  assert.equal(nav.status,503);

  offlineNetwork=false;
  replies=await message('PREPARE');
  assert.equal(replies.at(-1).type,'DONE');

  currentManifest={version:'v2',files:[{path:'/index.html',sha256:sha(contents['/index.html'])},{path:'/assets/v2.js',sha256:sha(contents['/assets/v2.js'])}]};
  failPath='/assets/v2.js';
  replies=await message('PREPARE');
  assert.equal(replies.at(-1).type,'ERROR');
  assert.equal(stores.has('melodica-bundle-v2'),false);
  assert.equal(stores.has('melodica-bundle-v1'),true);

  offlineNetwork=true;
  nav=await requestFetch('/', 'navigate');
  assert.equal(nav.status,200);
  await assert.rejects(()=>requestFetch('/assets/v2.js'));

  offlineNetwork=false;
  failPath=null;
  currentManifest={version:'v3',files:[{path:'/index.html',sha256:sha(contents['/index.html'])},{path:'/assets/v3.js',sha256:sha(contents['/assets/v3.js'])}]};
  replies=await message('PREPARE');
  assert.equal(replies.at(-1).type,'DONE');
  assert.equal(stores.has('melodica-bundle-v3'),true);
  assert.equal(stores.has('melodica-bundle-v1'),true);
  assert.equal(stores.has('melodica-bundle-v2'),false);

  offlineNetwork=true;
  const oldAsset=await requestFetch('/assets/app.js');
  assert.equal(oldAsset.status,200);
  assert.equal(await oldAsset.text(),'v1();');

  offlineNetwork=false;
  currentManifest={version:'v4',files:[{path:'/index.html',sha256:sha(contents['/index.html'])},{path:'/assets/v4.js',sha256:sha(contents['/assets/v4.js'])}]};
  replies=await message('PREPARE');
  assert.equal(replies.at(-1).type,'DONE');
  assert.equal(stores.has('melodica-bundle-v4'),true);
  assert.equal(stores.has('melodica-bundle-v3'),true);
  assert.equal(stores.has('melodica-bundle-v1'),false);
});
