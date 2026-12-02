"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.repo = void 0;
exports.createEmptyState = createEmptyState;
const cloudSync_1 = require("./cloudSync");
const STORAGE_KEY = 'bookpick.state.v1';
function createEmptyState() {
    return {
        profile: { nickName: '', avatarUrl: '', joinedAt: Date.now() },
        books: [],
        reviews: [],
        honors: [],
        honorHistory: [],
        honorPicks: [],
        skin: 'classic',
        activities: [],
    };
}
function isState(value) {
    if (!value || typeof value !== 'object')
        return false;
    const v = value;
    return Array.isArray(v.books) && Array.isArray(v.reviews) && Array.isArray(v.honors);
}
/** 合并写：1 秒内的多次保存只推一次云端，避免连续 add 触发多次云函数 */
let pushTimer = null;
let pendingPush = null;
function scheduleCloudPush(state) {
    const meta = (0, cloudSync_1.readSyncMeta)();
    if (!meta.enabled)
        return;
    const updatedAt = Date.now();
    (0, cloudSync_1.writeSyncMeta)({ ...meta, updatedAt });
    pendingPush = { state, updatedAt };
    if (pushTimer)
        return;
    pushTimer = setTimeout(async () => {
        pushTimer = null;
        const task = pendingPush;
        pendingPush = null;
        if (!task)
            return;
        const result = await (0, cloudSync_1.pushState)(task.state, task.updatedAt);
        const current = (0, cloudSync_1.readSyncMeta)();
        (0, cloudSync_1.writeSyncMeta)({
            ...current,
            lastSyncAt: result.ok ? Date.now() : current.lastSyncAt,
            lastError: result.ok ? '' : result.message || '云端同步失败',
        });
    }, 1000);
}
class HybridRepository {
    constructor() {
        this.fallback = null;
    }
    getState() {
        try {
            const raw = wx.getStorageSync(STORAGE_KEY);
            if (isState(raw))
                return raw;
        }
        catch (err) {
            // 读取失败：退回内存态，保证主流程可用
        }
        if (!this.fallback)
            this.fallback = createEmptyState();
        return this.fallback;
    }
    saveState(state) {
        this.fallback = state;
        try {
            wx.setStorageSync(STORAGE_KEY, state);
        }
        catch (err) {
            // 写入失败：保留内存态
        }
        scheduleCloudPush(state);
    }
    addBook(book) {
        const state = this.getState();
        state.books.unshift(book);
        this.saveState(state);
    }
    addReview(review) {
        const state = this.getState();
        state.reviews.unshift(review);
        this.saveState(state);
    }
    addHonor(honor) {
        const state = this.getState();
        state.honors.unshift(honor);
        this.saveState(state);
    }
    addHonorHistory(record) {
        const state = this.getState();
        state.honorHistory.unshift(record);
        this.saveState(state);
    }
    addActivity(activity) {
        const state = this.getState();
        state.activities.unshift(activity);
        this.saveState(state);
    }
    updateActivity(activity) {
        const state = this.getState();
        const index = state.activities.findIndex((item) => item.id === activity.id);
        if (index >= 0) {
            state.activities[index] = activity;
            this.saveState(state);
        }
    }
    setProfileNick(nickName, avatarUrl) {
        const state = this.getState();
        state.profile.nickName = nickName;
        state.profile.avatarUrl = avatarUrl;
        this.saveState(state);
    }
    setSkin(skin) {
        const state = this.getState();
        state.skin = skin;
        this.saveState(state);
    }
    setHonorPicks(ids) {
        const state = this.getState();
        state.honorPicks = ids;
        this.saveState(state);
    }
    async syncNow() {
        const local = this.getState();
        const meta = (0, cloudSync_1.readSyncMeta)();
        const pulled = await (0, cloudSync_1.pullState)();
        if (!pulled.ok) {
            (0, cloudSync_1.writeSyncMeta)({ ...meta, lastError: pulled.message || '云端拉取失败' });
            return (0, cloudSync_1.readSyncMeta)();
        }
        const merged = (0, cloudSync_1.mergeStates)(local, pulled.state || null, meta.updatedAt, pulled.updatedAt || 0);
        if (merged.source === 'remote' && merged.state) {
            this.fallback = merged.state;
            try {
                wx.setStorageSync(STORAGE_KEY, merged.state);
            }
            catch (err) {
                // 内存态已更新
            }
            (0, cloudSync_1.writeSyncMeta)({
                ...(0, cloudSync_1.readSyncMeta)(),
                lastSyncAt: Date.now(),
                lastError: '',
            });
        }
        else {
            const pushed = await (0, cloudSync_1.pushState)(local, meta.updatedAt);
            (0, cloudSync_1.writeSyncMeta)({
                ...(0, cloudSync_1.readSyncMeta)(),
                lastSyncAt: pushed.ok ? Date.now() : 0,
                lastError: pushed.ok ? '' : pushed.message || '云端写入失败',
            });
        }
        return (0, cloudSync_1.readSyncMeta)();
    }
    reset() {
        this.fallback = createEmptyState();
        try {
            wx.removeStorageSync(STORAGE_KEY);
        }
        catch (err) {
            // 内存态已重置
        }
        (0, cloudSync_1.writeSyncMeta)({ ...(0, cloudSync_1.readSyncMeta)(), updatedAt: Date.now() });
    }
}
exports.repo = new HybridRepository();
