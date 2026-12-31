"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const nativeOcr_1 = require("../../services/nativeOcr");
const metadataParser_1 = require("../../services/metadataParser");
const coverSuggest_1 = require("../../services/coverSuggest");
const isbn_1 = require("../../services/isbn");
const bookLookup_1 = require("../../constants/bookLookup");
const BUILD_TAG = 'v2.6 · 12-31';
const PHOTO_CROP = { x: .06, y: .06, w: .88, h: .88 };
const DEFAULT_CROP = { x: .05, y: .14, w: .25, h: .38 };
const LOOKUP_KEY = 'bookpick.lookup.v1';
let activeScan = null;
let taskVersion = 0;
function cropPatch(rect) { const crop = (0, coverSuggest_1.normalizeCropRect)(rect); return { crop, cropX: Math.round(crop.x * 100), cropY: Math.round(crop.y * 100), cropW: Math.round(crop.w * 100), cropH: Math.round(crop.h * 100) }; }
function clearImage() { return { shotPath: '', shotWidth: 0, shotHeight: 0, cropEnabled: false, cropConfirmed: false, reviewIssue: false, rawText: '', showRaw: false, ...cropPatch(DEFAULT_CROP) }; }
function stopScan() { taskVersion++; if (activeScan)
    activeScan.cancel(); activeScan = null; }
