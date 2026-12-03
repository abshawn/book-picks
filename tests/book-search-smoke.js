/* 图书搜索功能守卫：书名/作者搜索、无结果、信息不全、页面四件套、回填链路 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('  PASS  ' + name); }
  catch (e) { fail++; console.log('  FAIL  ' + name + ' :: ' + e.message); }
}

// 直接加载编译后的 commonjs 产物
const { searchBooks, featuredBooks, BOOK_CATALOG } = require(path.join(ROOT, 'constants/bookCatalog.js'));

console.log('=== 搜索逻辑 ===');
check('按书名搜索「置身事内」命中', () => {
  const r = searchBooks('置身事内');
  assert(r.length >= 1 && r[0].title === '置身事内' && r[0].author === '兰小欢');
});
check('按作者搜索「余华」命中多本', () => {
  const r = searchBooks('余华');
  assert(r.length >= 2 && r.every((b) => b.author.indexOf('余华') >= 0));
});
check('书名部分匹配「简史」命中多本', () => {
  assert(searchBooks('简史').length >= 2);
});
check('空格分词交集「余华 活着」只命中活着', () => {
  const r = searchBooks('余华 活着');
  assert(r.length >= 1 && r[0].title === '活着');
});
check('无结果返回空数组', () => {
  assert.strictEqual(searchBooks('不存在的书名xyz').length, 0);
});
check('猜你想找只返回信息完整的书', () => {
  const f = featuredBooks();
  assert(f.length > 0 && f.every((b) => b.complete === true));
});
check('书库含信息不全的书（走先补信息流程）', () => {
  assert(BOOK_CATALOG.some((b) => b.complete === false && !b.press));
});
check('每本书都有书名/作者/封面色', () => {
  BOOK_CATALOG.forEach((b) => { assert(b.title && b.author && /^#[0-9A-Fa-f]{6}$/.test(b.color)); });
});

console.log('=== 页面与入口 ===');
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
check('app.json 注册了 bookSearch 页', () => {
  const app = JSON.parse(read('app.json'));
  assert(app.pages.includes('pages/bookSearch/bookSearch'));
});
check('bookSearch 四件套齐全', () => {
  ['ts', 'js', 'json', 'wxml', 'wxss'].forEach((ext) => {
    assert(fs.existsSync(path.join(ROOT, 'pages/bookSearch/bookSearch.' + ext)), '缺 ' + ext);
  });
});
check('荐书页有搜索入口', () => {
  assert(read('pages/recommend/recommend.wxml').includes('goBookSearch'));
});
check('荐书页有回填方法 applyPickedBook', () => {
  const ts = read('pages/recommend/recommend.ts');
  assert(ts.includes('applyPickedBook') && ts.includes('pickedBookInfo'));
});
check('搜索页有手动补充入口', () => {
  const w = read('pages/bookSearch/bookSearch.wxml');
  assert(w.includes('openFix') && w.includes('手动补充书籍信息'));
});
check('补充要求书名作者出版社三项必填', () => {
  const ts = read('pages/bookSearch/bookSearch.ts');
  assert(ts.includes('!title || !author || !press') && ts.includes('三项都要填'));
});
check('搜索页选中后回填并 navigateBack', () => {
  const ts = read('pages/bookSearch/bookSearch.ts');
  assert(ts.includes('applyPickedBook') && ts.includes('wx.navigateBack'));
});
check('回填字段含书名/作者/封面色', () => {
  const ts = read('pages/bookSearch/bookSearch.ts');
  ['title: book.title', 'author: book.author', 'coverColor: book.color'].forEach((s) => assert(ts.includes(s)));
});

console.log('\n=== 结果: ' + pass + ' PASS / ' + fail + ' FAIL ===');
if (fail) process.exit(1);
