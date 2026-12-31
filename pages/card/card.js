"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const repository_1 = require("../../services/repository");
const types_1 = require("../../models/types");
const recommendCard_1 = require("../../services/recommendCard");
const posterCover_1 = require("../../services/posterCover");
const cloudSync_1 = require("../../services/cloudSync");
const posterQr_1 = require("../../services/posterQr");
const nativeOcr_1 = require("../../services/nativeOcr");
const audiences = ['self', 'child', 'parent', 'friend', 'partner'];
let generation = 0;
function loadImage(canvas, path) {
    return new Promise(resolve => { if (!path) {
        resolve(null);
        return;
    } let done = false; const finish = (image) => { if (done)
        return; done = true; clearTimeout(t); resolve(image); }; const t = setTimeout(() => finish(null), 3500); try {
        const im = canvas.createImage();
        im.onload = () => finish(im);
        im.onerror = () => finish(null);
        im.src = path;
    }
    catch (_) {
        finish(null);
    } });
}
function exportPng(canvas, height) {
    return new Promise((resolve, reject) => wx.canvasToTempFilePath({ canvas, fileType: 'png', x: 0, y: 0, width: recommendCard_1.CARD_WIDTH, height, destWidth: recommendCard_1.CARD_WIDTH, destHeight: height,
        success: r => r.tempFilePath ? resolve(r.tempFilePath) : reject(new Error('未生成图片')), fail: () => reject(new Error('当前设备生成图片失败，请重试')) }));
}
function options(d) { return { paper: d.paper, showQuestion: d.showQuestion, showHonor: d.showHonor, showProjectLink: d.showProjectLink, realm: d.realm }; }
Page({
    data: { book: null, paper: 'warm', papers: recommendCard_1.PAPERS, audiences: audiences.map(x => types_1.AUDIENCE_LABELS[x]), audienceIndex: 0, showQuestion: true, showHonor: false, showProjectLink: true, previewPath: '', rendering: false, saving: false, error: '', qrDescription: '', realm: '' },
    onLoad(o) { const s = repository_1.repo.getState(); const b = s.books.find(x => x.id === o.id); if (!b) {
        this.setData({ error: '找不到这条荐书，请返回档案。' });
        return;
    } this.setData({ book: b, audienceIndex: audiences.indexOf(b.audience), realm: s.honorHistory?.[0]?.afterRealm || '' }); },
    onReady() { if (this.data.book)
        void this.generate(); },
    onUnload() { generation++; },
    async generate() {
        const b = this.data.book;
        if (!b)
            return;
        const g = ++generation;
        const opt = options(this.data);
        this.setData({ rendering: true, previewPath: '', error: '', qrDescription: '' });
        try {
            const canvas = await (0, nativeOcr_1.canvasNode)('#recommendCardCanvas');
            const cover = await (0, posterCover_1.loadPosterCover)(canvas, b.coverPath);
            // Existing cloud code is optional. Without explicit opt-in, the verified public Web QR is entirely local.
            let qr = null;
            let qrKind = 'web';
            if (opt.showProjectLink && (0, cloudSync_1.readSyncMeta)().enabled) {
                const path = await Promise.race([(0, posterQr_1.getPosterQrLocalPath)((0, posterQr_1.qrSceneOf)(b.id)), new Promise(r => setTimeout(() => r(''), 2500))]);
                if (path) {
                    qr = await loadImage(canvas, path);
                    if (qr)
                        qrKind = 'mini';
                }
            }
            if (opt.showProjectLink && !qr) {
                qr = await loadImage(canvas, recommendCard_1.WEB_QR_PATH);
                qrKind = 'web';
            }
            if (g !== generation)
                return;
            canvas.width = recommendCard_1.CARD_WIDTH;
            canvas.height = 1000;
            const layout = (0, recommendCard_1.planRecommendCard)(canvas.getContext('2d'), b, { ...opt, coverImage: cover, qrImage: qr, qrKind });
            canvas.height = layout.height;
            (0, recommendCard_1.drawRecommendCard)(canvas.getContext('2d'), b, { ...opt, coverImage: cover, qrImage: qr, qrKind }, layout);
            const path = await exportPng(canvas, layout.height);
            if (g !== generation)
                return;
            this.setData({ rendering: false, previewPath: path, qrDescription: opt.showProjectLink ? (qr ? (qrKind === 'mini' ? '微信小程序码' : '可扫描的 BookRecs 网页二维码') : '二维码读取失败，卡片保留真实网址') : '不展示荐书入口' });
        }
        catch (err) {
            if (g === generation)
                this.setData({ rendering: false, error: err?.message || '生成失败，请重试' });
        }
    },
    setPaper(e) { const paper = e.currentTarget.dataset.paper; if (!recommendCard_1.PAPERS.some(p => p.id === paper) || this.data.rendering || this.data.saving)
        return; this.setData({ paper }, () => void this.generate()); },
    setQuestion(e) { if (this.data.rendering || this.data.saving)
        return; this.setData({ showQuestion: !!e.detail.value }, () => void this.generate()); },
    setHonor(e) { if (this.data.rendering || this.data.saving)
        return; this.setData({ showHonor: !!e.detail.value }, () => void this.generate()); },
    setProjectLink(e) { if (this.data.rendering || this.data.saving)
        return; this.setData({ showProjectLink: !!e.detail.value }, () => void this.generate()); },
    changeAudience(e) {
        const b = this.data.book, index = Number(e.detail.value);
        if (!b || !audiences[index] || this.data.rendering || this.data.saving)
            return;
        const state = repository_1.repo.getState(), updated = { ...b, audience: audiences[index] };
        state.books = state.books.map(x => x.id === b.id ? { ...x, audience: updated.audience } : x);
        repository_1.repo.saveState(state);
        this.setData({ book: updated, audienceIndex: index }, () => void this.generate());
    },
    saveImage() {
        if (!this.data.previewPath || this.data.rendering || this.data.saving)
            return;
        const path = this.data.previewPath;
        this.setData({ saving: true });
        wx.saveImageToPhotosAlbum({ filePath: path, success: () => wx.showToast({ title: '已保存到相册' }), fail: (err) => {
                const msg = String(err?.errMsg || '');
                if (/auth deny|authorize|scope|denied/i.test(msg))
                    wx.showModal({ title: '保存权限', content: '请在设置中允许保存到相册，然后重试。', success: r => { if (r.confirm)
                            wx.openSetting({}); } });
                else
                    wx.showToast({ title: '保存失败，请重试', icon: 'none' });
            }, complete: () => this.setData({ saving: false }) });
    },
    previewImage() { if (this.data.previewPath)
        wx.previewImage({ urls: [this.data.previewPath] }); },
    copyText() { if (this.data.book)
        wx.setClipboardData({ data: (0, recommendCard_1.copyCardText)(this.data.book, options(this.data)), success: () => wx.showToast({ title: '已复制荐书文案' }), fail: () => wx.showToast({ title: '复制失败，请重试', icon: 'none' }) }); },
    finish() { wx.switchTab({ url: '/pages/profile/profile' }); },
});
