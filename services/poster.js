"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.wrapText = wrapText;
exports.splitReasonLines = splitReasonLines;
exports.posterHeightFor = posterHeightFor;
exports.drawPoster = drawPoster;
exports.pickHonor = pickHonor;
const AUDIENCE_MAP = {
    self: '自己',
    friend: '朋友',
    parent: '爸妈',
    child: '孩子',
    partner: '爱人',
};
function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    let line = '';
    let currentY = y;
    let lines = 0;
    const content = String(text || '');
    for (let i = 0; i < content.length; i += 1) {
        const testLine = line + content[i];
        if (ctx.measureText(testLine).width > maxWidth && line) {
            ctx.fillText(line, x, currentY);
            line = content[i];
            currentY += lineHeight;
            lines += 1;
            if (lines >= maxLines - 1)
                break;
        }
        else {
            line = testLine;
        }
    }
    if (line && lines < maxLines) {
        ctx.fillText(`${line}${lines >= maxLines - 1 && line.length < content.length ? '…' : ''}`, x, currentY);
    }
    return currentY;
}
function drawRectBorder(ctx, x, y, w, h, lineWidth, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, lineWidth);
    ctx.fillRect(x, y + h - lineWidth, w, lineWidth);
    ctx.fillRect(x, y, lineWidth, h);
    ctx.fillRect(x + w - lineWidth, y, lineWidth, h);
}
function drawCornerBrackets(ctx, x, y, w, h, size, color) {
    const t = 3;
    ctx.fillStyle = color;
    // top-left
    ctx.fillRect(x, y, size, t);
    ctx.fillRect(x, y, t, size);
    // top-right
    ctx.fillRect(x + w - size, y, size, t);
    ctx.fillRect(x + w - t, y, t, size);
    // bottom-left
    ctx.fillRect(x, y + h - t, size, t);
    ctx.fillRect(x, y + h - size, t, size);
    // bottom-right
    ctx.fillRect(x + w - size, y + h - t, size, t);
    ctx.fillRect(x + w - t, y + h - size, t, size);
}
function drawSealStamp(ctx, x, y, size, text, bg, fg, filled) {
    if (typeof ctx.save === 'function')
        ctx.save();
    if (filled) {
        ctx.fillStyle = bg;
        ctx.fillRect(x, y, size, size);
    }
    else {
        drawRectBorder(ctx, x, y, size, size, 3, bg);
    }
    ctx.fillStyle = fg;
    ctx.font = `bold ${Math.round(size * 0.42)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + size / 2, y + size / 2 + 1);
    if (typeof ctx.restore === 'function')
        ctx.restore();
    else {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }
}
function drawBookCoverMock(ctx, x, y, w, h, title, accent, accentDeep) {
    if (typeof ctx.save === 'function')
        ctx.save();
    // soft shadow
    ctx.fillStyle = 'rgba(40, 40, 36, 0.12)';
    ctx.fillRect(x + 8, y + 10, w, h);
    // cover body
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, w, h);
    // spine stripe
    ctx.fillStyle = accentDeep;
    ctx.fillRect(x, y, 16, h);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x + 16, y, 2, h);
    // title on cover
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px sans-serif';
    wrapText(ctx, title.slice(0, 12), x + 28, y + 48, w - 42, 28, 3);
    if (typeof ctx.restore === 'function')
        ctx.restore();
}
function drawFooter(ctx, width, height, skin, options) {
    // Subtle divider line above footer
    ctx.fillStyle = skin.line;
    ctx.fillRect(56, height - 188, width - 112, 2);
    // Left honor & slogan block
    let infoY = height - 138;
    if (options.showHonor && options.honorLabel) {
        ctx.fillStyle = skin.accent;
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(`专业荣誉 · ${options.honorLabel}`, 56, infoY);
        infoY += 34;
    }
    if (options.showRealm && options.realmLabel) {
        ctx.fillStyle = skin.accent;
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(`境界 · ${options.realmLabel}`, 56, infoY);
        infoY += 34;
    }
    ctx.fillStyle = skin.muted;
    ctx.font = '18px sans-serif';
    ctx.fillText('荐一本好书，得一份荣誉，留一份心意', 56, height - 66);
    // Right QR frame
    const qrSize = 112;
    const qrX = width - 56 - qrSize;
    const qrY = height - 170;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12);
    drawRectBorder(ctx, qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 2, skin.line);
    if (options.qrImage) {
        try {
            ctx.drawImage(options.qrImage, qrX, qrY, qrSize, qrSize);
            ctx.fillStyle = skin.muted;
            ctx.font = '15px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('长按识别', qrX + qrSize / 2, qrY + qrSize + 24);
            ctx.textAlign = 'left';
        }
        catch (err) {
            ctx.fillStyle = skin.muted;
            ctx.font = '14px sans-serif';
            ctx.fillText('小程序码', qrX + 20, qrY + qrSize / 2);
        }
    }
    else {
        ctx.fillStyle = skin.muted;
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('小程序码', qrX + qrSize / 2, qrY + qrSize / 2 - 4);
        ctx.fillText('未生成', qrX + qrSize / 2, qrY + qrSize / 2 + 16);
        ctx.textAlign = 'left';
    }
}
/** Wrap every character and preserve paragraph breaks for long recommendation cards. */
function splitReasonLines(ctx, reason, width) {
    const rows = [];
    for (const paragraph of String(reason || '').split(/\r?\n/)) {
        let line = '';
        for (const char of Array.from(paragraph)) {
            if (line && ctx.measureText(line + char).width > width) {
                rows.push(line);
                line = char;
            }
            else
                line += char;
        }
        rows.push(line);
    }
    return rows;
}
const fixedTemplates = ['t2', 't4', 't5', 't6', 't9', 't10'];
function posterHeightFor(ctx, width, book, options) {
    if (fixedTemplates.includes(options.templateId || ''))
        return 1000;
    const question = options.expression === 'question';
    ctx.font = question ? '25px sans-serif' : '27px sans-serif';
    const rows = splitReasonLines(ctx, book.reason, width - 112);
    const lineHeight = question ? 42 : 46;
    return Math.min(4096, Math.max(1000, Math.ceil(518 + rows.length * lineHeight + 220)));
}
function drawFullReason(ctx, reason, x, y, width, height, lineHeight) {
    const rows = splitReasonLines(ctx, reason, width);
    const maxRows = Math.max(1, Math.floor((height - 205 - y) / lineHeight) + 1);
    const shown = rows.length > maxRows ? [...rows.slice(0, Math.max(0, maxRows - 1)), '（篇幅有限，完整理由见荐书档案）'] : rows;
    shown.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
}
/** Draw three native templates. Single-book canvas grows for long recommendations. */
function drawPoster(ctx, width, height, book, options) {
    const palettes = {
        classic: { bg: '#F7F5F0', card: '#FFFFFF', ink: '#282824', muted: '#6F6C64', accent: '#A88750', accentDeep: '#7C5E1E', soft: '#F5EFE3', line: '#E7E1D6' },
        oriental: { bg: '#F3EFE5', card: '#FAF7EF', ink: '#282821', muted: '#6E6A5D', accent: '#A74335', accentDeep: '#8F382B', soft: '#F4E7E2', line: '#DFD5C3' },
        minimal: { bg: '#F4F5F7', card: '#FFFFFF', ink: '#202124', muted: '#6B6C70', accent: '#526477', accentDeep: '#374657', soft: '#EEF1F4', line: '#E4E5E7' },
    };
    const skinKey = options.skin || 'classic';
    const skin = palettes[skinKey];
    const expression = options.templateId === 't10' ? 'profile' : options.expression || 'book';
    const templateHeadings = {
        t7: '2027 好书榜',
        t1: '最值得读的一本书',
        t2: '我的荐书单',
        t4: '给朋友的荐书单',
        t5: '给爸妈的荐书单',
        t6: '给孩子的荐书单',
        t9: '荐书官榜单',
        t10: '荐书官身份卡',
    };
    const headerLabel = options.templateId === 't10'
        ? `${options.ownerName || '我'} · 荐书官身份卡`
        : expression === 'question'
            ? '一个值得继续想的问题'
            : expression === 'profile'
                ? `${options.ownerName || '我的'}荐书档案`
                : (templateHeadings[options.templateId || 't1'] || '荐一本好书');
    ctx.clearRect(0, 0, width, height);
    // Outer canvas backdrop
    ctx.fillStyle = skin.bg;
    ctx.fillRect(0, 0, width, height);
    // Inner editorial card
    ctx.fillStyle = skin.card;
    ctx.fillRect(28, 28, width - 56, height - 56);
    // Skin-specific architectural frame
    if (skinKey === 'classic') {
        drawRectBorder(ctx, 28, 28, width - 56, height - 56, 2, skin.line);
        drawRectBorder(ctx, 42, 42, width - 84, height - 84, 2, 'rgba(168, 135, 80, 0.35)');
    }
    else if (skinKey === 'oriental') {
        drawRectBorder(ctx, 28, 28, width - 56, height - 56, 2, skin.line);
        drawCornerBrackets(ctx, 42, 42, width - 84, height - 84, 34, skin.accent);
    }
    else {
        ctx.fillStyle = skin.accentDeep;
        ctx.fillRect(28, 28, width - 56, 8);
    }
    // Top header kicker + subtle seal
    ctx.fillStyle = skin.accentDeep;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(headerLabel, 56, 94);
    if (skinKey === 'oriental') {
        drawSealStamp(ctx, width - 118, 56, 56, '荐', skin.accent, '#FFFFFF', true);
    }
    else if (skinKey === 'classic') {
        drawSealStamp(ctx, width - 118, 56, 56, '荐', skin.accent, skin.accentDeep, false);
    }
    // ===== Layout 1: 多书清单 / 榜单型 (t2 / t4 / t5 / t6 / t9) =====
    if (['t2', 't4', 't5', 't6', 't9'].includes(options.templateId || '') && options.listBooks && options.listBooks.length) {
        const shown = options.listBooks.slice(0, 6);
        ctx.fillStyle = skin.ink;
        ctx.font = 'bold 40px sans-serif';
        ctx.fillText(`${options.ownerName || '我'}的精选 · ${options.listBooks.length} 本`, 56, 162);
        ctx.fillStyle = skin.muted;
        ctx.font = '20px sans-serif';
        ctx.fillText(`展示 ${shown.length} / ${options.listBooks.length} 本真实荐书`, 56, 200);
        let rowY = 256;
        shown.forEach((item, index) => {
            // Row separator
            ctx.fillStyle = skin.line;
            ctx.fillRect(56, rowY - 30, width - 112, 2);
            // Mini spine bar / number badge
            ctx.fillStyle = index === 0 ? skin.accent : skin.soft;
            ctx.fillRect(56, rowY - 12, 46, 56);
            ctx.fillStyle = index === 0 ? '#FFFFFF' : skin.accentDeep;
            ctx.font = 'bold 24px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`${index + 1}`, 79, rowY + 25);
            ctx.textAlign = 'left';
            // Title & meta
            ctx.fillStyle = skin.ink;
            ctx.font = 'bold 26px sans-serif';
            wrapText(ctx, `《${item.title}》`, 124, rowY + 12, width - 188, 34, 1);
            ctx.fillStyle = skin.muted;
            ctx.font = '19px sans-serif';
            ctx.fillText(`${item.author || '佚名'} · 荐给${AUDIENCE_MAP[item.audience] || '朋友'}`, 124, rowY + 42);
            rowY += 86;
        });
        drawFooter(ctx, width, height, skin, options);
        return;
    }
    // ===== Layout 2: 身份卡型 (t10) =====
    if (options.templateId === 't10') {
        const sealText = options.showRealm && options.realmLabel ? options.realmLabel.slice(0, 2) : '荐';
        drawSealStamp(ctx, width / 2 - 64, 170, 128, sealText, skin.accent, skinKey === 'oriental' ? '#FFFFFF' : skin.accentDeep, skinKey === 'oriental');
        ctx.textAlign = 'center';
        ctx.fillStyle = skin.ink;
        ctx.font = 'bold 42px sans-serif';
        ctx.fillText(options.ownerName || '我', width / 2, 360);
        ctx.fillStyle = skin.muted;
        ctx.font = '22px sans-serif';
        ctx.fillText(options.showRealm ? `${options.realmLabel} · 荐书档案` : '荐书档案', width / 2, 404);
        // Representative book box
        ctx.textAlign = 'left';
        ctx.fillStyle = skin.soft;
        ctx.fillRect(56, 468, width - 112, 240);
        ctx.fillStyle = skin.accent;
        ctx.fillRect(56, 468, 6, 240);
        ctx.fillStyle = skin.accentDeep;
        ctx.font = 'bold 19px sans-serif';
        ctx.fillText('代表性荐书', 88, 514);
        ctx.fillStyle = skin.ink;
        ctx.font = 'bold 28px sans-serif';
        wrapText(ctx, `《${book.title}》`, 88, 558, width - 176, 36, 1);
        ctx.fillStyle = skin.muted;
        ctx.font = '22px sans-serif';
        wrapText(ctx, book.reason, 88, 608, width - 176, 34, 3);
        drawFooter(ctx, width, height, skin, options);
        return;
    }
    // ===== Layout 3: 单本主推 / 提问 / 档案型 (t1 等) =====
    if (expression === 'question') {
        ctx.fillStyle = skin.soft;
        ctx.fillRect(56, 132, width - 112, 224);
        ctx.fillStyle = skin.accent;
        ctx.fillRect(56, 132, 8, 224);
        ctx.fillStyle = skin.ink;
        ctx.font = 'bold 38px sans-serif';
        wrapText(ctx, book.question || '这条荐书还没有填写问题', 88, 198, width - 168, 52, 3);
        ctx.fillStyle = skin.muted;
        ctx.font = '23px sans-serif';
        wrapText(ctx, `来自《${book.title}》 · ${book.author || '佚名'}`, 56, 412, width - 112, 36, 2);
        ctx.fillStyle = skin.line;
        ctx.fillRect(56, 460, width - 112, 2);
        ctx.fillStyle = skin.ink;
        ctx.font = '25px sans-serif';
        drawFullReason(ctx, book.reason, 56, 518, width - 112, height, 42);
    }
    else {
        // Editorial book hero with miniature cover mockup on the left
        if (options.coverImage) {
            try {
                ctx.drawImage(options.coverImage, 56, 148, 152, 210);
            }
            catch (_) {
                drawBookCoverMock(ctx, 56, 148, 152, 210, book.title, skin.accent, skin.accentDeep);
            }
        }
        else
            drawBookCoverMock(ctx, 56, 148, 152, 210, book.title, skin.accent, skin.accentDeep);
        ctx.fillStyle = skin.ink;
        ctx.font = 'bold 40px sans-serif';
        wrapText(ctx, `《${book.title}》`, 236, 206, width - 292, 54, 2);
        ctx.fillStyle = skin.muted;
        ctx.font = '22px sans-serif';
        ctx.fillText(book.author || '佚名', 236, 292);
        if (book.press || book.year) {
            ctx.font = '18px sans-serif';
            wrapText(ctx, [book.press, book.year].filter(Boolean).join(' · '), 236, 318, width - 292, 23, 1);
        }
        // Audience pill badge
        const audText = `荐给${AUDIENCE_MAP[book.audience] || '朋友'}`;
        ctx.fillStyle = skin.soft;
        ctx.fillRect(236, 326, 126, 34);
        ctx.fillStyle = skin.accentDeep;
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText(audText, 252, 350);
        // Divider
        ctx.fillStyle = skin.line;
        ctx.fillRect(56, 408, width - 112, 2);
        // Quote section
        ctx.fillStyle = skin.accent;
        ctx.font = 'bold 52px sans-serif';
        ctx.fillText('“', 52, 476);
        ctx.fillStyle = skin.ink;
        ctx.font = '27px sans-serif';
        drawFullReason(ctx, book.reason, 56, 516, width - 112, height, 46);
    }
    drawFooter(ctx, width, height, skin, options);
}
function pickHonor(honors, honorPicks) {
    const picked = honors.find((h) => honorPicks.includes(h.id) && h.category === 'professional' && h.displayStatus === 'achieved');
    return picked || null;
}
