'use strict';
const assert=require('assert/strict'),fs=require('fs');
const {parseCoverPhoto}=require('../services/coverPhoto.js');
const {validCoverCrop,parseNativeScan}=require('../services/nativeOcr.js');
const {PAPERS,planRecommendCard,drawRecommendCard,wrapCardText,WEB_PROJECT_URL,copyCardText}=require('../services/recommendCard.js');
const raw='社会心理学\n精品译丛\n亲密关系\n(第6版)\nIntimate Relationships 6e\nRowland S. Miller\n[美]罗兰.米勒著\n王伟平;\n彭凯平 审校\n国工信出版集具感售';
const photo=parseCoverPhoto(raw,'亲密关系');
assert.equal(photo.title.value,'亲密关系（第6版）');assert.equal(photo.author.value,'罗兰·米勒');
assert.equal(photo.press.value,'');assert.equal(photo.year.value,'');assert.equal(photo.isbn.value,'');assert(!photo.reviewIssue);
assert.equal(parseCoverPhoto(raw,'亲密关系（第8版）').reviewIssue,'title_mismatch');
assert.equal(parseCoverPhoto(raw,'反向学习').author.value,'');
assert.equal(validCoverCrop({x:.103125,y:.082064,w:.711719,h:.872216},'photo'),true);
assert.equal(validCoverCrop({x:.103125,y:.082064,w:.711719,h:.872216},'detail'),false);
assert.equal(validCoverCrop({x:0,y:0,w:1,h:1},'photo'),false);
const multi=parseNativeScan('搜索结果\n甲书\n作者：甲\n出版社：甲社\n乙书\n作者：乙\n出版社：乙社',{width:100,height:200,data:new Uint8ClampedArray(80000)},'甲书','detail');assert.equal(multi.metadata.reviewIssue,'multiple_results');
function fakeContext(){return{labels:[],colors:[],images:[],clearRect(){},beginPath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},closePath(){},fill(){this.colors.push(this.fillStyle)},stroke(){},fillRect(){this.colors.push(this.fillStyle)},save(){},restore(){},rect(){},clip(){},drawImage(...a){this.images.push(a)},fillText(t){this.labels.push(String(t))},measureText(t){return{width:Array.from(String(t)).length*34}}}}
const reason='这是一次测试推荐，内容完整。'.repeat(40)+'（这段带括号）最后一段。';
const b={id:'anon-old',title:'示例书（第6版）',author:'示例作者',press:'示例出版社',reason,question:'如何思考？',year:'',isbn:'',audience:'partner',createdAt:Date.parse('2026-12-31T00:00:00Z'),validityStatus:'valid',coverPath:'wxfile://local-cover.jpg'};
const results=[];
for(const paper of PAPERS){
 const ctx=fakeContext(),o={paper:paper.id,showQuestion:true,showHonor:false,showProjectLink:true,coverImage:{width:478,height:780},qrImage:{width:328,height:328},qrKind:'web'};
 const l=planRecommendCard(ctx,b,o);assert(l.height>1000);assert.equal(l.reason.join(''),reason);
 assert(l.reason.every(x=>!/^[，。！？、；：）》】」』）’”]/.test(x)&&!/[（《【「『‘“]$/.test(x)));
 drawRecommendCard(ctx,b,o,l);assert(ctx.labels.join('').includes('最后一段。'));assert(ctx.labels.includes('推荐给「爱人」'));assert(ctx.labels.includes('荐书 BookRecs'));assert.equal(ctx.images.length,2);results.push(ctx.colors[0]);assert(!ctx.labels.some(x=>x.includes('境界 ·')));
}
assert.equal(new Set(results).size,3);assert(copyCardText(b,{showQuestion:true,showProjectLink:true}).endsWith(WEB_PROJECT_URL));
const qr=fs.readFileSync(require('path').join(__dirname,'../assets/bookrecs-qr.png'));assert(qr.length>1000 && qr.slice(1,4).toString()==='PNG');
const storage=new Map();let def,exported=[],saved=[],modal=0,deny=false;
const ctx=fakeContext(),canvas={getContext(){return ctx},createImage(){return{width:328,height:328,set src(v){this.path=v;setTimeout(()=>this.onload(),0)}}}};
global.Page=d=>{def=d};global.wx={
 getStorageSync:k=>storage.get(k)||'',setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),cloud:null,
 createSelectorQuery(){const q={select(){return q},node(){return q},exec(cb){cb([{node:canvas}])}};return q},
 canvasToTempFilePath(o){const p='wxfile://card-'+exported.length+'.png';exported.push({path:p,width:o.destWidth,height:o.destHeight});o.success({tempFilePath:p});},
 saveImageToPhotosAlbum(o){saved.push(o.filePath);if(deny)o.fail({errMsg:'auth deny'});else o.success();o.complete();},
 showToast(){},showModal(o){modal++;o.success({confirm:false})},openSetting(){},previewImage(){},switchTab(){},setClipboardData(o){o.success()},
};
const repo=require('../services/repository.js').repo;repo.reset();repo.addBook(b);require('../pages/card/card.js');
const p={...def,data:JSON.parse(JSON.stringify(def.data)),setData(v,cb){Object.assign(this.data,v);if(cb)cb()}};
const until=async(fn)=>{for(let i=0;i<100&& !fn();i++)await new Promise(r=>setTimeout(r,10));assert(fn())};
(async()=>{
 p.onLoad({id:b.id});p.onReady();await until(()=>!!p.data.previewPath&&!p.data.rendering);
 assert.equal(p.data.paper,'warm');assert.equal(p.data.showHonor,false);assert.equal(p.data.qrDescription,'可扫描的 BookRecs 网页二维码');
 p.saveImage();assert.equal(saved[0],p.data.previewPath);assert.equal(saved[0],exported[0].path);
 p.setPaper({currentTarget:{dataset:{paper:'ink'}}});await until(()=>exported.length===2&&!p.data.rendering);
 p.saveImage();assert.equal(saved[1],p.data.previewPath);assert.notEqual(saved[0],saved[1]);
 deny=true;p.saveImage();assert.equal(modal,1);
 p.changeAudience({detail:{value:2}});await until(()=>exported.length===3&&!p.data.rendering);
 assert.equal(repo.getState().books.length,1);assert.equal(repo.getState().books[0].audience,'parent');
 console.log('PASS physical-photo OCR/version/crop, three Web-card palettes, complete long text and punctuation, actual image/QR draw, preview path===save path, recipient update without duplicate');
})().catch(e=>{console.error(e);process.exitCode=1});
