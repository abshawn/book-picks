"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAPERS = exports.WEB_QR_PATH = exports.WEB_PROJECT_URL = exports.CARD_WIDTH = void 0;
exports.wrapCardText = wrapCardText;
exports.cardDate = cardDate;
exports.planRecommendCard = planRecommendCard;
exports.drawRecommendCard = drawRecommendCard;
exports.copyCardText = copyCardText;
const types_1 = require("../models/types");
exports.CARD_WIDTH = 1040;
exports.WEB_PROJECT_URL = 'https://abshawn.github.io/bookRecs/';
exports.WEB_QR_PATH = '/assets/bookrecs-qr.png';
exports.PAPERS = [
    { id: 'paper', label: '素纸', color: '#FFFFFF' },
    { id: 'warm', label: '宣纸暖', color: '#FBF6EC' },
    { id: 'ink', label: '墨夜', color: '#1D1E1C' },
];
const palettes = {
    paper: { bg: '#FFFFFF', ink: '#1F1E1B', border: '#E5E1D8', muted: '#6B685F', line: '#DAD7CE', tag: '#F1EFE9', seal: '#A34536', gold: '#A37A32' },
    warm: { bg: '#FBF6EC', ink: '#2A251E', border: '#E6D9C2', muted: '#6B655A', line: '#DCD5C8', tag: '#EFE9E0', seal: '#A34536', gold: '#A37A32' },
    ink: { bg: '#1D1E1C', ink: '#F2EEE6', border: '#30312E', muted: '#B6B3AC', line: '#45443F', tag: '#33342F', seal: '#C97D6E', gold: '#C9A35F' },
};
const serif = '"Noto Serif CJK SC","Songti SC","SimSun",serif';
const sans = '"Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif';
const font = (size, bold = false, body = false) => `${bold ? 'bold ' : ''}${size}px ${body ? serif : sans}`;
/** Greedy measured wrap, preserving line breaks and blank paragraphs. */
function wrapCardText(ctx, text, width) {
    const output = [];
    for (const paragraph of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
        let line = '';
        for (const char of Array.from(paragraph)) {
            if (line && ctx.measureText(line + char).width > width) {
                if (/[，。！？、；：）》】」』）’”…,\.!?;:]/.test(char)) {
                    line += char;
                }
                else {
                    // Chinese punctuation prohibitions: opening brackets/quotes belong with next glyph.
                    const carry = line.match(/[（《【「『（‘“(\[]+$/)?.[0] || '';
                    const before = carry ? line.slice(0, -carry.length) : line;
                    if (before)
                        output.push(before);
                    line = carry + char;
                }
            }
            else
                line += char;
        }
        output.push(line);
    }
    return output;
}
function cardDate(ms) {
    const d = new Date(ms || Date.now());
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function planRecommendCard(ctx, b, o) {
    const pad = 72, inner = exports.CARD_WIDTH - pad * 2, metaWidth = inner - 172 - 40;
    ctx.font = font(48, true, true);
    const title = wrapCardText(ctx, b.title, metaWidth);
    ctx.font = font(26);
    const meta = wrapCardText(ctx, [b.author, b.press].filter(Boolean).join(' · ') + (b.year ? `（${b.year}）` : ''), metaWidth);
    ctx.font = font(23);
    const tags = wrapCardText(ctx, `推荐给「${types_1.AUDIENCE_LABELS[b.audience] || '待确认'}」` + (b.topic ? ` · ${b.topic}` : ''), metaWidth - 36);
    const topHeight = Math.max(240, title.length * 63 + 14 + meta.length * 39 + 24 + tags.length * 42);
    const topEnd = 80 + topHeight + 48;
    const labelY = topEnd + 52;
    const reasonY = labelY + 48;
    ctx.font = font(34, false, true);
    const reason = wrapCardText(ctx, b.reason, inner);
    const reasonEnd = reasonY + reason.length * 65;
    ctx.font = font(29);
    const question = o.showQuestion && b.question?.trim() ? wrapCardText(ctx, b.question, inner - 72) : [];
    const questionTop = reasonEnd + 40;
    const questionEnd = question.length ? questionTop + 78 + question.length * 51 + 22 : reasonEnd;
    const footerTop = questionEnd + 56;
    const projectTop = footerTop + 100;
    const height = projectTop + (o.showProjectLink ? 252 : 0) + 64;
    if (height > 8192)
        throw new Error('文字过长，当前设备长图超过安全尺寸；档案仍保留全文。请适量缩短后生成。');
    return { title, meta, tags, reason, question, topEnd, labelY, reasonY, questionTop, footerTop, projectTop, height };
}
function roundRect(ctx, x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.stroke();
    }
}
function drawnRows(ctx, rows, x, y, lh, f, color) {
    ctx.font = f;
    ctx.fillStyle = color;
    rows.forEach((line, i) => ctx.fillText(line, x, y + i * lh));
}
function line(ctx, x, y, w, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, 2); }
function drawCover(ctx, b, o, p, x, y, w, h) {
    roundRect(ctx, x, y, w, h, 9, p.tag);
    const im = o.coverImage;
    if (im) {
        const iw = Number(im.width) || w, ih = Number(im.height) || h;
        const r = Math.min(w / iw, h / ih);
        try {
            ctx.save();
            ctx.beginPath();
            ctx.rect(x, y, w, h);
            ctx.clip();
            ctx.drawImage(im, x + (w - iw * r) / 2, y + (h - ih * r) / 2, iw * r, ih * r);
            ctx.restore();
            return;
        }
        catch (_) {
            try {
                ctx.restore();
            }
            catch (_) { }
        }
    }
    ctx.fillStyle = p.gold;
    ctx.fillRect(x + 8, y + 6, 7, h - 12);
    ctx.font = font(20, true, true);
    ctx.fillStyle = p.ink;
    const rows = wrapCardText(ctx, b.title, w - 36).slice(0, 6);
    rows.forEach((r, i) => ctx.fillText(r, x + 24, y + 32 + i * 28));
}
function drawRecommendCard(ctx, b, o, l) {
    const p = palettes[o.paper] || palettes.warm, pad = 72, inner = exports.CARD_WIDTH - pad * 2, metaX = 284;
    ctx.clearRect(0, 0, exports.CARD_WIDTH, l.height);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    roundRect(ctx, 1, 1, exports.CARD_WIDTH - 2, l.height - 2, 32, p.bg, p.border);
    drawCover(ctx, b, o, p, 72, 80, 172, 240);
    drawnRows(ctx, l.title, metaX, 80, 63, font(48, true, true), p.ink);
    const my = 80 + l.title.length * 63 + 14;
    drawnRows(ctx, l.meta, metaX, my, 39, font(26), p.muted);
    let ty = my + l.meta.length * 39 + 24;
    ctx.font = font(23);
    for (const tag of l.tags) {
        const w = Math.min(680, ctx.measureText(tag).width + 36);
        roundRect(ctx, metaX, ty, w, 36, 8, p.tag);
        ctx.font = font(23);
        ctx.fillStyle = p.ink;
        ctx.fillText(tag, metaX + 18, ty + 4);
        ty += 42;
    }
    line(ctx, pad, l.topEnd, inner, p.line);
    ctx.font = font(23);
    ctx.fillStyle = p.muted;
    ctx.fillText('我为什么推荐', pad, l.labelY);
    drawnRows(ctx, l.reason, pad, l.reasonY, 65, font(34, false, true), p.ink);
    if (l.question.length) {
        const h = 78 + l.question.length * 51 + 22;
        roundRect(ctx, pad, l.questionTop, inner, h, 12, p.tag);
        ctx.fillStyle = p.gold;
        ctx.fillRect(pad, l.questionTop, 5, h);
        ctx.font = font(23);
        ctx.fillStyle = p.muted;
        ctx.fillText('一个值得想一想的问题', pad + 36, l.questionTop + 24);
        drawnRows(ctx, l.question, pad + 36, l.questionTop + 75, 51, font(29), p.ink);
    }
    line(ctx, pad, l.footerTop, inner, p.line);
    ctx.font = font(25);
    ctx.fillStyle = p.muted;
    ctx.fillText(`一位认真荐书的人 · ${cardDate(b.createdAt)}`, pad, l.footerTop + 36);
    if (o.showHonor && o.realm) {
        ctx.font = font(24);
        ctx.fillStyle = p.gold;
        ctx.fillText(`境界 · ${o.realm}`, pad, l.footerTop + 69);
    }
    roundRect(ctx, exports.CARD_WIDTH - pad - 68, l.footerTop + 25, 68, 68, 12, p.bg, p.seal);
    ctx.font = font(30, true, true);
    ctx.fillStyle = p.seal;
    ctx.fillText('荐', exports.CARD_WIDTH - pad - 49, l.footerTop + 40);
    if (o.showProjectLink) {
        line(ctx, pad, l.projectTop, inner, p.line);
        const y = l.projectTop + 44;
        ctx.font = font(30, true);
        ctx.fillStyle = p.ink;
        ctx.fillText('荐书 BookRecs', pad, y);
        ctx.font = font(23);
        ctx.fillStyle = p.muted;
        ctx.fillText(o.qrImage ? (o.qrKind === 'mini' ? '长按识别小程序码 · 写下荐书故事' : '长按识别网页二维码 · 写下荐书故事') : '访问下方网址 · 写下你的荐书故事', pad, y + 46);
        ctx.font = font(24);
        ctx.fillText('abshawn.github.io/bookRecs/', pad, y + 86);
        ctx.fillText('GitHub 开源项目', pad, y + 123);
        if (o.qrImage) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(exports.CARD_WIDTH - pad - 208, l.projectTop + 28, 208, 208);
            try {
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(o.qrImage, exports.CARD_WIDTH - pad - 208, l.projectTop + 28, 208, 208);
            }
            catch (_) {
                ctx.fillStyle = p.bg;
                ctx.fillRect(exports.CARD_WIDTH - pad - 208, l.projectTop + 28, 208, 208);
                ctx.font = font(21);
                ctx.fillStyle = p.muted;
                ctx.fillText('请访问网址', exports.CARD_WIDTH - pad - 175, y + 70);
            }
        }
    }
}
function copyCardText(b, o) {
    return [`推荐《${b.title}》（${[b.author, b.press].filter(Boolean).join(' / ')}）`, `推荐给：${types_1.AUDIENCE_LABELS[b.audience] || '待确认'}` + (b.topic ? ` · ${b.topic}` : ''), '', b.reason, ...(o.showQuestion && b.question ? ['', `一个值得想一想的问题：${b.question}`] : []), ...(o.showProjectLink ? ['', `荐书 BookRecs：${exports.WEB_PROJECT_URL}`] : [])].join('\n');
}
