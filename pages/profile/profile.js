"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const types_1 = require("../../models/types");
const repository_1 = require("../../services/repository");
const cloudSync_1 = require("../../services/cloudSync");
const utils_1 = require("../../services/utils");
Page({
    data: {
        skinClass: '',
        skinLabel: '典雅荣誉风',
        skins: [
            { key: 'classic', label: types_1.SKIN_LABELS.classic },
            { key: 'oriental', label: types_1.SKIN_LABELS.oriental },
            { key: 'minimal', label: types_1.SKIN_LABELS.minimal },
        ],
        skinIndex: 0,
        nickName: '',
        realmLabel: '尚未起步',
        effectiveCount: 0,
        goodCount: 0,
        honorCount: 0,
        joinedDays: 0,
        pendingText: '独立采纳、同行者、年度荣誉、全局限量编号等：待开放（缺少真实数据）',
        syncText: '尚未同步',
        syncing: false,
    },
    onShow() {
        const state = repository_1.repo.getState();
        const skin = state.skin;
        const index = this.data.skins.findIndex((s) => s.key === skin);
        const effectiveCount = state.books.filter((b) => b.validityStatus === 'valid').length;
        const goodCount = state.reviews.filter((r) => r.totalScore >= 70).length;
        const syncMeta = (0, cloudSync_1.readSyncMeta)();
        const syncText = syncMeta.lastError
            ? `上次同步失败：${syncMeta.lastError}`
            : syncMeta.lastSyncAt
                ? `上次同步 ${(0, utils_1.formatDate)(syncMeta.lastSyncAt)}`
                : '尚未同步';
        this.setData({
            skinClass: skin === 'classic' ? '' : `skin-${skin}`,
            skinLabel: types_1.SKIN_LABELS[skin] || types_1.SKIN_LABELS.classic,
            skinIndex: index >= 0 ? index : 0,
            nickName: state.profile.nickName || '',
            realmLabel: state.honorHistory.length ? state.honorHistory[0].afterRealm : '尚未起步',
            effectiveCount,
            goodCount,
            honorCount: state.honors.filter((h) => h.displayStatus === 'achieved').length,
            joinedDays: Math.max(1, Math.floor((Date.now() - state.profile.joinedAt) / 86400000) + 1),
            syncText,
        });
    },
    onSkinChange(e) {
        const index = Number(e.detail.value);
        const skin = this.data.skins[index].key;
        repository_1.repo.setSkin(skin);
        this.setData({
            skinIndex: index,
            skinClass: skin === 'classic' ? '' : `skin-${skin}`,
            skinLabel: types_1.SKIN_LABELS[skin],
        });
    },
    goHonor() {
        wx.navigateTo({ url: '/pages/honor/honor' });
    },
    async onSync() {
        if (this.data.syncing)
            return;
        this.setData({ syncing: true, syncText: '正在同步…' });
        const meta = await repository_1.repo.syncNow();
        this.setData({
            syncing: false,
            syncText: meta.lastError
                ? `同步失败：${meta.lastError}`
                : `已同步 ${(0, utils_1.formatDate)(meta.lastSyncAt || Date.now())}`,
        });
        wx.showToast({
            title: meta.lastError ? '云端不可用，已保留本地数据' : '同步完成',
            icon: 'none',
        });
    },
});
