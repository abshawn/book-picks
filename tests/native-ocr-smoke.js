'use strict';
const assert=require('assert/strict');
const {nativeOcrAvailable,runNativeOcr,parseNativeScan,validCoverCrop,saveLocalCoverCrop}=require('../services/nativeOcr.js');
const {parseBookMetadataFromOcr}=require('../services/metadataParser.js');
const {drawPoster}=require('../services/poster.js');
const {loadPosterCover}=require('../services/posterCover.js');
const blank={width:100,height:200,data:new Uint8ClampedArray(100*200*4).fill(255)};
const raw='微信读书\n纳瓦尔宝典\n版权信息\n作者：[美]埃里克·乔根森\n出版社：中信出版集团\n出版时间：2022年5月\nISBN：9787521741124';
function mockSession(status=0,deliver=true){
  const events={};const calls={stop:0,destroy:0,run:0,mode:0,frames:0};const session={
    start(cb){cb(status)}, on(e,cb){events[e]=cb},off(e){delete events[e]},getVKFrame(){calls.frames++},
    requestAnimationFrame(cb){return setTimeout(cb,5)},cancelAnimationFrame(id){clearTimeout(id)},
    runOCR(opts){calls.run++;assert.equal(opts.width,100);assert.equal(opts.height,200);assert.equal(opts.frameBuffer.byteLength,80000);if(deliver)setTimeout(()=>events.updateAnchors?.([{text:raw}]),5)},
    stop(){calls.stop++},destroy(){calls.destroy++},
  };
  const api={createOffscreenCanvas(){},createVKSession(o){calls.mode=o.track.OCR.mode;assert.equal(o.version,'v1');assert(o.gl);return session}};
  return{api,calls};
}
(async()=>{
  const gl={getContext:()=>({})};
  assert.equal(nativeOcrAvailable({}),false);
  const ok=mockSession();const text=await runNativeOcr(blank,gl,ok.api,3000).promise;assert.equal(text,raw);
  assert.equal(ok.calls.mode,2);assert.equal(ok.calls.run,1);assert.equal(ok.calls.stop,1);assert.equal(ok.calls.destroy,1);assert(ok.calls.frames>0);
  let n=mockSession(112);await assert.rejects(runNativeOcr(blank,gl,n.api,100).promise,/隐私声明/);assert.equal(n.calls.stop,1);assert.equal(n.calls.destroy,1);
  n=mockSession(0,false);await assert.rejects(runNativeOcr(blank,gl,n.api,30).promise,/超时/);assert.equal(n.calls.destroy,1);
  n=mockSession(0,false);const cancel=runNativeOcr(blank,gl,n.api,3000);cancel.cancel();await assert.rejects(cancel.promise,/停止识别/);assert.equal(n.calls.destroy,1);
  assert.equal(parseBookMetadataFromOcr(raw,'纳瓦尔宝典').press.value,'中信出版集团');
  const douban=parseNativeScan('纳瓦尔宝典\n作者：埃里克·乔根森\n出版社：中信出版社\n出版年：2022-4\nISBN：9787521741124',blank,'纳瓦尔宝典');
  assert.equal(douban.metadata.title.value,'纳瓦尔宝典');assert.match(douban.metadata.author.value,/埃里克/);assert.equal(douban.metadata.press.value,'中信出版社');
  const multi=parseNativeScan('搜索结果\n纳瓦尔宝典\n作者：某甲\n出版社：甲出版社\n投资宝典\n作者：某乙\n出版社：乙出版社',blank,'纳瓦尔宝典');
  assert.equal(multi.metadata.reviewIssue,'multiple_results');
  assert.equal(validCoverCrop({x:0,y:0,w:1,h:1}),false);
  let drawArgs,saveInput;const image={set src(v){setTimeout(()=>this.onload(),0)}};
  const cropCanvas={createImage(){return image},getContext(){return{drawImage(...a){drawArgs=a}}}};
  const fakeCropApi={getImageInfo(o){o.success({width:1000,height:2000});},canvasToTempFilePath(o){o.success({tempFilePath:'wxfile://only-crop.jpg'})},getFileSystemManager(){return{saveFile(o){saveInput=o.tempFilePath;o.success({savedFilePath:'wxfile://persistent/crop.jpg'})}}}};
  assert.equal(await saveLocalCoverCrop('wxfile://private-original.png',{x:.1,y:.2,w:.2,h:.3},cropCanvas,fakeCropApi),'wxfile://persistent/crop.jpg');
  assert.equal(saveInput,'wxfile://only-crop.jpg');assert.deepEqual(drawArgs.slice(1,5),[100,400,200,600]);
  await assert.rejects(saveLocalCoverCrop('wxfile://private-original.png',{x:0,y:0,w:1,h:1},cropCanvas,fakeCropApi),/不能保存整张/);
  const ctx={clearRect(){},fillRect(){},fillText(){},measureText(t){return{width:String(t).length*12}},drawImage(...args){this.images.push(args)},images:[]};
  const b={title:'纳瓦尔宝典',author:'埃里克·乔根森',press:'中信出版社',year:'2022-4',reason:'读这本书重新思考选择',question:'',audience:'partner'};
  drawPoster(ctx,750,1000,b,{showRealm:false,showHonor:false,realmLabel:'',honorLabel:'',templateId:'t1',skin:'classic',coverImage:'crop'});
  assert(ctx.images.some(i=>i[0]==='crop'));const prevCount=ctx.images.length;
  drawPoster(ctx,750,1000,b,{showRealm:false,showHonor:false,realmLabel:'',honorLabel:'',templateId:'t1',skin:'classic'});
  assert.equal(ctx.images.length,prevCount);
  const loaded=await loadPosterCover(null,'wxfile://persistent/crop.jpg',{getImageInfo(o){o.success({});}});
  assert.equal(loaded,'wxfile://persistent/crop.jpg');
  assert.equal(await loadPosterCover(null,'wxfile://gone.jpg',{getImageInfo(o){o.fail({});}}),null);
  console.log('PASS native OCR session / permissions / timeout / cancel / parser / multiple-result rejection / bounded durable crop / actual cover draw & legacy fallback (mocked wx)');
})().catch(e=>{console.error(e);process.exitCode=1});
