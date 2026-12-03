/**
 * 页面配置一致性自检：防止「tab 页白屏」类配置问题。
 * 检查：每个页面四件套齐全、tabBar 路径都在 pages 内、未启用会漏注入的
 * lazyCodeLoading、WXML 根节点带皮肤类、首页皮肤切换卡片存在。
 * 用法：node tests/page-config-smoke.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fails = 0;
const fail = (msg) => { fails += 1; console.log(`  FAIL  ${msg}`); };
const pass = (msg) => console.log(`  PASS  ${msg}`);

const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));

console.log('=== 页面四件套 ===');
for (const pg of app.pages) {
  const missing = ['.js', '.json', '.wxml', '.wxss'].filter(
    (ext) => !fs.existsSync(path.join(ROOT, pg + ext)),
  );
  if (missing.length) fail(`${pg} 缺文件: ${missing.join(',')}`);
  else pass(`${pg} 四件套齐全`);
}

console.log('=== tabBar 配置 ===');
for (const item of app.tabBar.list) {
  if (!app.pages.includes(item.pagePath)) fail(`tabBar ${item.text} 路径不在 pages: ${item.pagePath}`);
  else pass(`tabBar ${item.text} -> ${item.pagePath}`);
}

console.log('=== 按需注入检查 ===');
if (app.lazyCodeLoading) {
  fail(`启用了 lazyCodeLoading=${app.lazyCodeLoading}，未声明 json 的页面可能白屏`);
} else {
  pass('未启用 lazyCodeLoading，所有页面代码完整注入');
}

console.log('=== 皮肤类与切换入口 ===');
for (const pg of app.pages) {
  const wxml = fs.readFileSync(path.join(ROOT, pg + '.wxml'), 'utf8');
  if (!/class="page \{\{skinClass\}\}"/.test(wxml)) fail(`${pg} 根节点未绑定皮肤类`);
  else pass(`${pg} 根节点绑定皮肤类`);
}
const home = fs.readFileSync(path.join(ROOT, 'pages/index/index.wxml'), 'utf8');
if (/bindtap="onSkinChange"/.test(home) && /skin-options/.test(home)) {
  pass('首页有可见的皮肤切换卡片');
} else {
  fail('首页缺少皮肤切换卡片');
}
const homeJs = fs.readFileSync(path.join(ROOT, 'pages/index/index.js'), 'utf8');
if (/onSkinChange/.test(homeJs) && /setSkin/.test(homeJs)) pass('首页皮肤切换逻辑已编译到 JS');
else fail('首页皮肤切换逻辑缺失');

console.log(`\n总计 ${fails} 处配置问题（0 = 页面配置健康）`);
process.exitCode = fails ? 1 : 0;
