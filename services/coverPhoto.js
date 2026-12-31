"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseCoverPhoto = parseCoverPhoto;
/** Native physical-book cover OCR, intentionally conservative about publishers/editions. */
const metadataParser_1 = require("./metadataParser");
const blank = () => ({ value: '', confidence: 'none', evidence: '' });
const editionRe = /(?:[（(]\s*)?第\s*([0-9一二三四五六七八九十]+)\s*版(?:\s*[）)])?/;
const canonicalEdition = (v) => v.replace(/[一二三四五六七八九]/g, x => String('一二三四五六七八九'.indexOf(x) + 1));
function base(v) { return (0, metadataParser_1.normalizeBookIdentity)(v.replace(editionRe, '')); }
function edition(v) { return canonicalEdition(v.match(editionRe)?.[1] || ''); }
function field(v, evidence, confidence = 'medium') { return v ? { value: v, evidence, confidence } : blank(); }
function parseCoverPhoto(raw, hint = '') {
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const generic = (0, metadataParser_1.parseBookMetadataFromOcr)(raw, '');
    if (generic.reviewIssue === 'multiple_results')
        return generic;
    let observed = '';
    const hintBase = base(hint);
    const candidates = lines.filter(l => /[\u3400-\u9fff]/.test(l) && l.length < 40 && !/译丛|系列|出版社|出版集团|审校|译者|著$|ISBN/.test(l));
    if (hintBase) {
        const index = lines.findIndex(l => base(l) === hintBase);
        if (index >= 0) {
            observed = lines[index];
            const next = lines[index + 1] || '';
            if (/^\s*[（(]?第\s*[0-9一二三四五六七八九十]+\s*版[）)]?\s*$/.test(next) && !edition(observed))
                observed += next;
        }
        else {
            const matching = candidates.find(l => base(l) === hintBase);
            if (matching)
                observed = matching;
        }
    }
    if (!observed && !hintBase) {
        const consecutive = lines.findIndex((l, i) => i > 0 && /^\s*[（(]?第\s*[0-9一二三四五六七八九十]+\s*版[）)]?\s*$/.test(l) && candidates.includes(lines[i - 1]));
        if (consecutive > 0)
            observed = lines[consecutive - 1] + lines[consecutive];
        else if (generic.title.value && candidates.includes(generic.title.value) && !/心理学$|文学$|精品/.test(generic.title.value))
            observed = generic.title.value;
    }
    const observedEdition = edition(observed), hintEdition = edition(hint);
    if (hintBase && (!observed || (hintEdition && observedEdition && hintEdition !== observedEdition))) {
        return { title: field(hint, hint, 'low'), author: blank(), press: blank(), year: blank(), isbn: blank(), isbnValidation: null, warnings: ['书名或版次需人工核对；不会自动采用其他书的信息。'], rawLineCount: lines.length, reviewIssue: 'title_mismatch' };
    }
    if (observedEdition)
        observed = observed.replace(editionRe, `（第${observedEdition}版）`);
    // Prefer explicit author field or a short byline ending in 著. Ignore translator/reviewer.
    let author = generic.author;
    if (!author.value) {
        const line = lines.find(l => /[\u3400-\u9fff]/.test(l) && /著$/.test(l) && !/(译|审校|编译)/.test(l) && l.length <= 34);
        if (line) {
            const val = line.replace(/^[\[【（(][^\]】）)]{1,8}[\]】）)]\s*/, '').replace(/著$/, '').replace(/([\u3400-\u9fff])[.．•](?=[\u3400-\u9fff])/g, '$1·').trim();
            author = field(val, line);
        }
    }
    // Only exact publisher name with an explicit terminator; never guess a damaged OCR line.
    const pressLine = lines.find(l => /^[\u3400-\u9fff]{2,25}(?:出版社|出版集团|出版公司)$/.test(l) && !/^出版社/.test(l));
    const exactPress = generic.press.value.match(/^[\u3400-\u9fff]{2,25}(?:出版社|出版集团|出版公司)$/)?.[0];
    const press = exactPress ? field(exactPress, generic.press.evidence) : pressLine ? field(pressLine, pressLine) : blank();
    return { ...generic, title: field(observed || hint, observed || hint, observed ? 'medium' : 'low'), author, press, year: generic.year.confidence === 'high' ? generic.year : blank(), isbn: generic.isbnValidation?.valid ? generic.isbn : blank(), warnings: [...(!author.value ? ['作者需核对'] : []), ...(!press.value ? ['出版社未可靠识别，请手动填写'] : [])], reviewIssue: undefined };
}
