"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeIsbn = normalizeIsbn;
exports.validateIsbn10 = validateIsbn10;
exports.validateIsbn13 = validateIsbn13;
exports.formatIsbn = formatIsbn;
exports.validateIsbn = validateIsbn;
exports.extractIsbnCandidates = extractIsbnCandidates;
/**
 * Normalize raw ISBN input by keeping only digits and trailing uppercase X.
 */
function normalizeIsbn(raw) {
    if (!raw)
        return '';
    return raw
        .toUpperCase()
        .replace(/[\s\-‐‑–—―_.]+/g, '')
        .replace(/[^0-9X]/g, '');
}
function validateIsbn10(code) {
    if (!/^\d{9}[\dX]$/.test(code))
        return false;
    let sum = 0;
    for (let i = 0; i < 10; i++) {
        const ch = code[i];
        const val = i === 9 && ch === 'X' ? 10 : Number(ch);
        sum += val * (10 - i);
    }
    return sum % 11 === 0;
}
function validateIsbn13(code) {
    if (!/^\d{13}$/.test(code))
        return false;
    if (!code.startsWith('978') && !code.startsWith('979'))
        return false;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
        const val = Number(code[i]);
        sum += i % 2 === 0 ? val : val * 3;
    }
    const check = (10 - (sum % 10)) % 10;
    return check === Number(code[12]);
}
function formatIsbn(normalized) {
    // Do not guess publisher/registration group boundaries.
    return normalized;
}
function validateIsbn(raw) {
    const input = (raw || '').trim();
    if (!input) {
        return {
            raw: input,
            normalized: '',
            formatted: '',
            type: null,
            valid: false,
            reason: '未填写 ISBN',
        };
    }
    const normalized = normalizeIsbn(input);
    if (normalized.length === 13) {
        const ok = validateIsbn13(normalized);
        return {
            raw: input,
            normalized,
            formatted: formatIsbn(normalized),
            type: 'ISBN-13',
            valid: ok,
            reason: ok ? 'ISBN-13 校验通过' : 'ISBN-13 校验位不符，请人工核对',
        };
    }
    if (normalized.length === 10) {
        const ok = validateIsbn10(normalized);
        return {
            raw: input,
            normalized,
            formatted: formatIsbn(normalized),
            type: 'ISBN-10',
            valid: ok,
            reason: ok ? 'ISBN-10 校验通过' : 'ISBN-10 校验位不符，请人工核对',
        };
    }
    return {
        raw: input,
        normalized,
        formatted: input,
        type: null,
        valid: false,
        reason: `长度异常（当前 ${normalized.length} 位，应为 10 或 13 位）`,
    };
}
/**
 * Conservatively extract ISBN candidates from OCR text without guessing missing digits.
 */
function extractIsbnCandidates(text) {
    if (!text)
        return [];
    const results = [];
    const seen = new Set();
    // First: labeled ISBN lines
    const labeledRe = /ISBN(?:-1[03])?\s*[:：]?\s*([0-9Xx][0-9Xx\s\-‐‑–—]{8,20}[0-9Xx])/gi;
    let m;
    while ((m = labeledRe.exec(text)) !== null) {
        const norm = normalizeIsbn(m[1]);
        if ((norm.length === 13 || norm.length === 10) && !seen.has(norm)) {
            seen.add(norm);
            results.push(norm);
        }
    }
    // Second: unlabeled 978/979 ISBN-13 sequences
    const unlabeled13 = /\b(97[89][\d\s\-‐‑–—]{10,18}\d)\b/g;
    while ((m = unlabeled13.exec(text)) !== null) {
        const norm = normalizeIsbn(m[1]);
        if (norm.length === 13 && !seen.has(norm)) {
            seen.add(norm);
            results.push(norm);
        }
    }
    return results;
}
