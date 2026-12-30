"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCREENSHOT_REVIEW_MESSAGES = void 0;
exports.isLikelyBookResultsText = isLikelyBookResultsText;
exports.normalizeBookIdentity = normalizeBookIdentity;
exports.chooseBookTitleFromOcr = chooseBookTitleFromOcr;
exports.parseBookMetadataFromOcr = parseBookMetadataFromOcr;
const isbn_1 = require("./isbn");
exports.SCREENSHOT_REVIEW_MESSAGES = {
    multiple_results: '疑似多本书的搜索结果列表：不会自动填写书目或裁切书封。请打开所需版本的单本详情页再截图，或手动录入。',
    title_mismatch: '截图书名与输入书名不一致：不会自动填写其他书目信息或裁切封面。请换正确的详情截图，或手动录入。',
};
const EMPTY_FIELD = { value: '', confidence: 'none', evidence: '' };
const UI_NOISE_RE = /^(?:豆瓣读书|豆瓣|微信读书|微信阅读|立即阅读|免费试读|加入书架|加入书单|登录|注册|下载豆瓣|下载APP|搜索|书影音|小组|同城|豆品|想读|在读|读过|评价|短评|书评|豆瓣评分|目录|作者简介|内容简介|版权信息|原书名|译者|装帧|定价|页数|丛书|统一书号|加入购书单|写书评|写笔记|分享到|推荐|更多|首页|排行|分类|浏览发现|书名|书店|扫码|点击|https?:\/\/)/i;
/** Look for independent signals of multiple titles/editions, not a navigation search button. */
function isLikelyBookResultsText(rawText) {
    const text = (rawText || '').replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1');
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const top = lines.slice(0, 15).join('\n');
    if (/搜索结果|全部结果|相关搜索结果|检索结果|搜索到\s*\d+\s*(?:本|条)|共\s*\d+\s*(?:本书|本图书|条结果)/.test(top))
        return true;
    const authorLabels = text.match(/(?:^|\n)\s*(?:作\s*者|Author)(?:\s*[:：]|\s*$)/gim) || [];
    const publisherLabels = text.match(/(?:^|\n)\s*(?:出\s*版\s*社|Publisher)(?:\s*[:：]|\s*$)/gim) || [];
    if (authorLabels.length >= 2 || publisherLabels.length >= 2)
        return true;
    const slashBylines = lines.filter(line => /[/／|｜].*(?:出版社|出版公司|印书馆|出版集团).*(?:[/／|｜]|\d{4})/.test(line));
    if (slashBylines.length >= 2)
        return true;
    return new Set((0, isbn_1.extractIsbnCandidates)(text).filter(c => (0, isbn_1.validateIsbn)(c).valid).map(c => (0, isbn_1.validateIsbn)(c).normalized)).size >= 2;
}
function blockedMetadata(issue, rawLineCount) {
    return {
        title: { ...EMPTY_FIELD }, author: { ...EMPTY_FIELD }, press: { ...EMPTY_FIELD },
        year: { ...EMPTY_FIELD }, isbn: { ...EMPTY_FIELD }, isbnValidation: null,
        warnings: [exports.SCREENSHOT_REVIEW_MESSAGES[issue]], rawLineCount, reviewIssue: issue,
    };
}
function normalizeBookIdentity(value) {
    return value.normalize('NFKC').replace(/[\s：:《》·•，,。；;‘’“”"'!！?？—–\-()（）]/g, '').toLowerCase();
}
/** Preserve the user's exact title when OCR adds extraneous prefix text or truncates it.
 * A true subtitle/edition may extend a matched title after an explicit separator. */
function chooseBookTitleFromOcr(bookHint, observed) {
    const hint = bookHint.trim();
    const actual = observed.trim();
    if (!hint)
        return actual;
    const clean = (v) => v.normalize('NFKC').replace(/[\s《》]/g, '');
    const h = clean(hint), a = clean(actual);
    if (normalizeBookIdentity(actual) === normalizeBookIdentity(hint))
        return actual;
    if (a.startsWith(h) && /^[:（(【\[·—\-]/.test(a.slice(h.length)))
        return actual;
    return hint;
}
const TRAILING_NOISE_RE = /\s*(?:想读|在读|读过|豆瓣评分|评价|短评|加入购书单|下载|登录|注册).*$/;
function cleanValue(v) {
    return v
        .replace(/\u3000/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1')
        .replace(/([\u3400-\u9fff])\s*[:：]\s*(?=[\u3400-\u9fff])/g, '$1：')
        .replace(TRAILING_NOISE_RE, '')
        .replace(/^[:：\-—·\s]+/, '')
        .replace(/[|｜\s]+$/, '')
        .trim();
}
function normalizeLabelLine(line) {
    return line
        .replace(/\u3000/g, ' ')
        .replace(/\s*([:：])\s*/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
}
function extractLabeledValue(lines, labelRe) {
    for (let i = 0; i < lines.length; i++) {
        const rawLine = normalizeLabelLine(lines[i]);
        const m = rawLine.match(labelRe);
        if (!m)
            continue;
        // Inline value after colon
        const rest = cleanValue(rawLine.slice(m[0].length));
        if (rest && !/^(?:[:：]?)$/.test(rest)) {
            return { value: rest, evidence: lines[i], lineIndex: i };
        }
        // Value on the immediately following non-empty line (common in OCR layouts)
        if (i + 1 < lines.length) {
            const next = cleanValue(lines[i + 1]);
            if (next && !/^(?:作者|出版社|出品方|提供方|类别|字数|原作名|译者|出版年|出版时间|页数|定价|装帧|丛书|ISBN)\s*[:：]?/i.test(next)) {
                return { value: next, evidence: `${lines[i]} ${lines[i + 1]}`, lineIndex: i + 1 };
            }
        }
    }
    return null;
}
function extractYear(raw) {
    const m = raw.match(/(19\d{2}|20\d{2})(?:\s*[-/.年]\s*(\d{1,2}))?/);
    if (!m)
        return '';
    if (m[2]) {
        const month = Number(m[2]);
        if (month >= 1 && month <= 12) {
            return `${m[1]}-${month}`;
        }
    }
    return m[1];
}
function isLikelyUiNoise(line) {
    const s = line.trim();
    if (!s)
        return true;
    if (UI_NOISE_RE.test(s))
        return true;
    // Pure digits, punctuation, or rating lines like "8.5" / "12345人评价"
    if (/^[\d.\s/()%+—\-:：•·|]+$/.test(s))
        return true;
    if (/人评价|星力|★|☆/.test(s))
        return true;
    if (/^(?:作者|出版社|出品方|提供方|类别|字数|原作名|译者|出版年|出版时间|页数|定价|装帧|丛书|ISBN)\s*[:：]/i.test(s))
        return true;
    return false;
}
/**
 * Extract book metadata from raw OCR text WITHOUT hallucination.
 * Missing or uncertain fields are intentionally left empty or marked low-confidence.
 */
function parseBookMetadataFromOcr(rawText, bookHint = '') {
    const warnings = [];
    const normalizedRaw = (rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!normalizedRaw) {
        return {
            title: { ...EMPTY_FIELD },
            author: { ...EMPTY_FIELD },
            press: { ...EMPTY_FIELD },
            year: { ...EMPTY_FIELD },
            isbn: { ...EMPTY_FIELD },
            isbnValidation: null,
            warnings: ['未能从截图中识别出文字，请尝试裁切更清晰的区域，或直接手动填写书目信息。'],
            rawLineCount: 0,
        };
    }
    const lines = normalizedRaw
        .split('\n')
        .map((l) => l.replace(/\u3000/g, ' ').replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1').trim())
        .filter((l) => l.length > 0);
    if (lines.length === 0) {
        return {
            title: { ...EMPTY_FIELD },
            author: { ...EMPTY_FIELD },
            press: { ...EMPTY_FIELD },
            year: { ...EMPTY_FIELD },
            isbn: { ...EMPTY_FIELD },
            isbnValidation: null,
            warnings: ['识别结果为空白内容，请手动填写书目信息。'],
            rawLineCount: 0,
        };
    }
    if (isLikelyBookResultsText(normalizedRaw))
        return blockedMetadata('multiple_results', lines.length);
    // Mobile detail pages often omit labels: “刘澜 / 机械工业出版社 / 2025-3出版”.
    // Only infer the author when a real publisher segment establishes the structure.
    let mobileLine = null;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/^(?:作者|出版社|出品方|提供方|类别|字数|出版年|出版时间|ISBN)/i.test(line))
            continue;
        const parts = line.split(/\s*[/／|｜丨]\s*/).map(cleanValue).filter(Boolean);
        const pIndex = parts.findIndex(p => /(?:出版社|出版公司|印书馆|出版集团)$/.test(p));
        if (pIndex >= 0 && pIndex < parts.length && parts[pIndex].length <= 30) {
            const a = pIndex > 0 ? parts.slice(0, pIndex).join(' / ') : '';
            const isAuthor = a.length > 0 && a.length <= 35 && !isLikelyUiNoise(a) && !/(?:ISBN|出版|评分|图书|豆瓣|https?|\d{3,})/i.test(a);
            const y = extractYear(parts.slice(pIndex + 1).join(' '));
            if (isAuthor || y) {
                mobileLine = { author: isAuthor ? a : '', press: parts[pIndex], year: y, lineIndex: i, evidence: line };
                break;
            }
        }
        // The OCR engine may read the two separators as middle dots.
        const compact = line.match(/^(.{1,24}?)\s*[·•]\s*([^·•]{2,30}(?:出版社|出版公司|印书馆|出版集团))\s*[·•]\s*((?:19|20)\d{2}.*)$/);
        if (compact && !isLikelyUiNoise(compact[1])) {
            mobileLine = { author: cleanValue(compact[1]), press: cleanValue(compact[2]), year: extractYear(compact[3]), lineIndex: i, evidence: line };
            break;
        }
    }
    // 1) Author
    const authorHit = extractLabeledValue(lines, /^(?:作\s*者|著\s*者|编\s*著|Author)\s*[:：]?/i);
    const author = authorHit
        ? {
            value: authorHit.value.replace(/\s*\/\s*/g, ' / ').replace(/\s*著$/, '').trim(),
            confidence: 'high',
            evidence: authorHit.evidence,
        }
        : mobileLine?.author
            ? { value: mobileLine.author, confidence: 'medium', evidence: mobileLine.evidence }
            : { ...EMPTY_FIELD };
    // 2) Publisher / Press
    let pressHit = extractLabeledValue(lines, /^(?:出\s*版\s*社|出版方|Publisher)\s*[:：]?/i);
    let press = { ...EMPTY_FIELD };
    if (pressHit) {
        press = { value: pressHit.value, confidence: 'high', evidence: pressHit.evidence };
    }
    else if (mobileLine?.press) {
        press = { value: mobileLine.press, confidence: 'medium', evidence: mobileLine.evidence };
    }
    else {
        // Conservative fallback: a standalone line explicitly naming a publisher
        const standalonePress = lines.find((l) => /(?:出版社|出版公司|印书馆|出版集团)/.test(l) && l.length <= 36 && !/[/／|｜]/.test(l));
        if (standalonePress) {
            const cleaned = cleanValue(standalonePress.replace(/^.*?[：:]/, ''));
            if (cleaned) {
                press = { value: cleaned, confidence: 'medium', evidence: standalonePress };
            }
        }
    }
    // 3) Publication Year
    const yearHit = extractLabeledValue(lines, /^(?:出\s*版\s*年|出版时间|出版日期|发行时间|Published)\s*[:：]?/i);
    let year = mobileLine?.year ? { value: mobileLine.year, confidence: 'medium', evidence: mobileLine.evidence } : { ...EMPTY_FIELD };
    if (pressHit) {
        const combined = pressHit.value.match(/^(.*?)\s*[/／|｜]\s*((?:19|20)\d{2}(?:[-/.年]\d{1,2})?)\s*$/);
        if (combined) {
            press = { ...press, value: cleanValue(combined[1]) };
            year = { value: extractYear(combined[2]), confidence: 'high', evidence: pressHit.evidence };
        }
    }
    if (yearHit) {
        const parsedYear = extractYear(yearHit.value);
        if (parsedYear) {
            year = { value: parsedYear, confidence: 'high', evidence: yearHit.evidence };
        }
        else {
            year = { value: yearHit.value, confidence: 'low', evidence: yearHit.evidence };
            warnings.push('出版年格式较特殊，请人工核对。');
        }
    }
    // 4) ISBN (strict checksum validation, never fabricate digits)
    const isbnHit = extractLabeledValue(lines, /^ISBN(?:-1[03])?\s*[:：]?/i);
    const candidates = (0, isbn_1.extractIsbnCandidates)(normalizedRaw);
    let chosenIsbnRaw = '';
    let isbnEvidence = '';
    if (isbnHit) {
        const fromHit = (0, isbn_1.extractIsbnCandidates)(isbnHit.value);
        chosenIsbnRaw = fromHit[0] || cleanValue(isbnHit.value.split(/\s+/)[0] || '');
        isbnEvidence = isbnHit.evidence;
    }
    else if (candidates.length > 0) {
        // Prefer a checksum-valid candidate if multiple appear
        const validOne = candidates.find((c) => (0, isbn_1.validateIsbn)(c).valid);
        chosenIsbnRaw = validOne || candidates[0];
        isbnEvidence = chosenIsbnRaw;
    }
    let isbn = { ...EMPTY_FIELD };
    let isbnValidation = null;
    if (chosenIsbnRaw) {
        isbnValidation = (0, isbn_1.validateIsbn)(chosenIsbnRaw);
        isbn = {
            value: isbnValidation.valid ? isbnValidation.formatted : chosenIsbnRaw,
            confidence: isbnValidation.valid ? 'high' : 'low',
            evidence: isbnEvidence,
        };
        if (!isbnValidation.valid) {
            warnings.push(`识别到的 ISBN「${chosenIsbnRaw}」未通过校验：${isbnValidation.reason}`);
        }
    }
    // 5) Title
    let title = { ...EMPTY_FIELD };
    const titleLabeled = extractLabeledValue(lines, /^(?:书\s*名|Title)\s*[:：]/i);
    if (titleLabeled) {
        title = { value: titleLabeled.value, confidence: 'high', evidence: titleLabeled.evidence };
    }
    else {
        // Look for an explicit 《书名》 in the top lines
        const topText = lines.slice(0, Math.min(8, lines.length)).join('\n');
        const bracketMatch = topText.match(/《([^《》\n]{1,40})》/);
        if (bracketMatch) {
            title = {
                value: cleanValue(bracketMatch[1]),
                confidence: 'medium',
                evidence: bracketMatch[0],
            };
        }
        else {
            // Choose the first clean non-metadata, non-UI line before the author/press block
            const metadataStartIdx = [authorHit?.lineIndex, pressHit?.lineIndex, mobileLine?.lineIndex]
                .filter((x) => typeof x === 'number')
                .sort((a, b) => a - b)[0];
            const searchLimit = metadataStartIdx !== undefined && metadataStartIdx > 0 ? metadataStartIdx : Math.min(6, lines.length);
            // In a mobile full-screen screenshot, the title is usually immediately
            // above the byline; the earlier browser title/nav rows are not the book title.
            const normalizedHint = bookHint.replace(/[\s：:《》·]/g, '');
            const normalizedTitle = (v) => v.replace(/[\s：:《》·]/g, '');
            if (normalizedHint && mobileLine && mobileLine.lineIndex > 0) {
                const matching = lines.slice(0, mobileLine.lineIndex).map(cleanValue).find(v => v.length <= 48 && !isLikelyUiNoise(v) && !(/豆瓣|https?:|m\.douban\.com/i.test(v)) && normalizedTitle(v).includes(normalizedHint));
                if (matching)
                    title = { value: matching, confidence: 'medium', evidence: matching };
            }
            if (!title.value && mobileLine?.author && mobileLine.lineIndex > 0) {
                for (let i = mobileLine.lineIndex - 1; i >= Math.max(0, mobileLine.lineIndex - 3); i--) {
                    const candidate = cleanValue(lines[i]);
                    if (candidate && candidate.length <= 48 && !(/^[A-Za-z]{1,3}$/.test(candidate) && /[\u3400-\u9fff]/.test(mobileLine.author)) && !isLikelyUiNoise(candidate) && !/豆瓣|出版社|ISBN|m\.douban\.com|\bhttps?\b|\d{1,2}:\d{2}/i.test(candidate)) {
                        title = { value: candidate, confidence: 'medium', evidence: lines[i] };
                        break;
                    }
                }
            }
            for (let i = 0; !title.value && i < searchLimit; i++) {
                const candidate = cleanValue(lines[i]);
                if (candidate.length < 1 || candidate.length > 48)
                    continue;
                if (isLikelyUiNoise(candidate) || /豆瓣|m\.douban\.com|\d{1,2}:\d{2}/i.test(candidate))
                    continue;
                if (/(?:出版社|出版公司|印书馆|ISBN)/i.test(candidate))
                    continue;
                title = {
                    value: candidate,
                    confidence: 'medium',
                    evidence: lines[i],
                };
                break;
            }
        }
    }
    const hintIdentity = normalizeBookIdentity(bookHint);
    const titleIdentity = normalizeBookIdentity(title.value);
    if (hintIdentity && titleIdentity && !titleIdentity.includes(hintIdentity) && !hintIdentity.includes(titleIdentity)) {
        return blockedMetadata('title_mismatch', lines.length);
    }
    if (!title.value)
        warnings.push('未能自动识别书名，请手动填写。');
    if (!author.value)
        warnings.push('未能自动识别作者，请手动填写。');
    if (!press.value)
        warnings.push('未能自动识别出版社，请手动填写。');
    return {
        title,
        author,
        press,
        year,
        isbn,
        isbnValidation,
        warnings,
        rawLineCount: lines.length,
    };
}
