/* 设计稿还原度守卫：线性 SVG 图标、精确色板、三套皮肤组件分支 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('  PASS  ' + name); }
  catch (e) { fail++; console.log('  FAIL  ' + name + ' :: ' + e.message); }
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

console.log('=== 线性图标系统 ===');
check('icons.wxss 存在且由设计稿 SVG path 生成', () => {
  const s = read('styles/icons.wxss');
  assert(s.includes('.ico {') && s.includes('background-size:contain'));
  assert(s.includes('data:image/svg+xml;base64'));
  assert(s.includes('.ico-book-') && s.includes('.ico-shield-') && s.includes('.ico-star-'));
});
check('三页都引入了图标系统', () => {
  ['pages/index/index.wxss', 'pages/profile/profile.wxss', 'pages/recommend/recommend.wxss'].forEach((f) => {
    assert(read(f).includes('@import "../../styles/icons.wxss"'), f + ' 未引入图标');
  });
});
check('三页都不再用文字符号冒充图标', () => {
  ['pages/index/index.wxml', 'pages/profile/profile.wxml', 'pages/recommend/recommend.wxml'].forEach((f) => {
    const s = read(f);
    // 允许 › 这类文字箭头作为纯装饰，但不允许 ◌ ⚙ ◆ ★ 冒充图标
    ['◌', '⚙', '◆', '★'].forEach((sym) => assert(!s.includes(sym), `${f} 仍用 ${sym}`));
  });
});
check('三页图标带皮肤色调（iconTone）', () => {
  ['pages/index/index.ts', 'pages/profile/profile.ts', 'pages/recommend/recommend.ts'].forEach((f) => {
    const s = read(f);
    assert(s.includes('iconTone') && s.includes('TONE_OF'), f + ' 缺皮肤色调');
  });
  ['pages/index/index.wxml', 'pages/profile/profile.wxml', 'pages/recommend/recommend.wxml'].forEach((f) => {
    assert(read(f).includes('{{iconTone}}'), f + ' 图标未绑定色调');
  });
});

console.log('=== 设计稿精确色板 ===');
check('首页用设计稿精确色值（三套皮肤背景/强调色）', () => {
  const s = read('pages/index/index.wxss');
  ['#F7F5F0', '#F3EFE5', '#A74335', '#7C5E1E', '#526477', '#43536A'].forEach((c) => assert(s.includes(c), '缺 ' + c));
});
check('首页Web式主路径：品牌、荐书、档案、四个真实对象及节日', () => {
  const w = read('pages/index/index.wxml');
  ['brand-box','web-hero','我要荐书','查看我的','scene-grid','为爱人荐书','activity-card','footer-links'].forEach((c) => assert(w.includes(c), '缺 ' + c));
  assert(!w.includes('你已满足大乘晋升条件'));
});
check('我的页八区块齐全', () => {
  const w = read('pages/profile/profile.wxml');
  ['identity', 'stat-grid', 'realm-steps', 'honor-card', 'timeline', 'record-item', 'skin-row'].forEach((c) => assert(w.includes(c), '缺 ' + c));
  assert(w.indexOf('record-item')<w.indexOf('honor-card')&&w.includes('wx:if="{{showExtras}}"')&&!w.includes('运营活动管理 ›'));
});
check('荐书页评审态与固定底栏', () => {
  const w = read('pages/recommend/recommend.wxml');
  ['phase === \'reviewing\'', 'resultMode === \'revise\'', 'resultMode === \'human\'', 'showScores', 'bottom-bar'].forEach((c) => assert(w.includes(c), '缺 ' + c));
});

console.log('=== 三套皮肤组件分支 ===');
['pages/index/index.wxss', 'pages/recommend/recommend.wxss', 'pages/posters/posters.wxss', 'pages/profile/profile.wxss', 'pages/honor/honor.wxss'].forEach((f) => {
  check(f.split('/').pop() + ' 有三套皮肤分支', () => {
    const s = read(f);
    assert(s.includes('skin-oriental') && s.includes('skin-minimal'), '皮肤分支不全');
  });
});

console.log('\n=== 结果: ' + pass + ' PASS / ' + fail + ' FAIL ===');
if (fail) process.exit(1);
