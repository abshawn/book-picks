/**
 * 页面运行时冒烟：在 Node 中模拟 wx / Page，逐个 require 页面 JS 并执行 onShow/onLoad。
 * 目的：捕获「模块加载期异常」和「生命周期异常」——这两类错误在真机上表现为整页空白。
 * 用法：node tests/page-runtime-smoke.js
 */
'use strict';
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const pages = [
  'pages/index/index',
  'pages/recommend/recommend',
  'pages/posters/posters',
  'pages/profile/profile',
  'pages/honor/honor',
  'pages/admin/admin',
];

let failed = 0;
const storage = new Map();
const noop = () => {};

global.wx = {
  getStorageSync: (k) => (storage.has(k) ? storage.get(k) : ''),
  setStorageSync: (k, v) => storage.set(k, v),
  removeStorageSync: (k) => storage.delete(k),
  cloud: null,
  showToast: noop,
  showModal: noop,
  navigateTo: noop,
  switchTab: noop,
  createSelectorQuery: () => ({ select: () => ({ fields: () => ({ exec: noop }) }) }),
};
global.App = noop;
global.getApp = () => ({});

const registered = new Map();
global.Page = (def) => {
  for (const key of Object.keys(registered)) { /* keep */ }
  registered.set(currentPage, def);
};
let currentPage = '';

function runPage(rel) {
  currentPage = rel;
  registered.delete(rel);
  const file = path.join(ROOT, rel + '.js');
  try {
    require(file);
  } catch (err) {
    console.error(`FAIL  ${rel}  模块加载异常: ${err && err.stack || err}`);
    failed += 1;
    return;
  }
  const def = registered.get(rel);
  if (!def) {
    console.error(`FAIL  ${rel}  Page() 未注册`);
    failed += 1;
    return;
  }
  for (const hook of ['onLoad', 'onShow']) {
    if (typeof def[hook] !== 'function') continue;
    const ctx = Object.assign({}, def, {
      data: Object.assign({}, def.data),
      setData(patch) { Object.assign(this.data, patch); },
    });
    try {
      const r = def[hook].call(ctx, {});
      if (r && typeof r.then === 'function') {
        r.catch((err) => {
          console.error(`FAIL  ${rel}  ${hook} 异步异常: ${err && err.message || err}`);
          failed += 1;
        });
      }
    } catch (err) {
      console.error(`FAIL  ${rel}  ${hook} 同步异常: ${err && err.stack || err}`);
      failed += 1;
      return;
    }
  }
  console.log(`PASS  ${rel}  data 字段 ${Object.keys(def.data || {}).length} 个`);
}

for (const p of pages) runPage(p);

setImmediate(() => {
  if (failed) {
    console.error(`\n${failed} 个页面运行时异常`);
    process.exitCode = 1;
  } else {
    console.log('\n全部页面生命周期无异常');
  }
});
