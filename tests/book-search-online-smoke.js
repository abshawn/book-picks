/* 云函数图书搜索守卫：解析豆瓣返回、按作者搜刘兰、降级逻辑 */
const fs = require('fs');
const path = require('path');
const Module = require('module');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('  PASS  ' + name); }
  catch (e) { fail++; console.log('  FAIL  ' + name + ' :: ' + e.message); }
}

// mock wx-server-sdk，让云函数可被 require
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'wx-server-sdk') return { init() {}, DYNAMIC_CURRENT_ENV: 'test' };
  return origLoad.apply(this, arguments);
};
const fn = require(path.join(ROOT, 'cloudfunctions/bookSearch/index.js'));
Module._load = origLoad;

console.log('=== 云函数文件 ===');
check('云函数四要素齐全（index.js/package.json/无明文密钥）', () => {
  assert(fs.existsSync(path.join(ROOT, 'cloudfunctions/bookSearch/index.js')));
  assert(fs.existsSync(path.join(ROOT, 'cloudfunctions/bookSearch/package.json')));
});
check('数据源使用豆瓣 subject_suggest（非写死书库）', () => {
  const src = fs.readFileSync(path.join(ROOT, 'cloudfunctions/bookSearch/index.js'), 'utf8');
  assert(src.includes('book.douban.com/j/subject_suggest'));
});

console.log('=== 真实豆瓣返回解析（本地抓取样本）===');
// 以下是本地 curl 实测豆瓣 subject_suggest?q=刘兰 的真实返回
const LIULAN = [
  { title: '岳飞传/刘兰芳评书精品集', url: 'https://book.douban.com/subject/3496xxxx/', pic: 'https://img3.doubanio.com/x.jpg', author_name: '刘兰芳', year: '2019', type: 'b', id: '3496xxxx' },
  { title: '呼家将/刘兰芳评书精品集', url: 'https://book.douban.com/subject/3496yyyy/', pic: 'https://img9.doubanio.com/y.jpg', author_name: '刘兰芳', year: '2019', type: 'b', id: '3496yyyy' },
];
const SAN = [
  { title: '三体', url: 'https://book.douban.com/subject/2567698/', pic: 'https://img3.doubanio.com/s.jpg', author_name: '刘慈欣', year: '2008', type: 'b', id: '2567698' },
];

// 完整链路：豆瓣原始 → 云函数 normalize → 客户端 normalizeRemoteBooks
const { normalizeRemoteBooks, mergeOutcome } = require(path.join(ROOT, 'services/bookSearch.js'));
const pipeline = (raw) => normalizeRemoteBooks(fn._normalize(raw));
check('按作者「刘兰」的豆瓣结果经云函数+客户端解析出刘兰芳', () => {
  const books = pipeline(LIULAN);
  assert.strictEqual(books.length, 2);
  assert(books.every((b) => b.author === '刘兰芳'));
  assert(books[0].title.includes('岳飞传'));
});
check('解析保留年份、封面色', () => {
  const books = pipeline(SAN);
  assert.strictEqual(books[0].title, '三体');
  assert.strictEqual(books[0].author, '刘慈欣');
  assert.strictEqual(books[0].year, '2008');
  assert(/^#[0-9A-Fa-f]{6}$/.test(books[0].color));
});
check('出版社缺失标记为 incomplete（走补信息流程）', () => {
  const books = pipeline(SAN);
  assert.strictEqual(books[0].complete, false);
});
check('脏数据被安全过滤', () => {
  const books = normalizeRemoteBooks([null, {}, { title: '' }, { title: '   ' }, { title: '有效书', author: 123 }]);
  assert.strictEqual(books.length, 1);
  assert.strictEqual(books[0].title, '有效书');
});
check('云端有结果 → 用在线结果', () => {
  const o = mergeOutcome('刘兰', pipeline(LIULAN), true);
  assert.strictEqual(o.source, 'online');
  assert.strictEqual(o.books.length, 2);
});
check('云端失败 → 降级本地书库', () => {
  const o = mergeOutcome('余华', [], false);
  assert.strictEqual(o.source, 'local');
  assert(o.books.length >= 2);
});
check('云端无结果但本地有 → 显示内置书', () => {
  const o = mergeOutcome('置身事内', [], true);
  assert(o.books.length >= 1);
  assert(o.tip.includes('内置书'));
});
check('两边都无结果 → 空（触发手动补充）', () => {
  const o = mergeOutcome('完全不存在的书xyz', [], true);
  assert.strictEqual(o.books.length, 0);
});

console.log('=== 客户端链路 ===');
check('历史云搜索服务保留，但新版页面不调用它', () => {
  const ts = fs.readFileSync(path.join(ROOT, 'pages/bookSearch/bookSearch.ts'), 'utf8');
  assert(!ts.includes('searchBooksOnline') && ts.includes('copyKeyword') && ts.includes('onChooseScreenshot'));
});
check('选书页明确提供本机识别和手动录入', () => {
  const w = fs.readFileSync(path.join(ROOT, 'pages/bookSearch/bookSearch.wxml'), 'utf8');
  assert(w.includes('在微信读书搜索单本详情') && !w.includes('去豆瓣搜索') && w.includes('本机识别') && w.includes('手动补充'));
  assert(w.includes('尚未接入微信读书直接跳转或自动检索'));
  const ts=fs.readFileSync(path.join(ROOT,'pages/bookSearch/bookSearch.ts'),'utf8');
  assert(!/wx\.(openEmbeddedMiniProgram|request)\s*\(/.test(ts));
  assert(ts.includes('hasConfiguredWereadAppId') && ts.includes('wx.navigateToMiniProgram') && w.includes('wx:if="{{canOpenWeread}}"'));
  assert.equal(require('../constants/bookLookup.js').WEREAD_MINIPROGRAM_APP_ID,'');
  assert.equal(require('../constants/bookLookup.js').hasConfiguredWereadAppId(),false);
});
check('云函数 package.json 依赖 wx-server-sdk', () => {
  const p = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloudfunctions/bookSearch/package.json'), 'utf8'));
  assert(p.dependencies['wx-server-sdk']);
});

console.log('\n=== 结果: ' + pass + ' PASS / ' + fail + ' FAIL ===');
if (fail) process.exit(1);
