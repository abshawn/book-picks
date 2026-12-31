"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const types_1 = require("../../models/types");
const repository_1 = require("../../services/repository");
const rules_1 = require("../../constants/rules");
const utils_1 = require("../../services/utils");
const cloudSync_1 = require("../../services/cloudSync");
const skin_1 = require("../../services/skin");
const BUILD_TAG = 'v2.6 · 12-31';
const TONE_OF = { classic: 'gold', oriental: 'red', minimal: 'blue' };
const SKINS = [
    { key: 'classic', name: '典雅', label: '典雅荣誉风' },
    { key: 'oriental', name: '东方', label: '东方修仙风' },
    { key: 'minimal', name: '极简', label: '现代极简风' },
];
function dateText(ts) {
    if (!ts)
        return '';
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function toHonorView(h) {
    const status = h.displayStatus || 'unachieved';
    const icon = h.category === 'realm' ? 'shield' : h.category === 'event' ? 'clock' : 'seal';
    return {
        name: h.name,
        condition: h.conditionText || '',
        dateText: h.achievedAt ? `获得于 ${dateText(h.achievedAt)} · 规则 V1.0` : '',
        status,
        statusText: status === 'pending_open' ? '待开放' : status === 'unachieved' ? '未获得' : '',
        icon,
    };
}
Page({
    data: {
        buildTag: BUILD_TAG,
        skinClass: 'skin-classic',
        isMinimal: false,
        iconTone: 'gold',
        skinLabel: '典雅荣誉风',
        skins: SKINS,
        skinIndex: 0,
        nickName: '我',
        initial: '我',
        joinedText: '',
        effectiveCount: 0,
        goodCount: 0,
        qualifiedQuestionCount: 0,
        realmSteps: [],
        realmNow: '炼气',
        realmGapText: '',
        realmHonors: [],
        professionalHonors: [],
        eventHonors: [],
        noHonor: true,
        timeline: [],
        records: [],
        syncText: '档案仅存本机', syncEnabled: false, showExtras: false,
        syncing: false,
    },
    onShow() {
        try {
            this.refresh();
        }
        catch (e) { /* 静态骨架保留 */ }
    },
    refresh() {
        const state = repository_1.repo.getState();
        const books = state.books || [];
        const reviews = state.reviews || [];
        const honors = state.honors || [];
        const history = state.honorHistory || [];
        const effective = books.filter((b) => b && b.validityStatus === 'valid');
        const good = reviews.filter((r) => r && r.totalScore >= 70);
        const qualifiedQ = reviews.filter((r) => r && (r.questionQualityScore || 0) >= 80).length;
        const avg = reviews.length
            ? Math.round(reviews.reduce((s, r) => s + (r.totalScore || 0), 0) / reviews.length)
            : 0;
        const coverage = new Set(effective.map((b) => b.audience).filter(Boolean)).size;
        const realmNow = history.length ? history[0].afterRealm : '炼气';
        const realmIdx = Math.max(0, rules_1.REALM_ORDER.indexOf(realmNow));
        const steps = rules_1.REALM_ORDER.map((r, i) => ({
            name: r,
            reached: i <= realmIdx,
            current: i === realmIdx,
        }));
        const next = rules_1.REALM_RULES[realmIdx + 1];
        let gap = '已达最高境界，继续写下你的荐书。';
        if (next) {
            const parts = [];
            parts.push(`有效 ${effective.length}/${next.effectiveCount}${effective.length >= next.effectiveCount ? ' ✓' : ''}`);
            if (next.goodCount > 0)
                parts.push(`良好 ${good.length}/${next.goodCount}${good.length >= next.goodCount ? ' ✓' : ''}`);
            if (next.minQualityBand && next.minQualityBand.includes('优秀')) {
                parts.push(`均分 ${avg}/85${avg >= 85 ? ' ✓' : ''}`);
            }
            else if (next.minQualityBand && next.minQualityBand.includes('良好')) {
                parts.push(`均分 ${avg}/70${avg >= 70 ? ' ✓' : ''}`);
            }
            if (next.audienceCoverage > 0) {
                parts.push(`覆盖 ${coverage}/${next.audienceCoverage} 类${coverage >= next.audienceCoverage ? ' ✓' : ''}`);
            }
            gap = `距离「${next.realm}」还需：${parts.join(' · ')}`;
        }
        const realmHonors = honors.filter((h) => h && h.category === 'realm').map(toHonorView);
        const professional = honors.filter((h) => h && h.category === 'professional').map(toHonorView);
        const event = honors.filter((h) => h && h.category === 'event').map(toHonorView);
        // 设计稿固定展示的待开放占位（不伪造数据）
        professional.push({
            name: '同行者', condition: '需真实采纳数据，当前阶段开放条件不具备',
            dateText: '', status: 'pending_open', statusText: '待开放', icon: 'seal',
        });
        if (!event.length) {
            event.push({
                name: '2027 首批荐书人', condition: '需活动窗口确认，暂不开放',
                dateText: '', status: 'pending_open', statusText: '待开放', icon: 'clock',
            });
        }
        const timeline = history.slice(0, 5).map((h) => ({
            date: dateText(h.promotedAt),
            title: `晋入${h.afterRealm}`,
            desc: `${h.effectiveCount} 条有效荐书，其中 ${h.qualityStats.goodCount} 条达到良好。`,
            icon: 'shield',
        }));
        if (effective.length) {
            const first = effective[effective.length - 1];
            timeline.unshift({
                date: dateText(first.createdAt), title: '你的第一步',
                desc: '完成第一条有效荐书，记在这里。', icon: 'star',
            });
        }
        const records = effective.map((b) => {
            const r = reviews.find((rv) => rv && rv.recommendationId === b.id);
            const score = r ? r.totalScore : 0;
            const grade = score >= 85 ? '优秀' : score >= 70 ? '良好' : score >= 60 ? '合格' : '待提升';
            const aud = { self: '自己', friend: '朋友', parent: '爸妈', child: '孩子', partner: '爱人' };
            return { coverPath: b.coverPath || '', id: b.id, book: b.title, audience: aud[b.audience] || '待确认', grade, edition: [b.author, b.press, b.year].filter(Boolean).join(' · '), date: dateText(b.createdAt), reason: b.reason || '', topic: b.topic || '' };
        });
        const skin = (state.skin || 'classic');
        (0, skin_1.applySkinChrome)(skin);
        const skinIndex = Math.max(0, SKINS.findIndex((s) => s.key === skin));
        const nick = state.profile && state.profile.nickName ? state.profile.nickName : '我';
        const joined = state.profile && state.profile.joinedAt ? state.profile.joinedAt : 0;
        const d = joined ? new Date(joined) : null;
        const syncMeta = (0, cloudSync_1.readSyncMeta)();
        const syncText = !syncMeta.enabled ? '档案仅存本机（云同步默认关闭）' : syncMeta.lastError
            ? '云端暂不可用，本机档案不受影响'
            : syncMeta.updatedAt > syncMeta.lastSyncAt
                ? '本地有更新，等待同步'
                : syncMeta.lastSyncAt
                    ? `已同步 ${(0, utils_1.formatDate)(syncMeta.lastSyncAt)}`
                    : '尚未同步';
        this.setData({
            skinClass: `skin-${skin}`,
            isMinimal: skin === 'minimal',
            iconTone: TONE_OF[skin] || 'gold',
            skinLabel: types_1.SKIN_LABELS[skin] || '典雅荣誉风',
            skinIndex,
            nickName: nick,
            initial: nick.slice(0, 1),
            joinedText: d ? `${realmNow} · 加入于 ${d.getFullYear()} 年 ${d.getMonth() + 1} 月` : realmNow,
            effectiveCount: effective.length,
            goodCount: good.length,
            qualifiedQuestionCount: qualifiedQ,
            realmSteps: steps,
            realmNow,
            realmGapText: gap,
            realmHonors,
            professionalHonors: professional,
            eventHonors: event,
            noHonor: !honors.length && !history.length,
            timeline,
            records,
            syncText, syncEnabled: syncMeta.enabled,
        });
    },
    onSkinChange(e) {
        const index = Number(e.currentTarget.dataset.index);
        const option = SKINS[index];
        if (!option)
            return;
        try {
            repository_1.repo.setSkin(option.key);
        }
        catch (e) { /* 忽略 */ }
        (0, skin_1.applySkinChrome)(option.key);
        this.setData({
            skinIndex: index,
            skinClass: `skin-${option.key}`,
            isMinimal: option.key === 'minimal',
            iconTone: TONE_OF[option.key] || 'gold',
            skinLabel: types_1.SKIN_LABELS[option.key],
        });
        wx.showToast({ title: `已切换到${types_1.SKIN_LABELS[option.key]}`, icon: 'none' });
    },
    goHonor() { wx.navigateTo({ url: '/pages/honor/honor' }); },
    openRecordCard(e) { const id = e.currentTarget.dataset.id; if (!id)
        return; wx.navigateTo({ url: '/pages/card/card?id=' + encodeURIComponent(id) }); },
    goPosters() { wx.navigateTo({ url: '/pages/posters/posters' }); },
    goRecommend() { wx.setStorageSync('recommendOpen', 'newOrResume'); wx.switchTab({ url: '/pages/recommend/recommend' }); },
    toggleExtras() { this.setData({ showExtras: !this.data.showExtras }); },
    toggleSync(e) { if (!e.detail.value) {
        const meta = (0, cloudSync_1.readSyncMeta)();
        (0, cloudSync_1.writeSyncMeta)({ ...meta, enabled: false, explicitConsent: false });
        this.setData({ syncEnabled: false, syncText: '档案仅存本机' });
        return;
    } wx.showModal({ title: '开启个人云同步？', content: '会将你确认发布的书目信息、推荐理由、提问和荣誉等同步至个人云档案；不会上传原图或书封。既有本机与云端记录将按ID合并，不覆盖删除。', success: r => { if (r.confirm) {
            (0, cloudSync_1.writeSyncMeta)({ ...(0, cloudSync_1.readSyncMeta)(), enabled: true, explicitConsent: true });
            this.setData({ syncEnabled: true, syncText: '已开启，点击立即同步' });
        }
        else
            this.setData({ syncEnabled: false }); }, fail: () => this.setData({ syncEnabled: false }) }); },
    goAdmin() { wx.navigateTo({ url: '/pages/admin/admin' }); },
    noop() { },
    async onSync() {
        if (this.data.syncing || !(0, cloudSync_1.readSyncMeta)().enabled)
            return;
        this.setData({ syncing: true, syncText: '正在同步…' });
        const meta = await repository_1.repo.syncNow();
        this.setData({
            syncing: false,
            syncText: meta.lastError ? '云端暂不可用，本机档案不受影响' : `已同步 ${(0, utils_1.formatDate)(meta.lastSyncAt || Date.now())}`,
        });
        if (!meta.lastError)
            this.refresh();
    },
});
