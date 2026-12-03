/**
 * 页面配置与抗白屏自检：
 *  - 每个页面四件套齐全、tabBar 路径在 pages 内、未启用 lazyCodeLoading
 *  - WXML 根节点写死 skin-classic 基础类（即使 onShow 失败也有样式骨架）
 *  - 三个主 tab 页 onShow 有 try-catch 兜底（异常不整页白屏）
 *  - 三个主 tab 页有版本标识（真机可确认是否新包）
 *  - 三个主 tab 页 WXML 无 CSS 变量依赖（规避真机基础库兼容）
 *  - 皮肤切换入口在「我的」页（Gate2 视觉稿 A5）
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
const MAIN_TABS = ['pages/index/index', 'pages/recommend/recommend', 'pages/profile/profile'];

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

console.log('=== 抗白屏守卫（三个主 tab 页）===');
for (const pg of MAIN_TABS) {
  const wxml = fs.readFileSync(path.join(ROOT, pg + '.wxml'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, pg + '.js'), 'utf8');
  // 根节点写死基础皮肤类
  if (/class="page skin-classic/.test(wxml)) pass(`${pg} 根节点写死皮肤基础类`);
  else fail(`${pg} 根节点未写死皮肤基础类`);
  // 版本标识
  if (/buildTag/.test(wxml) && /v\d+\.\d+\s*·\s*\d{2}-\d{2}/.test(js)) pass(`${pg} 有版本标识（可确认新包）`);
  else fail(`${pg} 缺少版本标识`);
  // onShow try-catch（JS 产物里 onShow 调用被 try 包裹）
  if (/onShow\(\)\s*\{[\s\S]{0,80}try\s*\{/.test(js)) pass(`${pg} onShow 有 try-catch 兜底`);
  else fail(`${pg} onShow 无异常兜底`);
  // 无 CSS 变量依赖
  const wxss = fs.readFileSync(path.join(ROOT, pg + '.wxss'), 'utf8');
  if (/var\(--/.test(wxss)) fail(`${pg} WXSS 仍依赖 CSS 变量`);
  else pass(`${pg} WXSS 无 CSS 变量依赖`);
}

console.log('=== 皮肤切换入口 ===');
const profile = fs.readFileSync(path.join(ROOT, 'pages/profile/profile.wxml'), 'utf8');
if (/bindtap="onSkinChange"/.test(profile)) pass('我的页有皮肤切换入口（对齐 Gate2 A5）');
else fail('我的页缺少皮肤切换入口');
const homeJs = fs.readFileSync(path.join(ROOT, 'pages/index/index.js'), 'utf8');
if (/onSkinChange/.test(homeJs) && /setSkin/.test(homeJs)) pass('首页皮肤切换逻辑已编译到 JS');
else fail('首页皮肤切换逻辑缺失');

console.log('\n总计 ' + fails + ' 处配置问题（0 = 页面配置健康）');
process.exitCode = fails ? 1 : 0;
