'use strict';
const assert=require('assert/strict');
const storage=new Map();let def;let pages=[];let switchURL='',navigatedBack=0;let cloudCalls=[];let scanRaw='微信读书\n纳瓦尔宝典\n版权信息\n作者：埃里克·乔根森\n出版社：中信出版集团\n出版时间：2022年5月\nISBN：9787521741124';
let pickedPath='wxfile://original-private.png';let timeoutMode=false;let clipboard='',clipboardFail=false,wereadLaunches=0,wereadOptions=null;
global.Page=(x)=>{def=x;}; global.getCurrentPages=()=>pages;
global.wx={getStorageSync:k=>storage.get(k)||'',setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),setNavigationBarColor(){},setBackgroundColor(){},setTabBarStyle(){},showToast(){},setClipboardData(o){if(clipboardFail)o.fail();else{clipboard=o.data;o.success()}},switchTab(o){switchURL=o.url},navigateTo(o){switchURL=o.url},navigateBack(){navigatedBack++},navigateToMiniProgram(o){wereadLaunches++;wereadOptions=o},
 cloud:null,
 chooseMedia(o){o.success({tempFiles:[{tempFilePath:pickedPath}]})},
 getImageInfo(o){o.success({width:400,height:800})},
 createSelectorQuery(){const q={select(){return q},node(){return q},exec(cb){cb([{node:{getContext(){return{drawImage(){}}},createImage(){return{set src(v){setTimeout(()=>this.onload(),0)}}}}}])}};return q},
 canvasToTempFilePath(o){o.success({tempFilePath:'wxfile://separate-crop.jpg'})},getFileSystemManager(){return{saveFile(o){assert.equal(o.tempFilePath,'wxfile://separate-crop.jpg');o.success({savedFilePath:'wxfile://durable-crop.jpg'})}}},
 createOffscreenCanvas({width,height}){return{createImage(){return{set src(v){setTimeout(()=>this.onload(),0)}}},getContext(){return{drawImage(){},getImageData(){return{data:new Uint8ClampedArray(width*height*4).fill(255)}}}}}},
 createVKSession(){const events={};return{start(cb){cb(0)},on(e,cb){events[e]=cb},off(e){delete events[e]},runOCR(){if(!timeoutMode)setTimeout(()=>events.updateAnchors?.([{text:scanRaw}]),5)},requestAnimationFrame(cb){return setTimeout(cb,1)},cancelAnimationFrame(id){clearTimeout(id)},getVKFrame(){},stop(){},destroy(){}}},
};
function page(path){delete require.cache[require.resolve(path)];require(path);return{...def,data:JSON.parse(JSON.stringify(def.data)),setData(p,cb){Object.assign(this.data,p);if(cb)cb()}}}
const rec=page('../pages/recommend/recommend.js');
const repo=require('../services/repository.js').repo;
const {currentFestival}=require('../services/festival.js');
const {posterHeightFor,drawPoster}=require('../services/poster.js');
(async()=>{
  repo.reset();
  const prevBook={id:'old',title:'旧书',author:'旧作者',reason:'旧荐书故事',question:'',realm:'进阶',audience:'friend',topic:'',coverPath:'',ownerName:'',createdAt:1,validityStatus:'valid'};
  repo.addBook(prevBook);
  rec.data.audienceIndex=3;rec.data.reason='这本书帮助孩子理解长期学习与日常选择，希望一起讨论。';rec.data.question='哪些选择值得长期坚持？';rec.data.activityId='2027-new-year';rec.data.activityTitle='2027 新年荐书';rec.data.title='纳瓦尔宝典';rec.saveDraft();
  const search=page('../pages/bookSearch/bookSearch.js');pages=[rec,search];search.onLoad();
  assert.equal(search.data.keyword,'纳瓦尔宝典');assert.equal(search.data.canOpenWeread,false);search.openWereadHome();assert.equal(wereadLaunches,0);
  // Mock-only dummy ID: exercise the dormant native API option without any real jump.
  const lookupConfig=require('../constants/bookLookup.js');
  lookupConfig.WEREAD_MINIPROGRAM_APP_ID='wx0000000000000000';
  const configuredPage=page('../pages/bookSearch/bookSearch.js');pages=[rec,configuredPage];configuredPage.onLoad();assert.equal(configuredPage.data.canOpenWeread,true);configuredPage.openWereadHome();
  assert.equal(wereadOptions.appId,'wx0000000000000000');assert.equal(wereadOptions.envVersion,'release');assert.equal(wereadOptions.path,undefined);assert.equal(wereadOptions.extraData,undefined);
  lookupConfig.WEREAD_MINIPROGRAM_APP_ID='';pages=[rec,search];
  search.onInput({detail:{value:'纳瓦尔宝典（电子版）'}});
  clipboardFail=true;search.copyKeyword();assert.equal(search.data.lookupCopied,false);assert.equal(clipboard,'');
  clipboardFail=false;search.copyKeyword();assert.equal(clipboard,'纳瓦尔宝典（电子版）');assert.equal(search.data.lookupCopied,true);
  const lookupRestart=page('../pages/bookSearch/bookSearch.js');pages=[rec,lookupRestart];lookupRestart.onLoad();
  assert.equal(lookupRestart.data.keyword,'纳瓦尔宝典（电子版）');assert.equal(lookupRestart.data.lookupCopied,true);
  lookupRestart.onInput({detail:{value:'纳瓦尔宝典'}});assert.equal(lookupRestart.data.lookupCopied,false);
  pages=[rec,search];search.onInput({detail:{value:'纳瓦尔宝典'}});search.copyKeyword();search.onHide();await search.onChooseScreenshot();
  assert.equal(search.data.fixTitle,'纳瓦尔宝典');assert.match(search.data.fixAuthor,/埃里克/);assert.equal(search.data.fixPress,'中信出版集团');assert.equal(search.data.cropConfirmed,false);
  assert(!JSON.stringify([...storage.values()]).includes(pickedPath));
  search.toggleCover({detail:{value:true}});assert(search.data.cropConfirmed);
  await search.confirmFix();assert.equal(navigatedBack,1);assert.equal(rec.data.press,'中信出版集团');assert.equal(rec.data.isbn,'9787521741124');assert.equal(rec.data.coverPath,'wxfile://durable-crop.jpg');assert.equal(rec.data.audienceIndex,3);assert.match(rec.data.reason,/长期学习/);assert.equal(rec.data.activityId,'2027-new-year');
  assert(!JSON.stringify([...storage.values()]).includes(pickedPath));
  const restored=page('../pages/recommend/recommend.js');restored.onShow();assert.equal(restored.data.press,'中信出版集团');assert.equal(restored.data.coverPath,'wxfile://durable-crop.jpg');assert.equal(restored.data.audienceIndex,3);assert.equal(restored.data.activityId,'2027-new-year');
  await restored.onSubmit();await restored.onSubmit();
  const books=repo.getState().books;assert.equal(books.length,2);assert.equal(books[0].press,'中信出版集团');assert.equal(books[0].coverPath,'wxfile://durable-crop.jpg');assert(!JSON.stringify(books).includes(pickedPath));assert.equal(books[0].activityId,'2027-new-year');assert(books.some(b=>b.id==='old'));
  restored.goPublishedCard();assert.equal(switchURL,'/pages/card/card?id='+encodeURIComponent(books[0].id));
  assert.equal(storage.has('recommendDraft'),false);
  const multi=page('../pages/bookSearch/bookSearch.js');pages=[restored,multi];multi.onLoad();scanRaw='搜索结果\n纳瓦尔宝典\n作者：某甲\n出版社：甲出版社\n投资宝典\n作者：某乙\n出版社：乙出版社';await multi.onChooseScreenshot();
  assert(multi.data.reviewIssue);assert.equal(multi.data.fixAuthor,'');assert.equal(multi.data.fixPress,'');assert.equal(multi.data.cropEnabled,false);assert.equal(multi.data.shotPath,'');
  await multi.confirmFix();assert.match(multi.data.fixError,/三项都要填/);
  const fallback=page('../pages/bookSearch/bookSearch.js');pages=[restored,fallback];fallback.onLoad();const native=wx.createVKSession;delete wx.createVKSession;await fallback.onChooseScreenshot();assert(fallback.data.showFix);assert.match(fallback.data.status,/不支持/);assert.equal(fallback.data.shotPath,pickedPath);assert.equal(fallback.data.cropEnabled,true);wx.createVKSession=native;
  const physical=page('../pages/bookSearch/bookSearch.js');restored.data.title='亲密关系';pages=[restored,physical];physical.onLoad();
  scanRaw='社会心理学\n精品译丛\n亲密关系\n(第6版)\nIntimate Relationships 6e\nRowland S. Miller\n[美]罗兰.米勒著\n王伟平;\n彭凯平 审校\n国工信出版集具感售';
  await physical.onChooseCoverPhoto();assert.equal(physical.data.mode,'photo');assert.equal(physical.data.fixTitle,'亲密关系（第6版）');assert.equal(physical.data.fixAuthor,'罗兰·米勒');assert.equal(physical.data.fixPress,'');assert.equal(physical.data.fixYear,'');assert.equal(physical.data.fixIsbn,'');assert.equal(physical.data.reviewIssue,false);assert(physical.data.cropEnabled);
  await physical.confirmFix();assert.match(physical.data.fixError,/三项都要填/);
  physical.onFixInput({currentTarget:{dataset:{field:'press'}},detail:{value:'人民邮电出版社'}});
  physical.setData({crop:{x:.103125,y:.082064,w:.711719,h:.872216}});physical.toggleCover({detail:{value:true}});assert(physical.data.cropConfirmed);
  await physical.confirmFix();assert.equal(restored.data.title,'亲密关系（第6版）');assert.equal(restored.data.press,'人民邮电出版社');assert.equal(restored.data.coverPath,'wxfile://durable-crop.jpg');
  assert(!JSON.stringify([...storage.values()]).includes(pickedPath));
  assert.equal(currentFestival(Date.parse('2026-12-29T16:00:00Z')).id,'2027-new-year');assert.equal(currentFestival(Date.parse('2027-01-03T16:00:00Z')),null);
  const sample={title:'长文',author:'作者',press:'出版社',reason:'长理由内容。'.repeat(85)+'末尾完整标记',question:'',audience:'partner'};
  const opts={templateId:'t1',skin:'classic',showRealm:false,showHonor:false,realmLabel:'',honorLabel:''};
  const ctx={labels:[],clearRect(){},fillRect(){},fillText(t){this.labels.push(String(t))},measureText(t){return{width:Array.from(String(t)).length*27}}};
  const height=posterHeightFor(ctx,750,sample,opts);assert(height>1000&&height<4096);drawPoster(ctx,750,height,sample,opts);assert(ctx.labels.join('').includes('末尾完整标记'));
  ctx.labels=[];drawPoster(ctx,750,1000,sample,opts);assert(ctx.labels.join('').includes('完整理由见荐书档案'));
  console.log('PASS native page mock: WeRead-only suggested search, copy/fail/resume, disabled jump and mock homepage-only options, electronic edition OCR/background/draft and old archive, activity, idempotent publish, direct card, multi-list, unsupported/manual fallback, long poster');
})().catch(e=>{console.error(e);process.exitCode=1});
