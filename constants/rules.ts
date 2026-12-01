/**
 * 业务规则常量 · 唯一来源
 * 依据：level-rules.md V1.0 / quality-evaluation.md / 开发与部署方案 2.5
 * 规则改动只改这里；荣誉记录保存的 ruleVersion 与此处版本对应。
 */

export const RULE_VERSION = 'realm-v1.0';

/** 规则基线评审器版本。AI 接口就绪后整体替换，历史记录保留原版本 */
export const REVIEW_VERSION = 'rule-baseline-v0.1';

/**
 * 正式 AI 评分验证是否完成。
 * 未完成前：只做本地规则基线评审，界面必须标注「规则基线评审」，
 * 金丹及以上境界不对外正式授予（level-rules 第三节 / PRD 3.3）。
 */
export const AI_REVIEW_VERIFIED = false;

export const REALM_ORDER = ['炼气', '金丹', '大乘', '仙人'] as const;

/** 质量等级区间，左闭右闭 */
export const QUALITY_BANDS = [
  { grade: '不合格', min: 0, max: 59 },
  { grade: '合格', min: 60, max: 69 },
  { grade: '良好', min: 70, max: 84 },
  { grade: '优秀', min: 85, max: 100 },
] as const;

export const DIMENSIONS = [
  { key: 'motivation', label: '推荐动机' },
  { key: 'understanding', label: '内容理解' },
  { key: 'audienceFit', label: '对象适配度' },
  { key: 'value', label: '推荐价值' },
  { key: 'expression', label: '表达质量' },
] as const;

export interface RealmRule {
  realm: string;
  effectiveCount: number;
  minQualityBand: string;
  goodCount: number;
  excellentCount: number;
  audienceCoverage: number;
  distinctMonths: number;
}

/** 四境界门槛（level-rules V1.0 第二节） */
export const REALM_RULES: RealmRule[] = [
  {
    realm: '炼气',
    effectiveCount: 1,
    minQualityBand: '不设门槛',
    goodCount: 0,
    excellentCount: 0,
    audienceCoverage: 0,
    distinctMonths: 0,
  },
  {
    realm: '金丹',
    effectiveCount: 3,
    minQualityBand: '合格',
    goodCount: 2,
    excellentCount: 0,
    audienceCoverage: 0,
    distinctMonths: 0,
  },
  {
    realm: '大乘',
    effectiveCount: 10,
    minQualityBand: '优秀（平均分）',
    goodCount: 7,
    excellentCount: 0,
    audienceCoverage: 3,
    distinctMonths: 0,
  },
  {
    realm: '仙人',
    effectiveCount: 30,
    minQualityBand: '优秀（平均分）',
    goodCount: 0,
    excellentCount: 20,
    audienceCoverage: 3,
    distinctMonths: 3,
  },
];

/**
 * 有效性判断口径（已确认 R14 / 部署方案 2.5）：
 * 有效性与质量分离，短理由不等于无效，不设字数门槛。
 * 基础检查只看：书籍信息可识别、理由有具体内容、无广告违规。
 * 与 PRD V0.1 第 142 行「理由少于 30 字不通过」冲突，按已确认口径执行，
 * 该冲突已在 Gate 2 验收结论单第四节列明，此处不擅自复活旧规则。
 */
export const VALIDITY_MIN_LENGTH = 0;

/** 第一阶段开放的荣誉类别；未开放荣誉只显示「待开放」，不伪造数据 */
export const PENDING_HONORS = [
  '独立采纳',
  '同行者',
  '冷门发掘者',
  '年度最佳荐书',
  '年度最佳亲子荐书',
  '年度新人荐书奖',
  '年度选书人',
  '年度荐书达人',
  '全局限量编号',
] as const;

/** 首页分享图默认展示：境界 + 1 枚自选专业荣誉，可全部关闭 */
export const SHARE_DEFAULT_HONOR_LIMIT = 1;
