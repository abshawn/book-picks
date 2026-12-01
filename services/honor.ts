/**
 * 荣誉推导服务
 *
 * 依据：level-rules.md V1.0 / honor-system.md / honor-phased-rollout.md
 *  - 境界只升不降，永久保留
 *  - 每条荣誉记录规则版本与依据快照
 *  - AI 未验证前，金丹及以上标注「规则基线预评估，未正式授予」
 *  - 你的第一步只进时间轴，不做公开徽章
 *
 * 纯函数，便于本地单测。
 */

import {
  AppState,
  Audience,
  Book,
  Honor,
  HonorHistory,
  Realm,
  Review,
} from '../models/types';
import {
  AI_REVIEW_VERIFIED,
  QUALITY_BANDS,
  REALM_ORDER,
  REALM_RULES,
  RULE_VERSION,
} from '../constants/rules';
import { gradeOf, QUESTION_PASS_SCORE } from './reviewer';
import { makeId, monthKey, unique } from './utils';

export interface DeriveResult {
  newHonors: Honor[];
  newHistory: HonorHistory | null;
  /** 本次达到但非正式授予的境界（AI 未验证时） */
  provisionalRealm: Realm | null;
  stats: {
    effectiveCount: number;
    goodCount: number;
    excellentCount: number;
    averageScore: number;
    coverage: Audience[];
    months: number;
    qualifiedQuestions: number;
  };
}

function makeHonor(
  name: string,
  category: Honor['category'],
  conditionText: string,
  evidence: string,
  displayStatus: Honor['displayStatus'] = 'achieved',
): Honor {
  return {
    id: makeId('honor'),
    name,
    category,
    conditionText,
    achievedAt: Date.now(),
    evidence,
    ruleVersion: RULE_VERSION,
    displayStatus,
  };
}

function scoreGradeOf(review: Review): string {
  return gradeOf(review.totalScore);
}

/**
 * 推导当前用户应得的荣誉。
 * 输入为当前 state，输出为「需要新增」的记录，不直接写库。
 */
