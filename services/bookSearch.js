"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeRemoteBooks = normalizeRemoteBooks;
exports.queryOrFeatured = queryOrFeatured;
exports.mergeOutcome = mergeOutcome;
exports.searchBooksOnline = searchBooksOnline;
/**
 * 图书搜索客户端：云函数实时搜（豆瓣）→ 失败降级本地书库。
 * 纯函数 merge/normalize 便于单测；云开发不可用时静默降级，主流程不中断。
 */
const bookCatalog_1 = require("../constants/bookCatalog");
/** 归一化云函数返回，防御字段缺失/类型错误 */
function normalizeRemoteBooks(list) {
    if (!Array.isArray(list))
        return [];
    const palette = ['#7E3A34', '#27566B', '#5C4E79', '#3E6B5B', '#8A6C3C', '#4A6178', '#6B4A5E', '#2F5D62'];
    return list.filter((x) => x && typeof x.title === 'string' && x.title.trim()).slice(0, 20).map((x, i) => ({
        title: String(x.title).trim(),
        author: x.author ? String(x.author).trim() : '',
        press: x.press ? String(x.press).trim() : '',
        year: x.year ? String(x.year).trim() : '',
        desc: x.desc ? String(x.desc) : '',
        color: /^#[0-9A-Fa-f]{6}$/.test(x.color) ? x.color : palette[i % palette.length],
        complete: !!x.complete,
    }));
}
/** 查询为空时展示猜你想找 */
function queryOrFeatured(keyword) {
    return { books: (0, bookCatalog_1.featuredBooks)(), source: 'local', tip: '' };
}
/** 云端结果为空 → 用本地书库再搜一次 */
function mergeOutcome(keyword, remoteBooks, onlineOk) {
    if (onlineOk && remoteBooks.length > 0) {
        return { books: remoteBooks, source: 'online', tip: '实时图书库' };
    }
    const local = (0, bookCatalog_1.searchBooks)(keyword);
    if (local.length > 0) {
        return { books: local, source: 'local', tip: onlineOk ? '实时库无结果 · 显示内置书' : '离线内置书' };
    }
    return { books: [], source: onlineOk ? 'online' : 'local', tip: '' };
}
/** 实际搜索：调云函数，任何失败都降级本地 */
async function searchBooksOnline(keyword) {
    const q = (keyword || '').trim();
    if (!q)
        return queryOrFeatured(q);
    try {
        if (typeof wx === 'undefined' || !wx.cloud) {
            return mergeOutcome(q, [], false);
        }
        const res = await wx.cloud.callFunction({
            name: 'bookSearch',
            data: { keyword: q },
        });
        const result = (res && res.result) || {};
        const remote = normalizeRemoteBooks(result.books);
        return mergeOutcome(q, remote, !!result.ok);
    }
    catch (err) {
        return mergeOutcome(q, [], false);
    }
}
