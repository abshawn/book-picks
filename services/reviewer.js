"use strict";
/**
 * 规则基线评审器 · 本地可解释评分
 *
 * 依据：quality-evaluation.md V1.0
 *  - 有效性与质量分离：短理由不等于无效，不设字数门槛（已确认 R14）
 *  - 五维度各 20 分，总分 100
 *  - 提问质量五维度各 20 分，>= 80 认定为合格提问式荐书
 *  - 明确标注「规则基线评审」，不冒充 AI 评分
 *
 * 全部为纯函数，不依赖 wx，便于本地单测。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.QUESTION_PASS_SCORE = void 0;
exports.checkValidity = checkValidity;
exports.scoreDimensions = scoreDimensions;
exports.gradeOf = gradeOf;
exports.scoreQuestion = scoreQuestion;
exports.reviewBook = reviewBook;
const rules_1 = require("../constants/rules");
const utils_1 = require("./utils");
const AD_PATTERNS = [
    '加微信',
    '扫码',
    '优惠券',
    '代购',
    'http://',
    'https://',
    'www.',
    '联系我',
    '返利',
    '兼职',
    '刷单',
    'vx',
    'v信',
];
/** 空洞表达：命中即认为没有说明推荐原因 */
const HOLLOW_PHRASES = ['很好', '不错', '挺好', 'recommend', '值得一读', '大家都该读'];
/**
 * 第一层：基础有效性检查。
 * 检查不通过时不进入质量评分。
 * 注意：不设字数门槛（VALIDITY_MIN_LENGTH = 0），短但具体的理由应判有效。
 */
function checkValidity(book, existingReasons = []) {
    const reasons = [];
    const title = (book.title || '').trim();
    const author = (book.author || '').trim();
    const body = (book.reason || '').trim();
    const allText = `${title} ${author} ${body} ${book.question || ''}`.toLowerCase();
    if (!title)
        reasons.push('书名缺失，书籍信息不可识别');
    if (!author)
        reasons.push('作者缺失，书籍信息不可识别');
    if (body.length <= rules_1.VALIDITY_MIN_LENGTH) {
        return { status: 'invalid', reasons: [...reasons, '推荐理由为空'], manualReview: false };
    }
    if (AD_PATTERNS.some((word) => allText.includes(word))) {
        return {
            status: 'invalid',
            reasons: [...reasons, '包含广告、外链或违规内容'],
            manualReview: false,
        };
    }
    const isPureHollow = HOLLOW_PHRASES.some((p) => body === p);
    if (isPureHollow) {
        return {
            status: 'invalid',
            reasons: [...reasons, '理由只有空泛评价，没有说明推荐原因或阅读价值'],
            manualReview: false,
        };
    }
    // 与历史理由高度重复：可能是复制粘贴或机械刷数量
    const duplicated = existingReasons.find((old) => (0, utils_1.similarity)(old, body) > 0.92);
    if (duplicated) {
        return {
            status: 'needs_revision',
            reasons: [...reasons, '推荐理由与历史内容高度相似，请写出针对本书的具体理解'],
            manualReview: false,
        };
    }
    // 无法核实具体信息时进入人工复核，而不是直接判定无效
    const hasConcreteSignal = body.length >= 12 ||
        /[《》]|\d|：|因为|例|比如|其中|讲|写|说/.test(body);
    if (!hasConcreteSignal) {
        return {
            status: 'manual_review',
            reasons: [...reasons, '理由过短且缺乏可识别的具体信息，需人工复核'],
            manualReview: true,
        };
    }
    return {
        status: reasons.length ? 'invalid' : 'valid',
        reasons: reasons.length ? reasons : ['书籍信息完整，理由包含具体内容'],
        manualReview: false,
    };
}
/** 命中任一模式则说明理由中有个人判断成分 */
const PERSONAL_SIGNALS = ['因为', '我觉得', '我认为', '让我', '读完', '印象', '最', '喜欢', '适合', '建议'];
const CONTENT_SIGNALS = [
    '书中', '里面', '主角', '故事', '章节', '讲述', '观点', '写', '讲', '内容', '作者',
    // 具体理解的叙述信号：指出结构、机制、切入角度，而不只是复述书名
    '写出', '视角', '结构', '制度', '背后', '才明白',
];
const VALUE_SIGNALS = ['值得', '帮助', '启发', '改变', '思考', '明白', '理解', '收获', '提醒'];
const EXPRESSION_NOISE = ['哈哈', '！！！', '......'];
function scoreBySignals(text, signals, base) {
    const hits = signals.filter((word) => text.includes(word)).length;
    return (0, utils_1.clamp)(base + hits * 4, 0, 20);
}
/**
 * 五维度规则基线评分（每维 20 分）。
 * 评分不是评价文采，而是判断是否说明了「这本书为什么值得这个人读」。
 */