export function deriveHonors(state: AppState): DeriveResult {
  const validBooks = state.books.filter((b) => b.validityStatus === 'valid');
  const reviews = state.reviews.filter((r) => r.validityStatus === 'valid');
  const scoreByBook = new Map<string, Review>();
  reviews.forEach((r) => scoreByBook.set(r.recommendationId, r));

  const scored = validBooks
    .map((book) => ({ book, review: scoreByBook.get(book.id) }))
    .filter((item): item is { book: Book; review: Review } => !!item.review);

  const goodCount = scored.filter((item) => {
    const grade = scoreGradeOf(item.review);
    return grade === '良好' || grade === '优秀';
  }).length;
  const excellentCount = scored.filter((item) => scoreGradeOf(item.review) === '优秀').length;
  const averageScore = scored.length
    ? Math.round(scored.reduce((sum, item) => sum + item.review.totalScore, 0) / scored.length)
    : 0;
  const coverage = unique(validBooks.map((b) => b.audience));
  const months = unique(validBooks.map((b) => monthKey(b.createdAt))).length;
  const qualifiedQuestions = scored.filter(
    (item) => item.review.questionQualityScore >= QUESTION_PASS_SCORE,
  ).length;

  const stats: DeriveResult['stats'] = {
    effectiveCount: validBooks.length,
    goodCount,
    excellentCount,
    averageScore,
    coverage,
    months,
    qualifiedQuestions,
  };

  const currentRealm: Realm | null = state.honorHistory.length
    ? state.honorHistory[0].afterRealm
    : null;
  const currentIndex = currentRealm ? REALM_ORDER.indexOf(currentRealm) : -1;

  // 从高到低找最高满足条件的境界
  let targetIndex = -1;
  for (let i = REALM_RULES.length - 1; i >= 0; i -= 1) {
    const rule = REALM_RULES[i];
    const enoughCount = stats.effectiveCount >= rule.effectiveCount;
    const enoughGood = stats.goodCount >= rule.goodCount;
    const enoughExcellent = stats.excellentCount >= rule.excellentCount;
    const enoughAudience = coverage.length >= rule.audienceCoverage;
    const enoughMonths = months >= rule.distinctMonths;
    const avgOk =
      rule.minQualityBand !== '优秀（平均分）' ||
      (averageScore >= QUALITY_BANDS[3].min && stats.excellentCount > 0);

    if (enoughCount && enoughGood && enoughExcellent && enoughAudience && enoughMonths && avgOk) {
      targetIndex = i;
      break;
    }
  }

  const newHonors: Honor[] = [];
  const existingNames = new Set(state.honors.map((h) => h.name));

  // 你的第一步：只进时间轴，不作为公开徽章
  if (stats.effectiveCount >= 1 && !existingNames.has('你的第一步')) {
    newHonors.push(
      makeHonor(
        '你的第一步',
        'milestone',
        '完成第一条有效荐书',
        `首次有效荐书：${validBooks[validBooks.length - 1]?.title || ''}`,
      ),
    );
  }

  // 境界晋升：只升不降
  let newHistory: HonorHistory | null = null;
  let provisionalRealm: Realm | null = null;
  if (targetIndex > currentIndex) {
    const target = REALM_RULES[targetIndex];
    const before = currentRealm;
    const after = target.realm as Realm;
    const officiallyGranted = targetIndex === 0 || AI_REVIEW_VERIFIED;
    const conditionText =
      `${target.effectiveCount} 条有效荐书` +
      (target.goodCount ? `，${target.goodCount} 条良好及以上` : '') +
      (target.excellentCount ? `，${target.excellentCount} 条优秀` : '') +
      (target.audienceCoverage ? `，覆盖 ${target.audienceCoverage} 类对象` : '') +
      (target.distinctMonths ? `，分布 ${target.distinctMonths} 个自然月` : '');

    newHistory = {
      id: makeId('history'),
      beforeRealm: before,
      afterRealm: after,
      effectiveCount: stats.effectiveCount,
      qualityStats: { goodCount, excellentCount, averageScore },
      audienceCoverage: coverage,
      ruleVersion: RULE_VERSION,
      promotedAt: Date.now(),
      snapshot: {
        conditionText,
        ruleIndex: targetIndex,
        aiVerified: AI_REVIEW_VERIFIED,
        officiallyGranted,
      },
    };

    if (!existingNames.has(`${after}境`)) {
      newHonors.push(
        makeHonor(
          `${after}境`,
          'realm',
          conditionText,
          `有效 ${stats.effectiveCount} 条 / 良好 ${goodCount} 条 / 平均 ${averageScore} 分`,
          officiallyGranted ? 'achieved' : 'pending_open',
        ),
      );
    }
    if (!officiallyGranted) provisionalRealm = after;
  }

  // 专业荣誉：提问匠人三阶
  const questionLevels = [
    { name: '提问匠人·初阶', count: 3 },
    { name: '提问匠人·进阶', count: 10 },
    { name: '提问匠人·专家', count: 20 },
  ];
  questionLevels.forEach((level) => {
    if (
      qualifiedQuestions >= level.count &&
      !existingNames.has(level.name)
    ) {
      newHonors.push(
        makeHonor(
          level.name,
          'professional',
          `累计 ${level.count} 条合格的提问式荐书`,
          `提问质量 >= ${QUESTION_PASS_SCORE} 分的荐书共 ${qualifiedQuestions} 条`,
          AI_REVIEW_VERIFIED ? 'achieved' : 'pending_open',
        ),
      );
    }
  });

  // 亲子荐书官：给孩子的有效荐书 >= 3 条（不依赖 AI 分数，可正式授予）
  const childCount = validBooks.filter((b) => b.audience === 'child').length;
  if (childCount >= 3 && !existingNames.has('亲子荐书官')) {
    newHonors.push(
      makeHonor(
        '亲子荐书官',
        'professional',
        '累计 3 条给孩子的有效荐书',
        `给孩子的有效荐书 ${childCount} 条`,
      ),
    );
  }

  // 人生荐书人：给自己的有效荐书 >= 3 条
  const selfCount = validBooks.filter((b) => b.audience === 'self').length;
  if (selfCount >= 3 && !existingNames.has('人生荐书人')) {
    newHonors.push(
      makeHonor(
        '人生荐书人',
        'professional',
        '累计 3 条给自己的有效荐书',
        `给自己的有效荐书 ${selfCount} 条`,
      ),
    );
  }

  return { newHonors, newHistory, provisionalRealm, stats };
}