function saveLookup(keyword, seed, copied = false) { try {
    wx.setStorageSync(LOOKUP_KEY, { keyword, seed, copied, savedAt: Date.now() });
}
catch (_) { } }
Page({
    data: {
        buildTag: BUILD_TAG, skinClass: 'skin-classic', keyword: '', lookupSeed: '', lookupCopied: false, canOpenWeread: false, busy: false, status: '',
        showFix: false, fixTitle: '', fixAuthor: '', fixPress: '', fixYear: '', fixIsbn: '', fixError: '',
        mode: 'detail', ...clearImage(),
    },
    onLoad() {
        try {
            const pages = getCurrentPages();
            const prev = pages[pages.length - 2];
            const skin = prev?.data?.skinClass || 'skin-classic';
            const lookup = wx.getStorageSync(LOOKUP_KEY);
            const seed = typeof prev?.data?.title === 'string' ? prev.data.title : '';
            const fresh = lookup && lookup.seed === seed && typeof lookup.keyword === 'string' &&
                typeof lookup.savedAt === 'number' && Date.now() >= lookup.savedAt && Date.now() - lookup.savedAt < 86400000;
            const keyword = fresh ? lookup.keyword : seed;
            this.setData({ skinClass: skin, keyword, lookupSeed: seed, lookupCopied: !!(fresh && lookup.copied),
                canOpenWeread: (0, bookLookup_1.hasConfiguredWereadAppId)() && typeof wx.navigateToMiniProgram === 'function' });
        }
        catch (_) { }
    },
    onUnload() { stopScan(); try {
        wx.removeStorageSync(LOOKUP_KEY);
    }
    catch (_) { } },
    onHide() { if (this.data.busy)
        this.cancelScan(); },
    onInput(e) { const keyword = String(e.detail.value || ''); this.setData({ keyword, lookupCopied: false }); saveLookup(keyword, this.data.lookupSeed); },
    clearKeyword() { this.setData({ keyword: '', lookupCopied: false }); saveLookup('', this.data.lookupSeed); },
    copyKeyword() {
        const keyword = this.data.keyword.trim();
        if (!keyword) {
            wx.showToast({ title: '先输入书名', icon: 'none' });
            return;
        }
        saveLookup(keyword, this.data.lookupSeed);
        this.setData({ lookupCopied: false });
        // No verified public WeRead mini-program AppID/search path; do not fabricate a jump.
        // Copy only the title; never request a WeRead account/credential or send a search query to a server.
        wx.setClipboardData({ data: keyword,
            success: () => {
                if (this.data.keyword.trim() === keyword) {
                    this.setData({ lookupCopied: true });
                    saveLookup(keyword, this.data.lookupSeed, true);
                }
                wx.showToast({ title: '已复制，请打开微信读书', icon: 'none' });
            },
            fail: () => wx.showToast({ title: '复制失败，请手动输入书名', icon: 'none' }),
        });
    },
    openWereadHome() {
        if (!(0, bookLookup_1.hasConfiguredWereadAppId)() || typeof wx.navigateToMiniProgram !== 'function') {
            wx.showToast({ title: '请自行打开微信读书', icon: 'none' });
            return;
        }
        saveLookup(this.data.keyword, this.data.lookupSeed, this.data.lookupCopied);
        // Explicit user gesture only. No unverified target search path or keyword parameters.
        wx.navigateToMiniProgram({
            appId: bookLookup_1.WEREAD_MINIPROGRAM_APP_ID,
            envVersion: 'release',
            fail: () => wx.showToast({ title: '未打开，请自行打开微信读书', icon: 'none' }),
        });
    },
    async onChooseScreenshot() { await this.chooseIntake('detail'); },
    async onChooseCoverPhoto() { await this.chooseIntake('photo'); },
    async chooseIntake(mode) {
        if (this.data.busy)
            return;
        const choosingVersion = taskVersion;
        const path = await (0, nativeOcr_1.chooseScreenshot)(wx, mode);
        if (!path || choosingVersion !== taskVersion)
            return;
        stopScan();
        const version = taskVersion;
        this.setData({ ...clearImage(), mode, busy: true, status: mode === 'photo' ? '正在本机识别实体书封…' : '正在本机识别单本详情…', showFix: true, fixTitle: this.data.keyword.trim(), fixAuthor: '', fixPress: '', fixYear: '', fixIsbn: '', fixError: '' });
        // Even when OCR is unavailable, present the selected photo and let the user manually crop/confirm.
        let dimensions = null;
        try {
            dimensions = await (0, nativeOcr_1.imageInfo)(path);
            if (version !== taskVersion)
                return;
            if (!(0, nativeOcr_1.nativeOcrAvailable)())
                throw new Error('当前微信版本不支持原生图片识别，请手动录入');
            const pixels = await (0, nativeOcr_1.readScreenshot)(path);
            if (version !== taskVersion)
                return;
            const node = await (0, nativeOcr_1.canvasNode)('#ocrWebgl');
            if (version !== taskVersion)
                return;
            activeScan = (0, nativeOcr_1.runNativeOcr)(pixels, node);
            const raw = await activeScan.promise;
            if (version !== taskVersion)
                return;
            const result = (0, nativeOcr_1.parseNativeScan)(raw, pixels, this.data.keyword, mode);
            const metadata = result.metadata;
            const issue = metadata.reviewIssue;
            const scale = Math.min(620 / pixels.width, 720 / pixels.height);
            const blocked = issue === 'multiple_results';
            const rect = issue ? (mode === 'photo' ? PHOTO_CROP : DEFAULT_CROP) : result.suggestion.rect;
            this.setData({
                busy: false, showFix: true, status: issue === 'title_mismatch' ? '书名或版次有差异，请手动核对字段和裁切范围；不会自动采用其他书的信息。' : issue ? metadataParser_1.SCREENSHOT_REVIEW_MESSAGES[issue] : (!metadata.press.value ? '本地识别完成，出版社未可靠识别，请手动补充，年份/ISBN可留空。' : '本地识别完成，请核对后确认。'),
                fixTitle: metadata.title.value || this.data.keyword.trim(), fixAuthor: issue ? '' : metadata.author.value, fixPress: issue ? '' : metadata.press.value, fixYear: issue ? '' : metadata.year.value, fixIsbn: issue ? '' : metadata.isbn.value,
                shotPath: blocked ? '' : path, shotWidth: Math.round(pixels.width * scale), shotHeight: Math.round(pixels.height * scale), ...cropPatch(rect),
                cropEnabled: !blocked, cropConfirmed: false, reviewIssue: !!issue, rawText: raw,
            });
        }
        catch (err) {
            if (version !== taskVersion)
                return;
            const scale = dimensions ? Math.min(620 / dimensions.width, 720 / dimensions.height) : 0;
            this.setData({ ...clearImage(), mode, busy: false, showFix: true,
                status: (err?.message || '识别失败') + '。可手动填写书目信息' + (dimensions ? '，并自行裁切封面。' : '。'),
                fixTitle: this.data.keyword.trim(),
                shotPath: dimensions ? path : '', shotWidth: dimensions ? Math.round(dimensions.width * scale) : 0, shotHeight: dimensions ? Math.round(dimensions.height * scale) : 0,
                cropEnabled: !!dimensions, ...cropPatch(mode === 'photo' ? PHOTO_CROP : DEFAULT_CROP) });
        }
        finally {
            if (version === taskVersion)
                activeScan = null;
        }
    },
    cancelScan() { stopScan(); this.setData({ ...clearImage(), busy: false, showFix: true, status: '已停止识别，请手动填写或重新选择图片。' }); },
    openFix() { stopScan(); this.setData({ ...clearImage(), busy: false, showFix: true, status: '', fixTitle: this.data.keyword.trim(), fixAuthor: '', fixPress: '', fixYear: '', fixIsbn: '', fixError: '' }); },
    onFixInput(e) { const field = e.currentTarget.dataset.field; if (!['title', 'author', 'press', 'year', 'isbn'].includes(field))
        return; this.setData({ ['fix' + field.charAt(0).toUpperCase() + field.slice(1)]: String(e.detail.value || ''), fixError: '' }); },
    toggleRaw() { this.setData({ showRaw: !this.data.showRaw }); },
    onCropChange(e) { const key = e.currentTarget.dataset.field; if (!['x', 'y', 'w', 'h'].includes(key))
        return; const next = { ...this.data.crop, [key]: Number(e.detail.value) / 100 }; this.setData({ ...cropPatch(next), cropConfirmed: false }); },
    toggleCover(e) { const wanted = !!e.detail.value; if (wanted && !(0, nativeOcr_1.validCoverCrop)(this.data.crop, this.data.mode)) {
        this.setData({ cropConfirmed: false });
        wx.showToast({ title: '请将框缩到单本书封范围', icon: 'none' });
        return;
    } this.setData({ cropConfirmed: wanted }); },
    async confirmFix() {
        if (this.data.busy)
            return;
        const title = this.data.fixTitle.trim(), author = this.data.fixAuthor.trim(), press = this.data.fixPress.trim(), year = this.data.fixYear.trim(), isbn = this.data.fixIsbn.trim();
        if (!title || !author || !press) {
            this.setData({ fixError: '书名、作者、出版社三项都要填，其余可以留空' });
            return;
        }
        if (isbn && !(0, isbn_1.validateIsbn)(isbn).valid) {
            this.setData({ fixError: 'ISBN 校验未通过；请核对，或留空。' });
            return;
        }
        let coverPath = '';
        if (this.data.cropConfirmed && this.data.cropEnabled && this.data.shotPath) {
            this.setData({ busy: true, fixError: '' });
            try {
                const canvas = await (0, nativeOcr_1.canvasNode)('#cropCanvas');
                coverPath = await (0, nativeOcr_1.saveLocalCoverCrop)(this.data.shotPath, this.data.crop, canvas, wx, this.data.mode);
            }
            catch (err) {
                this.setData({ busy: false, cropConfirmed: false, fixError: err?.message || '书封保存失败，可不保存封面' });
                return;
            }
            this.setData({ busy: false });
        }
        stopScan();
        this.setData(clearImage());
        this._returnBook({ title, author, press, year, isbn, coverColor: '#4A6178', coverPath, coverSource: coverPath ? 'screenshot_crop' : undefined });
    },
    closeFix() { stopScan(); this.setData({ ...clearImage(), busy: false, showFix: false, fixError: '', status: '' }); },
    _returnBook(book) {
        try {
            const pages = getCurrentPages();
            const prev = pages[pages.length - 2];
            if (prev && typeof prev.applyPickedBook === 'function')
                prev.applyPickedBook(book);
            wx.removeStorageSync(LOOKUP_KEY);
        }
        catch (_) { }
        wx.navigateBack();
    },
    noop() { },
});
