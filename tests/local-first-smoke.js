'use strict';
const assert=require('assert/strict');
const storage=new Map(),calls=[];
global.wx={getStorageSync:k=>storage.get(k)||'',setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),
cloud:{callFunction:async o=>{calls.push(o.data);if(o.data.action==='get')return{result:{ok:true,state:remote,updatedAt:1}};return{result:{ok:true}}}}};
const s=require('../services/cloudSync.js'),r=require('../services/repository.js'),repo=r.repo;
const make=id=>({id,title:id,author:'作者',reason:'理由',audience:'self',validityStatus:'valid'});
const remote={...r.createEmptyState(),books:[make('remote-old')],honors:[{id:'old-honor'}],activities:[{id:'old-activity'}]};
(async()=>{
 assert.equal(s.readSyncMeta().enabled,false);
 storage.set('bookpick.sync.v1',{enabled:true,updatedAt:10});assert.equal(s.readSyncMeta().enabled,false); // legacy implicit setting is not opt-in
 repo.reset();repo.addBook(make('local-old'));await repo.syncNow();assert.equal(calls.length,0);
 s.writeSyncMeta({...s.readSyncMeta(),enabled:true,explicitConsent:true});await repo.syncNow();
 assert.deepEqual(repo.getState().books.map(x=>x.id),['local-old','remote-old']);
 assert(repo.getState().honors.some(x=>x.id==='old-honor'));assert(repo.getState().activities.some(x=>x.id==='old-activity'));
 assert(calls.some(c=>c.action==='put'&&c.state.books.length===2));
 await repo.syncNow();assert.equal(repo.getState().books.length,2);
 s.writeSyncMeta({...s.readSyncMeta(),enabled:false,explicitConsent:false});const n=calls.length;repo.addBook(make('local-new'));await repo.syncNow();assert.equal(calls.length,n);
 console.log('PASS local-first opt-in; old implicit consent disabled, no network while off, explicit sync preserves local/cloud records and old honors/activities, repeat merge idempotent');
})().catch(e=>{console.error(e);process.exitCode=1});
