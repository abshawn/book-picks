/**
 * 真机白屏复现：模拟旧版本 / 残缺本地缓存，逐页执行 onShow，捕获抛错。
 * 真机上历史缓存可能缺字段，模拟器新装没有旧缓存，所以本地常规测试发现不了。
 * 用法：node tests/cache-migration-smoke.js
 */
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const STATE_KEY = 'bookpick.state.v1';
const pages = [
  'pages/index/index',
  'pages/recommend/recommend',
  'pages/posters/posters',
  'pages/profile/profile',
  'pages/honor/honor',
  'pages/admin/admin',
];

const storage = new Map();
const noop = () => {};
global.wx = {
  getStorageSync: (k) => (storage.has(k) ? storage.get(k) : ''),
  setStorageSync: (k, v) => storage.set(k, v),
  removeStorageSync: (k) => storage.delete(k),
  cloud: null,
  showToast: noop, showModal: noop, navigateTo: noop, switchTab: noop,
  createSelectorQuery: () => ({ select: () => ({ fields: () => ({ exec: noop }) }) }),
};
global.App = noop;
global.getApp = () => ({});
let currentPage = '';
global.Page = (def) => { registered.set(currentPage, def); };
const registered = new Map();

// 各页面的 onShow 定义（只加载一次）
const defs = new Map();
for (const rel of pages) {
  currentPage = rel;
  registered.delete(rel);
  try { require(path.join(ROOT, rel + '.js')); } catch (e) {
    console.error(`LOAD FAIL ${rel}: ${e.message}`);
    continue;
  }
  defs.set(rel, registered.get(rel));
}

const scenarios = [
  { name: 'A 完全无缓存', data: undefined },
  { name: 'B 只有三数组(旧版)', data: { books: [], reviews: [], honors: [] } },
  { name: 'C 缺 profile/honorHistory/honorPicks/activities', data: { books: [], reviews: [], honors: [], skin: 'classic' } },
  { name: 'D 有 honors 但缺 honorPicks', data: { books: [], reviews: [], honors: [{ id: 'h1', category: 'professional', displayStatus: 'achieved', name: 'X' }], honorHistory: [], skin: 'classic' } },
  { name: 'E honorPicks 为 null', data: { books: [], reviews: [], honors: [], honorHistory: [], honorPicks: null, skin: 'classic', activities: [], profile: { joinedAt: Date.now() } } },
];

let fails = 0;
for (const sc of scenarios) {
  console.log(`\n=== ${sc.name} ===`);
  storage.clear();
  if (sc.data !== undefined) storage.set(STATE_KEY, sc.data);
  // 清掉 repo 单例的内存兜底，强制走缓存
  const repoMod = require(path.join(ROOT, 'services/repository.js'));
  repoMod.repo.fallback = null;
  for (const rel of pages) {
    const def = defs.get(rel);
    if (!def) continue;
    const ctx = Object.assign({}, def, {
      data: Object.assign({}, def.data),
      setData(patch) { Object.assign(this.data, patch); },
    });
    try {
      if (typeof def.onShow === 'function') def.onShow.call(ctx, {});
      console.log(`  PASS  ${rel}`);
    } catch (e) {
      fails += 1;
      console.log(`  FAIL  ${rel}  ${e.name}: ${e.message}`);
    }
  }
}
console.log(`\n总计 ${fails} 处 onShow 抛错（每处都会导致真机整页白屏）`);
process.exitCode = fails ? 1 : 0;