function scoreDimensions(book) {
    const reason = (book.reason || '').trim();
    const question = (book.question || '').trim();
    const text = `${reason}${question}`;
    const motivation = scoreBySignals(reason, PERSONAL_SIGNALS, 8);
    const understanding = scoreBySignals(reason, CONTENT_SIGNALS, 7);
    // 对象适配：既看是否点明对象，也看是否描述了对象的处境
    const audienceSignals = {
        self: ['自己', '我', '个人'],
        friend: ['朋友', '他', '你', '同事'],
        parent: ['爸妈', '父母', '父亲', '母亲', '长辈'],
        child: ['孩子', '孩子', '小孩', '儿子', '女儿'],
        partner: ['爱人', '伴侣', '妻子', '丈夫', '老婆', '老公'],
    };
    const audienceFit = scoreBySignals(`${reason} ${audienceSignals[book.audience].join(' ')}`, audienceSignals[book.audience], 8);
    const value = scoreBySignals(reason, VALUE_SIGNALS, 7);
    // 表达质量：具体、通顺、不过度使用噪音符号
    let expression = 10;
    if (reason.length >= 20)
        expression += 3;
    if (reason.length >= 40)
        expression += 2;
    if (/[。！？；]/.test(reason))
        expression += 2;
    if (EXPRESSION_NOISE.some((noise) => reason.includes(noise)))
        expression -= 4;
    expression = (0, utils_1.clamp)(expression, 0, 20);
    return {
        motivation,
        understanding,
        audienceFit,
        value,
        expression,
    };
}
function gradeOf(score) {
    const band = rules_1.QUALITY_BANDS.find((b) => score >= b.min && score <= b.max);
    return band ? band.grade : '不合格';
}
function buildReason(scores, total) {
    const weakest = rules_1.DIMENSIONS.reduce((prev, cur) => scores[cur.key] < scores[prev.key] ? cur : prev);
    const strongest = rules_1.DIMENSIONS.reduce((prev, cur) => scores[cur.key] > scores[prev.key] ? cur : prev);
    return (`规则基线评审：总分 ${total} 分（${gradeOf(total)}）。` +
        `相对充分的是「${strongest.label}」，相对薄弱的是「${weakest.label}」。` +
        `建议补充这本书的具体内容、适合推荐对象的原因，以及你自己的阅读收获。`);
}
function buildSuggestions(scores) {
    const map = {
        motivation: '写清楚你为什么推荐这本书，避免只有「很好看」这类空泛评价。',
        understanding: '补充书中的具体内容或核心观点，说明你理解了什么。',
        audienceFit: `说明这本书为什么适合你选择的对象，结合对方的处境或兴趣。`,
        value: '说明读完后能获得什么，帮别人建立是否合理期待。',
        expression: '把理由写得具体、自然一些，避免机械套话和过多标点。',
    };
    return rules_1.DIMENSIONS.filter((d) => scores[d.key] <= 10).map((d) => map[d.key]);
}
/**
 * 提问质量评分（招牌字段，五维各 20 分，>= 80 合格）。
 * 反作弊：机械问号、重复书名、通用模板不计为合格。
 */
function scoreQuestion(question, book) {
    const q = (question || '').trim();
    if (!q)
        return 0;
    // 机械地在理由末尾加问号 / 只重复书名
    if (q === '?' || q === '？' || q.length <= 3)
        return 0;
    if ((0, utils_1.similarity)(q, book.title) > 0.9)
        return 0;
    if (/^(你怎么看|你怎么想|好看吗|对吗|是吗)[？?]?$/.test(q))
        return 0;
    const hasQuestionMark = /[？?]/.test(q);
    const relevance = scoreBySignals(`${q} ${book.title} ${book.reason}`, ['书', '读', '作者', '内容'], 8);
    const concreteness = (0, utils_1.clamp)(8 + (q.length >= 12 ? 5 : 0) + (hasQuestionMark ? 2 : 0), 0, 20);
    const inspiration = scoreBySignals(q, ['如果', '假如', '是否', '怎样', '为什么', '什么'], 8);
    // 反躬自身或指向关系处境的提问才算有反思价值
    const reflection = scoreBySignals(q, ['自己', '你', '我们', '人生', '生活', '决定', '选择', '朋友', '帮助', '身边', '家人'], 7);
    const independence = (0, utils_1.clamp)(10 + ((0, utils_1.similarity)(q, book.reason) < 0.6 ? 5 : 0) + (q.length >= 20 ? 3 : 0), 0, 20);
    return (0, utils_1.clamp)(relevance + concreteness + inspiration + reflection + independence, 0, 100);
}
exports.QUESTION_PASS_SCORE = 80;
/**
 * 完整评审：先基础检查，通过后才评分。
 * 检查不通过时返回无评分记录，由调用方决定是否保存。
 */
function reviewBook(book, existingReasons = []) {
    const validity = checkValidity(book, existingReasons);
    const questionScore = scoreQuestion(book.question || '', book);
    if (validity.status !== 'valid') {
        return { validity, review: null, questionScore };
    }
    const dimensionScores = scoreDimensions(book);
    const totalScore = rules_1.DIMENSIONS.reduce((sum, d) => sum + dimensionScores[d.key], 0);
    return {
        validity,
        questionScore,
        review: {
            id: (0, utils_1.makeId)('review'),
            recommendationId: book.id,
            validityStatus: validity.status,
            totalScore,
            dimensionScores,
            evaluationReason: buildReason(dimensionScores, totalScore),
            improvementSuggestions: (0, utils_1.unique)(buildSuggestions(dimensionScores)),
            questionQualityScore: questionScore,
            reviewVersion: rules_1.REVIEW_VERSION,
            humanReviewRequired: validity.manualReview,
            createdAt: Date.now(),
        },
    };
}
