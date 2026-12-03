/**
 * 白屏守卫：模拟真机上各种异常，确认三个主 tab 页的 onShow 不抛错、静态骨架保留。
 * 场景：
 *  1. 正常空状态
 *  2. getStorageSync 抛错（存储不可用）
 *  3. 缓存是残缺旧结构（缺字段）
 *  4. 缓存是垃圾数据（数字/字符串）
 *  5. 云端状态字段全错
 * 只要 onShow 不抛异常，WXML 里写死的文案就能显示，不会整页白。
 * 用法：node tests/blank-screen-guard.js
 */
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const MAIN_TABS = ['pages/index/index', 'pages/recommend/recommend', 'pages/profile/profile'];

let failed = 0;
const fail = (msg) => { failed += 1; console.log(`  FAIL  ${msg}`); };
const pass = (msg) => console.log(`  PASS  ${msg}`);

const noop = () => {};
let storageImpl;

global.wx = {
  getStorageSync: (k) => storageImpl(k),
  setStorageSync: noop,
  removeStorageSync: noop,
  cloud: null,
  showToast: noop,
  showModal: noop,
  navigateTo: noop,
  switchTab: noop,
  setNavigationBarColor: noop,
  setBackgroundColor: noop,
  createSelectorQuery: () => ({ select: () => ({ fields: () => ({ exec: noop }) }) }),
};
global.App = noop;
global.getApp = () => ({});

const registered = new Map();
let currentPage = '';
global.Page = (def) => { registered.set(currentPage, def); };

function loadPage(rel) {
  currentPage = rel;
  registered.delete(rel);
  delete require.cache[require.resolve(path.join(ROOT, rel + '.js'))];
  require(path.join(ROOT, rel + '.js'));
  return registered.get(rel);
}

const SCENARIOS = [
  {
    name: '正常空状态',
    impl: () => '',
  },
  {
    name: 'getStorageSync 抛错',
    impl: () => { throw new Error('storage unavailable'); },
  },
  {
    name: '残缺旧缓存（只有部分数组）',
    impl: () => ({ books: [{ id: 'b1', title: 'X', author: 'Y', reason: 'z', validityStatus: 'valid', audience: 'friend' }], reviews: [] }),
  },
  {
    name: '垃圾数据（数字）',
    impl: () => 12345,
  },
  {
    name: '垃圾数据（字符串）',
    impl: () => 'corrupted',
  },
  {
    name: '字段类型全错',
    impl: () => ({ books: 'not-array', reviews: {}, honors: null, honorHistory: 'x', profile: 'x', skin: 123, activities: 5 }),
  },
];

for (const page of MAIN_TABS) {
  console.log(`\n=== ${page} ===`);
  for (const sc of SCENARIOS) {
    storageImpl = sc.impl;
    let def;
    try {
      def = loadPage(page);
    } catch (err) {
      fail(`${sc.name}: 模块加载异常 ${err.message}`);
      continue;
    }
    if (!def) { fail(`${sc.name}: Page 未注册`); continue; }
    const ctx = Object.assign({}, def, {
      data: Object.assign({}, def.data),
      setData(patch) { Object.assign(this.data, patch); },
    });
    try {
      if (typeof def.onLoad === 'function') def.onLoad.call(ctx, {});
      if (typeof def.onShow === 'function') def.onShow.call(ctx);
      // 校验：data 仍有内容（静态骨架字段在）
      if (!ctx.data || Object.keys(ctx.data).length === 0) {
        fail(`${sc.name}: data 被清空`);
      } else {
        pass(`${sc.name}: onShow 无异常，data ${Object.keys(ctx.data).length} 字段保留`);
      }
    } catch (err) {
      fail(`${sc.name}: onShow 抛错 ${err.message}`);
    }
  }
}

setImmediate(() => {
  console.log(`\n总计 ${failed} 处白屏风险`);
  process.exitCode = failed ? 1 : 0;
});
