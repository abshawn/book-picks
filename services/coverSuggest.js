"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeCropRect = normalizeCropRect;
exports.suggestPortraitCover = suggestPortraitCover;
exports.suggestCoverRect = suggestCoverRect;
function clamp01(v) {
    return Math.max(0, Math.min(1, v));
}
function normalizeCropRect(rect, minSize = 0.06) {
    const w = Math.max(minSize, Math.min(1, rect.w));
    const h = Math.max(minSize, Math.min(1, rect.h));
    const x = Math.max(0, Math.min(1 - w, rect.x));
    const y = Math.max(0, Math.min(1 - h, rect.y));
    return {
        x: Number(x.toFixed(4)),
        y: Number(y.toFixed(4)),
        w: Number(w.toFixed(4)),
        h: Number(h.toFixed(4)),
    };
}
function colorDist(r1, g1, b1, r2, g2, b2) {
    return Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2);
}
/**
 * Sample background color from the upper/left margins of the image.
 */
function estimateBackgroundColor(img) {
    const { data, width, height } = img;
    const rs = [];
    const gs = [];
    const bs = [];
    const stepX = Math.max(1, Math.floor(width / 24));
    const stepY = Math.max(1, Math.floor(height / 24));
    const pushPx = (x, y) => {
        const idx = (y * width + x) * 4;
        rs.push(data[idx]);
        gs.push(data[idx + 1]);
        bs.push(data[idx + 2]);
    };
    for (let x = 0; x < width; x += stepX) {
        pushPx(x, Math.min(height - 1, Math.floor(height * 0.02)));
        pushPx(x, Math.min(height - 1, Math.floor(height * 0.96)));
    }
    for (let y = 0; y < height; y += stepY) {
        pushPx(Math.min(width - 1, Math.floor(width * 0.02)), y);
        pushPx(Math.min(width - 1, Math.floor(width * 0.98)), y);
    }
    const median = (arr) => {
        if (arr.length === 0)
            return 255;
        const sorted = [...arr].sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)];
    };
    return [median(rs), median(gs), median(bs)];
}
/**
 * Find the left edge of the metadata text column from OCR blocks (e.g. 作者 / 出版社 / ISBN).
 */
function findMetadataColumnLeft(ocrBlocks, imgWidth) {
    if (!ocrBlocks || ocrBlocks.length === 0)
        return null;
    const metaRe = /作者|出版社|出品方|译者|出版年|ISBN|豆瓣评分|原作名/;
    const candidates = ocrBlocks
        .filter((b) => metaRe.test(b.text) && b.bbox.x0 > imgWidth * 0.14 && b.bbox.x0 < imgWidth * 0.75)
        .map((b) => b.bbox.x0 / imgWidth)
        .sort((a, b) => a - b);
    if (candidates.length > 0) {
        return candidates[0];
    }
    return null;
}
/**
 * Suggest a book cover crop rectangle using OCR layout clues + left-region visual contrast.
 * Pure function so it can be unit-tested in Node with synthetic image buffers.
 */
/** Portrait screenshots frequently have browser chrome and a colored full-width hero.
 * Estimate background separately on each row and look for a continuous, book-shaped
 * object left of the metadata, rather than projecting all non-white pixels at once.
 */
