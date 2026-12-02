/**
 * 本地自测：核心规则纯函数回归
 * 运行：npm test
 * 不依赖微信环境，直接 require build 后的 js。
 */
const assert = require('assert');

const reviewer = require('../services/reviewer.js');
const honor = require('../services/honor.js');
const activity = require('../services/activity.js');
const rules = require('../constants/rules.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err.message}`);
    failed += 1;
  }
}

function makeBook(overrides = {}) {
  return Object.assign(
    {
      id: 'book_test',
      title: '被讨厌的勇气',
      author: '岸见一郎',
      reason:
        '这本书让我重新理解课题分离，书中关于人际关系的观点帮助我减少了内耗，适合推荐给容易在意他人评价的朋友。',
      question: '如果不再需要向别人证明自己，你会怎样安排接下来的人生？',
      realm: '进阶',
      audience: 'friend',
      topic: '',
      coverPath: '',
      ownerName: '',
      createdAt: Date.now(),
      validityStatus: 'valid',
      activityId: '',
    },
    overrides,
  );
}

function makeReview(bookId, score, questionScore = 80) {
  return {
    id: `review_${bookId}`,
    recommendationId: bookId,
    validityStatus: 'valid',
    totalScore: score,
    dimensionScores: { motivation: 16, understanding: 16, audienceFit: 16, value: 16, expression: 16 },
    evaluationReason: '规则基线评审',
    improvementSuggestions: [],
    questionQualityScore: questionScore,
    reviewVersion: rules.REVIEW_VERSION,
    humanReviewRequired: false,
    createdAt: Date.now(),
  };
}

function makeState(books = [], reviews = []) {
  return {
    profile: { nickName: '', avatarUrl: '', joinedAt: Date.now() },
    books,
    reviews,
    honors: [],
    honorHistory: [],
    honorPicks: [],
    skin: 'classic',
    activities: [],
  };
}

console.log('\n=== A. 有效性检查与评审器 ===');

test('空理由判无效', () => {
  const r = reviewer.checkValidity(makeBook({ reason: '   ' }));
  assert.strictEqual(r.status, 'invalid');
});

test('广告违规判无效', () => {
  const r = reviewer.checkValidity(makeBook({ reason: '好书，加微信购买' }));
  assert.strictEqual(r.status, 'invalid');
});

test('纯空泛评价判无效', () => {
  const r = reviewer.checkValidity(makeBook({ reason: '很好' }));
  assert.strictEqual(r.status, 'invalid');
});

test('短但具体的理由判有效（不设字数门槛）', () => {
  const r = reviewer.checkValidity(makeBook({ reason: '这本书讲信任，适合朋友。' }));
  assert.strictEqual(r.status, 'valid');
});

test('与历史理由高度重复判待修改', () => {
  const book = makeBook();
  const r = reviewer.checkValidity(book, [book.reason]);
  assert.strictEqual(r.status, 'needs_revision');
});

test('五维度评分各不超过 20，总分 0-100', () => {
  const scores = reviewer.scoreDimensions(makeBook());
  Object.values(scores).forEach((v) => assert.ok(v >= 0 && v <= 20, `维度分越界: ${v}`));
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  assert.ok(total >= 0 && total <= 100);
});

test('等级分档正确', () => {
  assert.strictEqual(reviewer.gradeOf(59), '不合格');
  assert.strictEqual(reviewer.gradeOf(60), '合格');
  assert.strictEqual(reviewer.gradeOf(70), '良好');
  assert.strictEqual(reviewer.gradeOf(85), '优秀');
});

test('机械问号不计入提问质量', () => {
  assert.strictEqual(reviewer.scoreQuestion('？', makeBook()), 0);
});

test('有独立价值的问题达到合格线', () => {
  const score = reviewer.scoreQuestion(
    '如果不再需要向别人证明自己，你会怎样安排接下来的人生？',
    makeBook(),
  );
  assert.ok(score >= reviewer.QUESTION_PASS_SCORE, `提问分 ${score} 未达 ${reviewer.QUESTION_PASS_SCORE}`);
});

test('完整评审输出版本化记录', () => {
  const result = reviewer.reviewBook(makeBook());
  assert.strictEqual(result.validity.status, 'valid');
  assert.ok(result.review);
  assert.strictEqual(result.review.reviewVersion, rules.REVIEW_VERSION);
  assert.ok(result.review.evaluationReason.includes('规则基线'));
});

console.log('\n=== B. 荣誉推导 ===');

