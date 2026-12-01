"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const types_1 = require("../../models/types");
const repository_1 = require("../../services/repository");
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
    },
    onShow() {
        const state = repository_1.repo.getState();
        const skin = state.skin;
        const index = this.data.skins.findIndex((s) => s.key === skin);
        const effectiveCount = state.books.filter((b) => b.validityStatus === 'valid').length;
        const goodCount = state.reviews.filter((r) => r.totalScore >= 70).length;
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
});
