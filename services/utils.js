"use strict";
/** 通用纯工具：不依赖 wx，便于本地单测直接 require。 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.makeId = makeId;
exports.monthKey = monthKey;
exports.formatDate = formatDate;
exports.clamp = clamp;
exports.unique = unique;
exports.similarity = similarity;
let seq = 0;
function makeId(prefix) {
    seq += 1;
    const time = Date.now().toString(36);
    const rand = Math.random().toString(36).slice(2, 6);
    return `${prefix}_${time}_${rand}${seq.toString(36)}`;
}
function monthKey(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${d.getMonth() + 1}`;
}
function formatDate(ts) {
    const d = new Date(ts);
    const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}
function unique(list) {
    return Array.from(new Set(list));
}
/** 文本相似度：用于检测「机械重复简介 / 鸡汤模板」的低级复制。 */
function similarity(a, b) {
    const setA = new Set(a.replace(/\s/g, '').split(''));
    const setB = new Set(b.replace(/\s/g, '').split(''));
    if (!setA.size || !setB.size)
        return 0;
    let same = 0;
    setA.forEach((ch) => {
        if (setB.has(ch))
            same += 1;
    });
    return same / Math.max(setA.size, setB.size);
}
