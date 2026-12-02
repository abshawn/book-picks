"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const types_1 = require("../../models/types");
const repository_1 = require("../../services/repository");
const reviewer_1 = require("../../services/reviewer");
const honor_1 = require("../../services/honor");
const rules_1 = require("../../constants/rules");
const utils_1 = require("../../services/utils");
const upload_1 = require("../../services/upload");
const aiReview_1 = require("../../services/aiReview");
function gradeOf(total) {
    if (total >= 85)
        return '优秀';
    if (total >= 70)
        return '良好';
    if (total >= 60)
        return '合格';
    return '不合格';
}
function toView(review) {
    return {
        totalScore: review.totalScore,
        grade: gradeOf(review.totalScore),
        reason: review.evaluationReason,
        suggestions: review.improvementSuggestions,
        dimensions: rules_1.DIMENSIONS.map((d) => ({
            key: d.key,
            label: d.label,
            score: review.dimensionScores[d.key] || 0,
        })),
        questionScore: review.questionQualityScore,
        reviewVersion: review.reviewVersion,
    };
}
Page({
    data: {
        skinClass: '',
        audiences: [
            { key: 'self', label: types_1.AUDIENCE_LABELS.self },
            { key: 'friend', label: types_1.AUDIENCE_LABELS.friend },
            { key: 'parent', label: types_1.AUDIENCE_LABELS.parent },
            { key: 'child', label: types_1.AUDIENCE_LABELS.child },
        ],
        audienceIndex: 0,
        title: '',
        author: '',
        reason: '',
        question: '',
        realmTag: '',
        submitting: false,
        submitted: false,
        validityStatus: '',
        validityReasons: [],
        reviewView: null,
        promotedRealm: '',
        provisionalRealm: '',
        coverLocalPath: '',
        coverPath: '',
        coverUploading: false,
        aiLoading: false,
        aiShadow: null,
    },
    onShow() {
        const skin = repository_1.repo.getState().skin;
        this.setData({ skinClass: skin === 'classic' ? '' : `skin-${skin}` });
    },
    onAudienceChange(e) {
        this.setData({ audienceIndex: Number(e.detail.value) });
    },
    onFieldInput(e) {
        const field = e.currentTarget.dataset.field;
        this.setData({ [field]: e.detail.value });
    },
    async onChooseCover() {
        if (this.data.coverUploading)
            return;
        const localPath = await (0, upload_1.chooseCover)();
        if (!localPath)
            return;
        this.setData({ coverLocalPath: localPath, coverUploading: true });
        const bookId = (0, utils_1.makeId)('cover');
        const result = await (0, upload_1.uploadCover)(localPath, bookId);
        this.setData({ coverPath: result.path, coverUploading: false });
        if (!result.ok) {
            wx.showToast({ title: result.message, icon: 'none' });
        }
    },
    async onAiShadow() {
        if (this.data.aiLoading)
            return;
        const state = repository_1.repo.getState();
        const book = state.books.find((b) => b.title === this.data.title && b.author === this.data.author) || state.books[0];
        if (!book)
            return;
        this.setData({ aiLoading: true });
        const ai = await (0, aiReview_1.requestAiReview)(book);
        if (!ai.ok || !ai.review) {
            this.setData({ aiLoading: false });
            wx.showToast({
                title: ai.code === 'NOT_CONFIGURED' ? 'AI 影子评审未启用' : ai.message || 'AI 评审失败',
                icon: 'none',
            });
            return;
        }
        const rule = (0, reviewer_1.reviewBook)(book, state.books.filter((b) => b.id !== book.id).map((b) => b.reason));
        if (!rule.review) {
            this.setData({ aiLoading: false });
            return;
        }
        const compared = (0, aiReview_1.shadowCompare)(rule.review, ai.review);
        this.setData({
            aiLoading: false,
            aiShadow: {
                ruleTotal: compared.ruleTotal,
                aiTotal: compared.aiTotal,
                delta: compared.delta,
                note: compared.note,
            },
        });
    },
    async onSubmit() {
        if (this.data.submitting)
            return;
        const title = this.data.title.trim();
        const author = this.data.author.trim();
        const reason = this.data.reason.trim();
        if (!title || !author) {
            wx.showToast({ title: '请填写书名和作者', icon: 'none' });
            return;
        }
        if (!reason) {
            wx.showToast({ title: '请填写推荐理由', icon: 'none' });
            return;
        }
        const state = repository_1.repo.getState();
        const audience = this.data.audiences[this.data.audienceIndex].key;
        const book = {
            id: (0, utils_1.makeId)('book'),
            title,
            author,
            reason,
            question: this.data.question.trim(),
            realm: this.data.realmTag.trim(),
            audience,
            topic: '',
            coverPath: this.data.coverPath,
            ownerName: state.profile.nickName,
            createdAt: Date.now(),
            validityStatus: 'invalid',
        };
        const result = (0, reviewer_1.reviewBook)(book, state.books.map((b) => b.reason));
        this.setData({
            submitted: true,
            validityStatus: result.validity.status,
            validityReasons: result.validity.reasons,
            reviewView: result.review ? toView(result.review) : null,
            promotedRealm: '',
            provisionalRealm: '',
        });
        // 基础检查不通过：不保存、不计入成长，允许修改后重交
        if (!result.review) {
            wx.showToast({ title: '未通过基础检查', icon: 'none' });
            return;
        }
        this.setData({ submitting: true });
        book.validityStatus = result.validity.status;
        repository_1.repo.addBook(book);
        repository_1.repo.addReview(result.review);
        // 荣誉推导：只对当前用户的荐书统计
        const derived = (0, honor_1.deriveHonors)(repository_1.repo.getState());
        derived.newHonors.forEach((h) => repository_1.repo.addHonor(h));
        if (derived.newHistory)
            repository_1.repo.addHonorHistory(derived.newHistory);
        this.setData({
            submitting: false,
            promotedRealm: derived.newHistory ? derived.newHistory.afterRealm : '',
            provisionalRealm: derived.provisionalRealm || '',
        });
        // 晋升用独立页面，不用 Toast 打断
        if (derived.newHistory) {
            wx.navigateTo({ url: '/pages/honor/honor' });
        }
    },
    goHonor() {
        wx.navigateTo({ url: '/pages/honor/honor' });
    },
    resetForm() {
        this.setData({
            submitted: false,
            title: '',
            author: '',
            reason: '',
            question: '',
            realmTag: '',
            validityStatus: '',
            validityReasons: [],
            reviewView: null,
            promotedRealm: '',
            provisionalRealm: '',
            coverLocalPath: '',
            coverPath: '',
            coverUploading: false,
            aiLoading: false,
            aiShadow: null,
        });
    },
});
