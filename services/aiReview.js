"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestAiReview = requestAiReview;
exports.gradeOf = gradeOf;
exports.shadowCompare = shadowCompare;
async function requestAiReview(book) {
    if (typeof wx === 'undefined' || !wx.cloud) {
        return { ok: false, code: 'NO_CLOUD', message: '云开发不可用' };
    }
    try {
        const res = await wx.cloud.callFunction({
            name: 'aiReview',
            data: { book },
        });
        const result = (res && res.result) || {};
        if (!result.ok) {
            return {
                ok: false,
                code: result.code || 'AI_FAILED',
                message: result.message || 'AI 评审失败',
            };
        }
        return { ok: true, review: result.review };
    }
    catch (err) {
        return {
            ok: false,
            code: 'CALL_FAILED',
            message: (err && err.message) || String(err),
        };
    }
}
function gradeOf(score) {
    if (score >= 85)
        return '优秀';
    if (score >= 70)
        return '良好';
    if (score >= 60)
        return '合格';
    return '不合格';
}
/** 纯函数：对比规则基线与 AI 参考分，仅用于展示 */
function shadowCompare(rule, ai) {
    return {
        ruleTotal: rule.totalScore,
        aiTotal: ai.totalScore,
        delta: ai.totalScore - rule.totalScore,
        sameGrade: gradeOf(rule.totalScore) === gradeOf(ai.totalScore),
        note: '影子模式：AI 结果仅供参考，不写入正式评审与荣誉',
    };
}
