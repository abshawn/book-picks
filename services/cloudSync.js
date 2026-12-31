"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultSyncMeta = defaultSyncMeta;
exports.readSyncMeta = readSyncMeta;
exports.writeSyncMeta = writeSyncMeta;
exports.mergeStates = mergeStates;
exports.cloudAvailable = cloudAvailable;
exports.pullState = pullState;
exports.pushState = pushState;
const META_KEY = 'bookpick.sync.v1';
function defaultSyncMeta() {
    return { updatedAt: 0, lastSyncAt: 0, lastError: '', enabled: false, explicitConsent: false };
}
function readSyncMeta() {
    try {
        const raw = wx.getStorageSync(META_KEY);
        if (raw && typeof raw.updatedAt === 'number') {
            const meta = Object.assign(defaultSyncMeta(), raw);
            // Previous versions enabled sync by default; this is not explicit consent.
            return { ...meta, enabled: meta.explicitConsent === true && meta.enabled === true };
        }
    }
    catch (err) {
        // 读取失败用默认值
    }
    return defaultSyncMeta();
}
function writeSyncMeta(meta) {
    try {
        wx.setStorageSync(META_KEY, meta);
    }
    catch (err) {
        // 忽略：同步元数据不重要
    }
}
/**
 * 合并策略（纯函数，便于单测）：
 *  - 云端无数据 -> 用本地
 *  - 本地无数据 -> 用云端
 *  - 两边都有 -> 取 updatedAt 更大者；相等时本地优先
 */
function mergeStates(local, remote, localUpdatedAt, remoteUpdatedAt) {
    if (!remote)
        return { state: local, source: 'local' };
    if (!local)
        return { state: remote, source: 'remote' };
    if (remoteUpdatedAt > localUpdatedAt)
        return { state: remote, source: 'remote' };
    return { state: local, source: 'local' };
}
function cloudAvailable() {
    return typeof wx !== 'undefined' && !!wx.cloud;
}
async function pullState() {
    if (!cloudAvailable())
        return { ok: false, message: '云开发不可用' };
    try {
        const res = await wx.cloud.callFunction({
            name: 'stateSync',
            data: { action: 'get' },
        });
        const result = (res && res.result) || {};
        if (!result.ok)
            return { ok: false, message: result.message || '云端拉取失败' };
        return { ok: true, state: result.state || null, updatedAt: result.updatedAt || 0 };
    }
    catch (err) {
        return { ok: false, message: (err && err.message) || String(err) };
    }
}
async function pushState(state, updatedAt) {
    if (!cloudAvailable())
        return { ok: false, message: '云开发不可用' };
    try {
        const res = await wx.cloud.callFunction({
            name: 'stateSync',
            data: { action: 'put', state, updatedAt },
        });
        const result = (res && res.result) || {};
        if (!result.ok)
            return { ok: false, message: result.message || '云端写入失败' };
        return { ok: true, updatedAt: result.updatedAt };
    }
    catch (err) {
        return { ok: false, message: (err && err.message) || String(err) };
    }
}