test('首次有效荐书获得「你的第一步」与炼气境', () => {
  const book = makeBook({ id: 'b1' });
  const state = makeState([book], [makeReview('b1', 85, 90)]);
  const result = honor.deriveHonors(state);
  const names = result.newHonors.map((h) => h.name);
  assert.ok(names.includes('你的第一步'), '缺少你的第一步');
  assert.ok(names.includes('炼气境'), '缺少炼气境');
  assert.strictEqual(result.newHistory.afterRealm, '炼气');
});

test('达到金丹条件但 AI 未验证时标记为待开放', () => {
  const books = ['b1', 'b2', 'b3'].map((id) => makeBook({ id }));
  const reviews = [makeReview('b1', 88, 90), makeReview('b2', 78, 90), makeReview('b3', 65, 60)];
  const state = makeState(books, reviews);
  const result = honor.deriveHonors(state);
  assert.strictEqual(result.newHistory.afterRealm, '金丹');
  const jindan = result.newHonors.find((h) => h.name === '金丹境');
  assert.ok(jindan, '缺少金丹境记录');
  assert.strictEqual(jindan.displayStatus, 'pending_open');
  assert.strictEqual(result.provisionalRealm, '金丹');
});

test('有效荐书数不足时不晋升', () => {
  const state = makeState([makeBook({ id: 'b1' })], [makeReview('b1', 85, 90)]);
  state.honorHistory.push({
    id: 'h1',
    beforeRealm: null,
    afterRealm: '炼气',
    effectiveCount: 1,
    qualityStats: { goodCount: 1, excellentCount: 1, averageScore: 85 },
    audienceCoverage: ['friend'],
    ruleVersion: rules.RULE_VERSION,
    promotedAt: Date.now(),
    snapshot: {},
  });
  const result = honor.deriveHonors(state);
  assert.strictEqual(result.newHistory, null);
});

test('亲子荐书官按 3 条给孩子的荐书授予', () => {
  const books = ['b1', 'b2', 'b3'].map((id) => makeBook({ id, audience: 'child' }));
  const reviews = books.map((b) => makeReview(b.id, 70, 60));
  const result = honor.deriveHonors(makeState(books, reviews));
  assert.ok(result.newHonors.some((h) => h.name === '亲子荐书官'));
});

console.log('\n=== C. 活动规则 ===');

function makeActivity(overrides = {}) {
  return Object.assign(
    {
      id: 'a1',
      name: '世界读书日',
      topic: '世界读书日',
      title: '读一本值得分享的书',
      description: '参与主题荐书',
      coverPath: '',
      startAt: 1000,
      endAt: 2000,
      homepageEnabled: true,
      status: 'published',
      recommendationCount: 0,
      createdAt: 0,
      updatedAt: 0,
    },
    overrides,
  );
}

test('左闭右开：开始时间可见', () => {
  assert.strictEqual(activity.isVisible(makeActivity(), 1000), true);
});

test('左闭右开：结束时间不可见', () => {
  assert.strictEqual(activity.isVisible(makeActivity(), 2000), false);
});

test('暂停活动不展示', () => {
  assert.strictEqual(activity.isVisible(makeActivity({ status: 'paused' }), 1500), false);
});

test('调度未翻转的待发布活动到点仍展示', () => {
  assert.strictEqual(activity.isVisible(makeActivity({ status: 'scheduled' }), 1500), true);
});

test('首页开关关闭不展示', () => {
  assert.strictEqual(activity.isVisible(makeActivity({ homepageEnabled: false }), 1500), false);
});

test('时间重叠的活动产生冲突', () => {
  const a = makeActivity({ id: 'a1' });
  const b = makeActivity({ id: 'a2', startAt: 1500, endAt: 2500 });
  assert.ok(activity.hasConflict([a], b));
});

test('时间不重叠的活动不冲突', () => {
  const a = makeActivity({ id: 'a1' });
  const b = makeActivity({ id: 'a2', startAt: 2000, endAt: 3000 });
  assert.strictEqual(activity.hasConflict([a], b), null);
});

test('结束早于开始被拦截', () => {
  const r = activity.validateActivity(makeActivity({ startAt: 2000, endAt: 1000 }), 500, true);
  assert.strictEqual(r.ok, false);
});

test('已结束活动不可恢复', () => {
  const r = activity.applyAction(makeActivity({ status: 'ended' }), 'resume', 1500);
  assert.strictEqual(r.ok, false);
});

test('已结束活动可复制为新草稿', () => {
  const r = activity.applyAction(makeActivity({ status: 'ended' }), 'copy', 1500);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.next.status, 'draft');
  assert.strictEqual(r.next.homepageEnabled, false);
});

