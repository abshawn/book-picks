/**
 * 真机启动链路复现：App.onLaunch -> repo.syncNow() 从云端拉到旧版残缺状态 ->
 * 写回本地 -> 各页面 onShow。验证云端污染不会重新引入白屏。
 * 用法：node tests/cloud-pollution-smoke.js
 */
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const STATE_KEY = 'bookpick.state.v1';
const SYNC_KEY = 'bookpick.sync.v1';

const storage = new Map();
const noop = () => {};
let cloudState = null; // 云端返回的旧状态
global.wx = {
  getStorageSync: (k) => (storage.has(k) ? storage.get(k) : ''),
  setStorageSync: (k, v) => storage.set(k, v),
  removeStorageSync: (k) => storage.delete(k),
  showToast: noop, showModal: noop, navigateTo: noop, switchTab: noop,
  cloud: {
    callFunction: ({ data }) => {
      if (data && data.action === 'get') {
        return Promise.resolve({ result: { ok: true, state: cloudState, updatedAt: Date.now() + 10000 } });
      }
      return Promise.resolve({ result: { ok: true } });
    },
  },
  createSelectorQuery: () => ({ select: () => ({ fields: () => ({ exec: noop }) }) }),
};
global.App = noop;
global.getApp = () => ({});
let currentPage = '';
const registered = new Map();
global.Page = (def) => { registered.set(currentPage, def); };

const pages = [
  'pages/index/index', 'pages/recommend/recommend', 'pages/posters/posters',
  'pages/profile/profile', 'pages/honor/honor', 'pages/admin/admin',
];
const defs = new Map();
for (const rel of pages) {
  currentPage = rel;
  try { require(path.join(ROOT, rel + '.js')); } catch (e) { console.error(`LOAD FAIL ${rel}: ${e.message}`); }
  defs.set(rel, registered.get(rel));
}

const repo = require(path.join(ROOT, 'services/repository.js')).repo;

async function run() {
  // 场景1：云端是旧版残缺状态（只有三数组）
  cloudState = { books: [], reviews: [], honors: [] };
  storage.clear();
  repo.fallback = null;
  storage.set(SYNC_KEY,{updatedAt:0,enabled:true,explicitConsent:true});
  await repo.syncNow();

  // App 启动后拉取云端数据落地
  const landed = storage.get(STATE_KEY);
  const fields = ['profile', 'books', 'reviews', 'honors', 'honorHistory', 'honorPicks', 'skin', 'activities'];
  const missing = fields.filter((k) => landed[k] === undefined);
  console.log(`云端旧数据同步后落地字段: ${fields.length - missing.length}/${fields.length} 完整` +
    (missing.length ? ` (缺 ${missing.join(',')})` : ''));

  let fails = 0;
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

  // 场景2：云端返回 honors 有值但缺 honorPicks
  cloudState = {
    books: [{ id: 'b1', title: 'T', author: 'A', reason: 'R', audience: 'self', validityStatus: 'valid' }],
    reviews: [],
    honors: [{ id: 'h1', name: 'X', category: 'professional', displayStatus: 'achieved' }],
    honorHistory: [],
    skin: 'oriental',
  };
  storage.clear();
  repo.fallback = null;
  storage.set(SYNC_KEY,{updatedAt:0,enabled:true,explicitConsent:true});
  await repo.syncNow();
  let fails2 = 0;
  for (const rel of pages) {
    const def = defs.get(rel);
    if (!def) continue;
    const ctx = Object.assign({}, def, {
      data: Object.assign({}, def.data),
      setData(patch) { Object.assign(this.data, patch); },
    });
    try {
      if (typeof def.onShow === 'function') def.onShow.call(ctx, {});
    } catch (e) {
      fails2 += 1;
      console.log(`  FAIL(场景2)  ${rel}  ${e.name}: ${e.message}`);
    }
  }
  console.log(`场景2 (honors有值缺honorPicks): ${fails2} 处抛错`);

  const total = fails + fails2 + (missing.length ? 1 : 0);
  console.log(`\n总计 ${total} 处问题（0 = 真机启动链路安全）`);
  process.exitCode = total ? 1 : 0;
}
run().catch((e) => { console.error('测试自身异常:', e); process.exitCode = 1; });
