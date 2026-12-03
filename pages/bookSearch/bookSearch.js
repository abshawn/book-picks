"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const bookCatalog_1 = require("../../constants/bookCatalog");
const bookSearch_1 = require("../../services/bookSearch");
const BUILD_TAG = 'v2.2 · 12-03';
function toViews(list) {
    return list.map((b, i) => ({ ...b, key: `${b.title}-${i}` }));
}
let searchTimer = null;
let searchSeq = 0;
Page({
    data: {
        buildTag: BUILD_TAG,
        skinClass: 'skin-classic',
        keyword: '',
        results: toViews((0, bookCatalog_1.featuredBooks)()),
        searching: false,
        isFeatured: true,
        sourceTip: '',
        showFix: false,
        fixTitle: '',
        fixAuthor: '',
        fixPress: '',
        fixError: '',
    },
    onLoad() {
        try {
            const pages = getCurrentPages();
            const prev = pages[pages.length - 2];
            const skin = prev && prev.data && prev.data.skinClass ? prev.data.skinClass : 'skin-classic';
            this.setData({ skinClass: skin });
        }
        catch (e) { /* 保留默认皮肤 */ }
    },
    onInput(e) {
        const keyword = (e.detail.value || '').trim();
        if (!keyword) {
            if (searchTimer)
                clearTimeout(searchTimer);
            searchSeq++;
            this.setData({ keyword: '', results: toViews((0, bookCatalog_1.featuredBooks)()), searching: false, isFeatured: true, sourceTip: '' });
            return;
        }
        this.setData({ keyword, searching: true, isFeatured: false, sourceTip: '正在搜索…' });
        // 防抖 350ms + 序号防止旧请求覆盖新结果
        const seq = ++searchSeq;
        if (searchTimer)
            clearTimeout(searchTimer);
        searchTimer = setTimeout(async () => {
            const outcome = await (0, bookSearch_1.searchBooksOnline)(keyword);
            if (seq !== searchSeq)
                return;
            this.setData({
                results: toViews((0, bookSearch_1.normalizeRemoteBooks)(outcome.books)),
                searching: false,
                sourceTip: outcome.tip,
            });
        }, 350);
    },
    clearKeyword() {
        if (searchTimer)
            clearTimeout(searchTimer);
        searchSeq++;
        this.setData({ keyword: '', results: toViews((0, bookCatalog_1.featuredBooks)()), searching: false, isFeatured: true, sourceTip: '' });
    },
    onPick(e) {
        const index = Number(e.currentTarget.dataset.index);
        const book = this.data.results[index];
        if (!book)
            return;
        if (!book.complete) {
            // 信息不全：进入补充页（书名/作者/出版社三项必填）
            this.setData({
                showFix: true,
                fixTitle: book.title,
                fixAuthor: book.author,
                fixPress: book.press || '',
                fixError: '',
            });
            return;
        }
        this._returnBook(book);
    },
    openFix() {
        this.setData({ showFix: true, fixTitle: this.data.keyword, fixAuthor: '', fixPress: '', fixError: '' });
    },
    onFixInput(e) {
        const field = e.currentTarget.dataset.field;
        this.setData({ ['fix' + field.charAt(0).toUpperCase() + field.slice(1)]: e.detail.value, fixError: '' });
    },
    confirmFix() {
        const title = (this.data.fixTitle || '').trim();
        const author = (this.data.fixAuthor || '').trim();
        const press = (this.data.fixPress || '').trim();
        if (!title || !author || !press) {
            this.setData({ fixError: '书名、作者、出版社三项都要填，其余可以留空' });
            return;
        }
        this._returnBook({
            title, author, press, year: '',
            desc: '', color: '#4A6178', complete: true,
        });
    },
    closeFix() { this.setData({ showFix: false, fixError: '' }); },
    _returnBook(book) {
        try {
            const pages = getCurrentPages();
            const prev = pages[pages.length - 2];
            if (prev && typeof prev.applyPickedBook === 'function') {
                prev.applyPickedBook({
                    title: book.title,
                    author: book.author,
                    press: book.press,
                    year: book.year,
                    coverColor: book.color,
                });
            }
        }
        catch (e) { /* 回填失败不阻断返回 */ }
        wx.navigateBack();
    },
    noop() { },
});
