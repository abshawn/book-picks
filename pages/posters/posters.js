"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const repository_1 = require("../../services/repository");
const poster_1 = require("../../services/poster");
const posterQr_1 = require("../../services/posterQr");
const TEMPLATES = [
    { id: 't1', name: '最值得读的一本书', desc: '只放一本书和你的理由' },
    { id: 't2', name: '我的荐书单', desc: '把攒下来的书排成一张清单' },
    { id: 't3', name: '想读清单', desc: '留给未来的书' },
    { id: 't4', name: '给朋友的荐书单', desc: '按推荐对象成单' },
    { id: 't5', name: '给爸妈的荐书单', desc: '按推荐对象成单' },
    { id: 't6', name: '给孩子的荐书单', desc: '按推荐对象成单' },
    { id: 't7', name: '2027 好书榜', desc: '年度书目版式' },
    { id: 't8', name: '年度最佳清单', desc: '年度书目版式' },
    { id: 't9', name: '荐书官榜单', desc: '身份卡版式' },
    { id: 't10', name: '荐书官身份卡', desc: '身份卡版式' },
];
const AUDIENCE_TEXT = {
    self: '自己',
    friend: '朋友',
    parent: '爸妈',
    child: '孩子',
};
Page({
    data: {
        skinClass: '',
        templates: TEMPLATES,
        templateIndex: 0,
        books: [],
        selectedIndex: 0,
        showRealm: true,
        showHonor: true,
        realmLabel: '尚未起步',
        honorLabel: '',
        posterPath: '',
        generating: false,
    },
    onShow() {
        const state = repository_1.repo.getState();
        const books = state.books
            .filter((b) => b.validityStatus === 'valid')
            .map((b) => ({
            id: b.id,
            title: b.title,
            author: b.author,
            audienceText: AUDIENCE_TEXT[b.audience] || '朋友',
        }));
        const history = state.honorHistory[0];
        const honor = (0, poster_1.pickHonor)(state.honors, state.honorPicks);
        this.setData({
            skinClass: state.skin === 'classic' ? '' : `skin-${state.skin}`,
            books,
            selectedIndex: 0,
            realmLabel: history ? history.afterRealm : '尚未起步',
            honorLabel: honor ? honor.name : '',
        });
    },
    onTemplateChange(e) {
        this.setData({ templateIndex: Number(e.detail.value) });
    },
    selectBook(e) {
        this.setData({ selectedIndex: Number(e.currentTarget.dataset.index), posterPath: '' });
    },
    toggleRealm() {
        this.setData({ showRealm: !this.data.showRealm, posterPath: '' });
    },
    toggleHonor() {
        this.setData({ showHonor: !this.data.showHonor, posterPath: '' });
    },
    async generate() {
        if (this.data.generating)
            return;
        const picked = this.data.books[this.data.selectedIndex];
        if (!picked) {
            wx.showToast({ title: '还没有可分享的荐书', icon: 'none' });
            return;
        }
        this.setData({ generating: true });
        // 先取真实小程序码；失败时走文字标识，不阻断海报生成
        const qrPath = await (0, posterQr_1.getPosterQrLocalPath)((0, posterQr_1.qrSceneOf)(picked.id));
        const posterOptions = {
            showRealm: this.data.showRealm,
            showHonor: this.data.showHonor,
            realmLabel: this.data.realmLabel,
            honorLabel: this.data.honorLabel,
        };
        const query = wx.createSelectorQuery();
        query
            .select('#poster')
            .fields({ node: true, size: true })
            .exec(async (res) => {
            const node = res && res[0] && res[0].node;
            if (!node) {
                // 降级：旧版 canvas 上下文
                const ctx = wx.createCanvasContext('poster-old', this);
                const book = repository_1.repo.getState().books.find((b) => b.id === picked.id);
                if (book) {
                    const qrImage = await (0, posterQr_1.loadQrImage)(null, qrPath);
                    (0, poster_1.drawPoster)(ctx, 750, 1000, book, { ...posterOptions, qrImage });
                    ctx.draw(false, () => {
                        wx.canvasToTempFilePath({
                            canvasId: 'poster-old',
                            success: (r) => this.setData({ posterPath: r.tempFilePath, generating: false }),
                            fail: () => this.setData({ generating: false }),
                        }, this);
                    });
                }
                else {
                    this.setData({ generating: false });
                }
                return;
            }
            const canvas = node;
            canvas.width = 750;
            canvas.height = 1000;
            const ctx = canvas.getContext('2d');
            const book = repository_1.repo.getState().books.find((b) => b.id === picked.id);
            const qrImage = await (0, posterQr_1.loadQrImage)(canvas, qrPath);
            (0, poster_1.drawPoster)(ctx, 750, 1000, book, { ...posterOptions, qrImage });
            wx.canvasToTempFilePath({
                canvas: canvas,
                success: (r) => this.setData({ posterPath: r.tempFilePath, generating: false }),
                fail: () => this.setData({ generating: false }),
            }, this);
        });
    },
    saveToAlbum() {
        if (!this.data.posterPath)
            return;
        wx.saveImageToPhotosAlbum({
            filePath: this.data.posterPath,
            success: () => wx.showToast({ title: '已保存到相册' }),
            fail: () => wx.showToast({ title: '保存失败，请授权相册', icon: 'none' }),
        });
    },
});