test('编辑保存不改变活动状态', () => {
  const r = activity.applyAction(makeActivity({ status: 'published' }), 'saveDraft', 1500);
  assert.strictEqual(r.next.status, 'published');
});

test('定时发布：开始已过立即上线', () => {
  const r = activity.applyAction(makeActivity({ status: 'draft', startAt: 500 }), 'schedule', 1500);
  assert.strictEqual(r.next.status, 'published');
});

test('调度层到期固化终态', () => {
  const result = activity.runCron([makeActivity({ status: 'published' })], 2000);
  assert.strictEqual(result.changed[0].status, 'ended');
  assert.ok(result.logs.length > 0);
});

console.log('\n=== D. 云同步与基础设施 ===');

const cloudSync = require('../services/cloudSync.js');
const upload = require('../services/upload.js');
const posterQr = require('../services/posterQr.js');
const aiReview = require('../services/aiReview.js');
const aiParse = require('../cloudfunctions/aiReview/parse.js');

test('云端无数据时保留本地状态', () => {
  const local = makeState([makeBook()]);
  const merged = cloudSync.mergeStates(local, null, 100, 0);
  assert.strictEqual(merged.source, 'local');
  assert.strictEqual(merged.state, local);
});

test('本地无数据时采用云端状态', () => {
  const remote = makeState([makeBook({ id: 'remote' })]);
  const merged = cloudSync.mergeStates(null, remote, 0, 50);
  assert.strictEqual(merged.source, 'remote');
  assert.strictEqual(merged.state, remote);
});

test('云端更新时采用云端；时间相等时本地优先', () => {
  const local = makeState([makeBook({ id: 'local' })]);
  const remote = makeState([makeBook({ id: 'remote' })]);
  assert.strictEqual(cloudSync.mergeStates(local, remote, 100, 200).source, 'remote');
  assert.strictEqual(cloudSync.mergeStates(local, remote, 200, 200).source, 'local');
});

test('封面云路径清洗非法字符并保留扩展名', () => {
  const p = upload.coverCloudPath('ab!@#c', 'book_1', '.PNG');
  assert.strictEqual(p, 'covers/abc/book_1.png');
  assert.strictEqual(upload.extOf('a/b/photo.JPG'), '.jpg');
  assert.strictEqual(upload.extOf('noext'), '.jpg');
});

test('小程序码 scene 不超过 32 可见字符', () => {
  const scene = posterQr.qrSceneOf('book_' + 'x'.repeat(80));
  assert.ok(scene.length <= 32);
  assert.ok(/^[a-zA-Z0-9_-]+$/.test(scene));
});

console.log('\n=== E. AI 影子评审与解析 ===');

test('影子对比输出差值且标注仅供参考', () => {
  const rule = makeReview('b1', 70, 80);
  const ai = Object.assign({}, makeReview('b1', 85, 90), { reviewVersion: 'ai-hunyuan-v0.1' });
  const compared = aiReview.shadowCompare(rule, ai);
  assert.strictEqual(compared.delta, 15);
  assert.ok(compared.note.includes('不写入正式评审'));
});

test('AI 返回文本中的 JSON 可解析并归一化', () => {
  const text = '```json\n{"totalScore":88,"dimensionScores":{"motivation":20,"value":18},"validityStatus":"valid","questionQualityScore":92}\n```';
  const parsed = aiParse.normalize(aiParse.extractJson(text));
  assert.ok(parsed);
  assert.strictEqual(parsed.totalScore, 88);
  assert.strictEqual(parsed.dimensionScores.motivation, 20);
  assert.strictEqual(parsed.dimensionScores.understanding, 0);
  assert.strictEqual(parsed.reviewVersion, 'ai-hunyuan-v0.1');
});

test('AI 分数越界被夹取到合法区间', () => {
  const parsed = aiParse.normalize({
    totalScore: 999,
    dimensionScores: { motivation: -5, understanding: 99 },
    validityStatus: 'unknown',
    questionQualityScore: 200,
  });
  assert.strictEqual(parsed.totalScore, 100);
  assert.strictEqual(parsed.dimensionScores.motivation, 0);
  assert.strictEqual(parsed.dimensionScores.understanding, 20);
  assert.strictEqual(parsed.validityStatus, 'manual_review');
  assert.strictEqual(parsed.questionQualityScore, 100);
});

console.log(`\n=== 结果: ${passed} PASS / ${failed} FAIL ===\n`);
process.exit(failed > 0 ? 1 : 0);