function suggestPortraitCover(image) {
    const { width: w, height: h, data } = image;
    if (w < 80 || h < 120)
        return null;
    const portrait = w / h < .9, reference = Math.min(w, h);
    const step = Math.max(1, Math.floor(reference / 240));
    const sx = Math.round(w * .015), ex = Math.round(w * .43);
    const sy = Math.round(h * .055), ey = Math.round(h * .83);
    const nx = Math.ceil((ex - sx) / step), ny = Math.ceil((ey - sy) / step);
    const hits = new Uint8Array(nx * ny), rowHits = new Uint16Array(ny);
    const sample = (x, y) => { const i = (Math.min(h - 1, y) * w + Math.min(w - 1, Math.max(0, x))) * 4; return [data[i], data[i + 1], data[i + 2]]; };
    const median = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
    for (let ry = 0; ry < ny; ry++) {
        const y = sy + ry * step;
        // A cover generally starts inside the left padding. Sample the very edge,
        // plus a nearby vertical neighborhood to survive thin boundary lines.
        const bgSamples = [sample(1, y), sample(Math.round(w * .006), y), sample(Math.round(w * .011), y), sample(1, Math.max(0, y - step)), sample(1, Math.min(h - 1, y + step))];
        const bg = [0, 1, 2].map(c => median(bgSamples.map(px => px[c])));
        for (let cx = 0; cx < nx; cx++) {
            const px = sample(sx + cx * step, y);
            if (colorDist(px[0], px[1], px[2], bg[0], bg[1], bg[2]) > 44) {
                hits[ry * nx + cx] = 1;
                rowHits[ry]++;
            }
        }
    }
    // Tolerate a narrow colored band inside a cover (e.g. a black spine motif),
    // but separate navigation bars/rating blocks by their actual blank gaps.
    const runs = (arr, threshold, maxGap) => {
        const result = [];
        let start = -1, last = -1;
        for (let i = 0; i < arr.length; i++) {
            if (arr[i] >= threshold) {
                if (start < 0)
                    start = i;
                last = i;
            }
            else if (start >= 0 && i - last > maxGap) {
                result.push([start, last + 1]);
                start = -1;
                last = -1;
            }
        }
        if (start >= 0)
            result.push([start, last + 1]);
        return result;
    };
    let best = null;
    const candidates = [];
    for (const [r0, r1] of runs(rowHits, Math.max(4, Math.round(portrait ? nx * .24 : reference * .115 / step)), Math.max(1, Math.round(reference * .012 / step)))) {
        const hp = (r1 - r0) * step;
        if (hp < reference * .13 || hp > reference * .78)
            continue;
        const colHits = new Uint16Array(nx);
        for (let y = r0; y < r1; y++)
            for (let x = 0; x < nx; x++)
                colHits[x] += hits[y * nx + x];
        for (const [c0, c1] of runs(colHits, Math.max(3, Math.round((r1 - r0) * .28)), Math.max(1, Math.round(w * .015 / step)))) {
            const wp = (c1 - c0) * step, aspect = wp / hp;
            if (wp < reference * .115 || wp > reference * .42 || aspect < .45 || aspect > 1.08)
                continue;
            const x = (sx + c0 * step) / w, y = (sy + r0 * step) / h;
            if (x > (portrait ? .16 : .31) || y > .67)
                continue;
            let count = 0;
            for (let yy = r0; yy < r1; yy++)
                for (let xx = c0; xx < c1; xx++)
                    count += hits[yy * nx + xx];
            const density = count / ((r1 - r0) * (c1 - c0));
            if (density < .35)
                continue;
            const shape = 1 - Math.min(1, Math.abs(aspect - .69) / .44);
            const score = density * 2 + shape + wp / w * 2 - y * .45 - x * .5;
            const candidate = { rect: normalizeCropRect({ x, y, w: wp / w, h: hp / h }), score };
            candidates.push(candidate);
            if (!best || score > best.score)
                best = candidate;
        }
    }
    // Two comparable vertically stacked covers at the same left edge are a search list.
    // Do not combine them into one crop, even when the OCR happens to contain the query.
    const repeated = candidates.some((a, i) => candidates.some((b, j) => {
        if (i === j)
            return false;
        const A = a.rect, B = b.rect;
        const similar = (x, y) => Math.min(x, y) / Math.max(x, y) >= .67;
        return Math.abs(A.x - B.x) < .04 && similar(A.w, B.w) && similar(A.h, B.h) && Math.min(A.w / A.h, B.w / B.h) / Math.max(A.w / A.h, B.w / B.h) > .83
            && (A.y + A.h + .003 < B.y || B.y + B.h + .003 < A.y);
    }));
    if (repeated && best)
        return { rect: best.rect, confidence: 'low', multiple: true, reason: '检测到多本相似排列的书封，疑似搜索结果列表，不能自动裁切。' };
    return best ? { rect: best.rect, confidence: best.score > 2.5 ? 'high' : 'medium', reason: '已按手机全屏截图定位左侧书封，自动排除导航栏和周围背景；请核对小图。' } : null;
}
function suggestCoverRect(image, ocrBlocks = []) {
    const defaultRect = normalizeCropRect({ x: 0.05, y: 0.14, w: 0.24, h: 0.56 });
    if (!image || image.width < 40 || image.height < 40) {
        return {
            rect: defaultRect,
            confidence: 'low',
            reason: '图像尺寸较小或未加载，已给出默认左上书封参考框，请手动微调。',
        };
    }
    const { width, height, data } = image;
    const portrait = suggestPortraitCover(image);
    if (portrait?.multiple)
        return portrait;
    if (width / height < 0.9) {
        if (portrait)
            return portrait;
        // Avoid framing an entire vertical panel or the rating region when unsure.
        const widthRatio = 0.26;
        return {
            rect: normalizeCropRect({ x: 0.04, y: 0.18, w: widthRatio, h: widthRatio * width / height / 0.69 }),
            confidence: 'low',
            reason: '未能可靠定位手机书封，给出常见书封大小，请核对预览或点击调整书封。',
        };
    }
    const metaLeft = findMetadataColumnLeft(ocrBlocks, width);
    const maxSearchX = Math.floor(width * (metaLeft ? Math.max(0.18, Math.min(0.48, metaLeft - 0.015)) : 0.45));
    const minSearchY = Math.floor(height * 0.06);
    const maxSearchY = Math.floor(height * 0.92);
    const [bgR, bgG, bgB] = estimateBackgroundColor(image);
    const sampleStep = Math.max(1, Math.floor(Math.min(width, height) / 160));
    const diffThreshold = 42;
    const colHits = new Array(Math.ceil(maxSearchX / sampleStep)).fill(0);
    const rowHits = new Array(Math.ceil((maxSearchY - minSearchY) / sampleStep)).fill(0);
    let totalSampledCols = 0;
    let totalSampledRows = 0;
    for (let y = minSearchY; y < maxSearchY; y += sampleStep) {
        totalSampledCols++;
    }
    for (let x = 0; x < maxSearchX; x += sampleStep) {
        totalSampledRows++;
    }
    for (let y = minSearchY, ry = 0; y < maxSearchY; y += sampleStep, ry++) {
        for (let x = 0, cx = 0; x < maxSearchX; x += sampleStep, cx++) {
            const idx = (y * width + x) * 4;
            const alpha = data[idx + 3];
            if (alpha < 10)
                continue;
            const dist = colorDist(data[idx], data[idx + 1], data[idx + 2], bgR, bgG, bgB);
            if (dist > diffThreshold) {
                colHits[cx] = (colHits[cx] || 0) + 1;
                rowHits[ry] = (rowHits[ry] || 0) + 1;
            }
        }
    }
    // Dense visual region thresholds (ignore single thin text lines / borders)
    const minColDensity = Math.max(3, Math.floor(totalSampledCols * 0.14));
    const minRowDensity = Math.max(3, Math.floor(totalSampledRows * 0.16));
    // Find widest contiguous column run representing the cover block
    let bestColStart = -1;
    let bestColEnd = -1;
    let curStart = -1;
    for (let cx = 0; cx < colHits.length; cx++) {
        if (colHits[cx] >= minColDensity) {
            if (curStart === -1)
                curStart = cx;
        }
        else if (curStart !== -1) {
            if (cx - curStart > bestColEnd - bestColStart) {
                bestColStart = curStart;
                bestColEnd = cx;
            }
            curStart = -1;
        }
    }
    if (curStart !== -1 && colHits.length - curStart > bestColEnd - bestColStart) {
        bestColStart = curStart;
        bestColEnd = colHits.length;
    }
    // Find tallest contiguous row run representing the cover block
    let bestRowStart = -1;
    let bestRowEnd = -1;
    curStart = -1;
    for (let ry = 0; ry < rowHits.length; ry++) {
        if (rowHits[ry] >= minRowDensity) {
            if (curStart === -1)
                curStart = ry;
        }
        else if (curStart !== -1) {
            if (ry - curStart > bestRowEnd - bestRowStart) {
                bestRowStart = curStart;
                bestRowEnd = ry;
            }
            curStart = -1;
        }
    }
    if (curStart !== -1 && rowHits.length - curStart > bestRowEnd - bestRowStart) {
        bestRowStart = curStart;
        bestRowEnd = rowHits.length;
    }
    if (bestColStart === -1 || bestRowStart === -1) {
        return {
            rect: defaultRect,
            confidence: 'low',
            reason: '未检测到明显的左侧书封色块，已提供默认框选区域，请手动拖动覆盖封面。',
        };
    }
    const x0 = clamp01((bestColStart * sampleStep) / width);
    const x1 = clamp01((bestColEnd * sampleStep) / width);
    const y0 = clamp01((minSearchY + bestRowStart * sampleStep) / height);
    const y1 = clamp01((minSearchY + bestRowEnd * sampleStep) / height);
    const wPx = (x1 - x0) * width;
    const hPx = (y1 - y0) * height;
    const aspect = hPx > 0 ? wPx / hPx : 0;
    // Typical book cover portrait ratio roughly 0.50 .. 0.92
    const reasonableSize = x1 - x0 >= 0.08 && y1 - y0 >= 0.18;
    const reasonableAspect = aspect >= 0.45 && aspect <= 1.05;
    if (!reasonableSize || !reasonableAspect) {
        const adjustedRect = normalizeCropRect({
            x: x0,
            y: y0,
            w: Math.max(0.12, Math.min(0.32, x1 - x0)),
            h: Math.max(0.24, Math.min(0.75, y1 - y0)),
        });
        return {
            rect: adjustedRect,
            confidence: 'low',
            reason: '检测到的区域比例与常见书封有偏差，已自动粗框选，建议手动拖拽微调。',
        };
    }
    const confidence = metaLeft ? 'high' : 'medium';
    return {
        rect: normalizeCropRect({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }),
        confidence,
        reason: metaLeft
            ? '已结合左侧视觉区域与 OCR 书目排版位置自动建议书封框，请核对边缘。'
            : '已根据截图左侧高对比度区域自动建议书封框，可拖动四角调整。',
    };
}
