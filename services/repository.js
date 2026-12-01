"use strict";
/**
 * 数据仓储 · 本地 Storage 实现
 *
 * 页面只依赖 Repository 接口。云开发集合接入时新增 CloudRepository 并替换
 * 导出的 repo 实例即可，业务规则与页面无需改动（PRD 待决事项 B）。
 * 写入失败时保留内存态（PRD 第七节），不因存储异常让主流程崩溃。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.repo = void 0;
exports.createEmptyState = createEmptyState;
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
class LocalRepository {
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
            // 写入失败：保留内存态，由调用方决定是否提示用户
        }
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
    reset() {
        this.fallback = createEmptyState();
        try {
            wx.removeStorageSync(STORAGE_KEY);
        }
        catch (err) {
            // 忽略：内存态已重置
        }
    }
}
exports.repo = new LocalRepository();
