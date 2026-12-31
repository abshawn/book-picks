"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.repo = void 0;
exports.createEmptyState = createEmptyState;
exports.mergeLocalCloudPreservingHistory = mergeLocalCloudPreservingHistory;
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
/**
 * 状态归一化（根治真机白屏）：
 * 旧版本缓存可能只有 books/reviews/honors 三个数组，缺 profile、honorHistory、
 * honorPicks、activities 等字段。若原样返回，页面 onShow 访问缺失字段会抛
 * TypeError，导致整页空白（模拟器新装无旧缓存，常规测试发现不了）。
 * 这里对每个字段做类型校验并用空状态补全，保留用户已有数据。
 * 返回 null 表示完全不可用（非对象 / 连核心数组都没有）。
 */
function normalizeState(value) {
    if (!value || typeof value !== 'object')
        return null;
    const v = value;
    // 至少要有 books 数组，才认为是一份曾经有效的状态
    if (!Array.isArray(v.books))
        return null;
    const empty = createEmptyState();
    const profile = v.profile && typeof v.profile === 'object' ? v.profile : empty.profile;
    return {
        profile: {
            nickName: typeof profile.nickName === 'string' ? profile.nickName : '',
            avatarUrl: typeof profile.avatarUrl === 'string' ? profile.avatarUrl : '',
            joinedAt: typeof profile.joinedAt === 'number' && profile.joinedAt > 0
                ? profile.joinedAt : empty.profile.joinedAt,
        },
        books: v.books,
        reviews: Array.isArray(v.reviews) ? v.reviews : [],
        honors: Array.isArray(v.honors) ? v.honors : [],
        honorHistory: Array.isArray(v.honorHistory) ? v.honorHistory : [],
        honorPicks: Array.isArray(v.honorPicks) ? v.honorPicks : [],
        skin: v.skin && typeof v.skin === 'string' ? v.skin : 'classic',
        activities: Array.isArray(v.activities) ? v.activities : [],
    };
}
/** 合并写：1 秒内的多次保存只推一次云端，避免连续 add 触发多次云函数 */
let pushTimer = null;
let pendingPush = null;
function scheduleCloudPush(state) {
    const meta = (0, cloudSync_1.readSyncMeta)();
    const updatedAt = Date.now();
    (0, cloudSync_1.writeSyncMeta)({ ...meta, updatedAt });
    if (!meta.enabled)
        return;
    pendingPush = { state, updatedAt };
    if (pushTimer)
        return;
    pushTimer = setTimeout(async () => {
        pushTimer = null;
        const task = pendingPush;
        pendingPush = null;
        if (!task || !(0, cloudSync_1.readSyncMeta)().enabled)
            return;
        await exports.repo.syncNow();
    }, 1000);
}
/** Add missing IDs in both directions. Never replace a whole user's archive simply because one device is newer. */
function mergeLocalCloudPreservingHistory(local, remote) {
    const combine = (current, other) => {
        const seen = new Set(current.filter(x => x && x.id).map(x => x.id));
        const added = [];
        for (const value of other) {
            if (!value)
                continue;
            if (value.id && seen.has(value.id))
                continue;
            if (value.id)
                seen.add(value.id);
            added.push(value);
        }
        return [...current, ...added];
    };
    return { ...local,
        profile: local.profile.nickName ? local.profile : remote.profile,
        books: combine(local.books, remote.books), reviews: combine(local.reviews, remote.reviews),
        honors: combine(local.honors, remote.honors), honorHistory: combine(local.honorHistory, remote.honorHistory),
        honorPicks: Array.from(new Set([...local.honorPicks, ...remote.honorPicks])),
        activities: combine(local.activities, remote.activities),
    };
}
class HybridRepository {
    constructor() {
        this.fallback = null;
        this.syncTask = null;
    }
    getState() {
        try {
            const raw = wx.getStorageSync(STORAGE_KEY);
            const normalized = normalizeState(raw);
            if (normalized) {
                // 一次性迁移：把补全后的完整结构写回，避免每次读都做归一化
                if (!this.isSameState(raw, normalized)) {
                    try {
                        wx.setStorageSync(STORAGE_KEY, normalized);
                    }
                    catch (err) { /* 忽略 */ }
                }
                this.fallback = normalized;
                return normalized;
            }
        }
        catch (err) {
            // 读取失败：退回内存态，保证主流程可用
        }
        if (!this.fallback)
            this.fallback = createEmptyState();
        return this.fallback;
    }
    /** 判断归一化是否改动了结构（用于决定是否回写缓存） */
    isSameState(a, b) {
        if (!a || typeof a !== 'object')
            return false;
        const x = a;
        return Array.isArray(x.reviews) && Array.isArray(x.honors) &&
            Array.isArray(x.honorHistory) && Array.isArray(x.honorPicks) &&
            Array.isArray(x.activities) && !!x.profile &&
            typeof x.profile.joinedAt === 'number' && typeof x.skin === 'string';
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
        if (!(0, cloudSync_1.readSyncMeta)().enabled)
            return (0, cloudSync_1.readSyncMeta)();
        if (this.syncTask)
            return this.syncTask;
        this.syncTask = this.syncInternal();
        try {
            return await this.syncTask;
        }
        finally {
            this.syncTask = null;
        }
    }
    async syncInternal() {
        const pulled = await (0, cloudSync_1.pullState)();
        const meta = (0, cloudSync_1.readSyncMeta)();
        if (!meta.enabled)
            return meta;
        if (!pulled.ok) {
            (0, cloudSync_1.writeSyncMeta)({ ...meta, lastError: pulled.message || '云端暂不可用' });
            return (0, cloudSync_1.readSyncMeta)();
        }
        const local = this.getState(), remote = normalizeState(pulled.state);
        if (pulled.state && !remote) {
            (0, cloudSync_1.writeSyncMeta)({ ...meta, lastError: '云端旧数据格式未知，暂不覆盖' });
            return (0, cloudSync_1.readSyncMeta)();
        }
        const merged = remote ? mergeLocalCloudPreservingHistory(local, remote) : local;
        this.fallback = merged;
        try {
            wx.setStorageSync(STORAGE_KEY, merged);
        }
        catch (_) { }
        if (!(0, cloudSync_1.readSyncMeta)().enabled)
            return (0, cloudSync_1.readSyncMeta)();
        const updatedAt = Math.max(Date.now(), meta.updatedAt, pulled.updatedAt || 0);
        const pushed = await (0, cloudSync_1.pushState)(merged, updatedAt);
        const current = (0, cloudSync_1.readSyncMeta)();
        (0, cloudSync_1.writeSyncMeta)({ ...current, updatedAt: Math.max(current.updatedAt, updatedAt), lastSyncAt: pushed.ok ? Date.now() : current.lastSyncAt, lastError: pushed.ok ? '' : pushed.message || '云端暂不可用' });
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
