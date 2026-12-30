/**
 * 数据模型 · 对齐《荐书小程序 PRD V0.1》第六节数据字典
 * 与《level-rules》《quality-evaluation》《honor-system》规则附件。
 *
 * 设计约束：结构与存储实现无关。当前用本地 Storage，后续切云开发集合时
 * 只替换 services/repository.ts，页面与业务规则不改（PRD 待决事项 B）。
 */

/** 推荐对象：活动主题不是推荐对象，两者独立字段 */
export type Audience = 'self' | 'friend' | 'parent' | 'child' | 'partner';

export const AUDIENCE_LABELS: Record<Audience, string> = {
  self: '自己',
  friend: '朋友',
  parent: '爸妈',
  child: '孩子',
  partner: '爱人',
};

/** 用户成长境界（永久保留，不降级） */
export type Realm = '炼气' | '金丹' | '大乘' | '仙人';

export type Skin = 'classic' | 'oriental' | 'minimal';

export const SKIN_LABELS: Record<Skin, string> = {
  classic: '典雅荣誉风',
  oriental: '东方修仙风',
  minimal: '现代极简风',
};

/** 有效性与质量分离：短理由 ≠ 无效，不设字数门槛（已确认 R14） */
export type ValidityStatus = 'valid' | 'needs_revision' | 'invalid' | 'manual_review';

export type QualityGrade = '不合格' | '合格' | '良好' | '优秀';

export type HonorCategory = 'realm' | 'professional' | 'event' | 'milestone';

export type HonorDisplayStatus = 'achieved' | 'unachieved' | 'pending_open';

export type ActivityStatus = 'draft' | 'scheduled' | 'published' | 'paused' | 'ended';

/** 五维度评审 */
export type DimensionKey = 'motivation' | 'understanding' | 'audienceFit' | 'value' | 'expression';

export interface UserProfile {
  nickName: string;
  avatarUrl: string;
  joinedAt: number;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  /** Optional for legacy records; required when confirming a new edition. */
  press?: string;
  year?: string;
  isbn?: string;
  coverSource?: 'upload' | 'screenshot_crop';
  reason: string;
  /** 招牌字段：读完可以问自己的问题，选填 */
  question: string;
  /** 书的深度标签（不是用户境界，界面文案需区分） */
  realm: string;
  audience: Audience;
  topic: string;
  coverPath: string;
  ownerName: string;
  createdAt: number;
  validityStatus: ValidityStatus;
  /** 来自活动入口时携带，常驻荐书为空。活动与常驻荐书同表 */
  activityId?: string;
}

export interface Review {
  id: string;
  recommendationId: string;
  validityStatus: ValidityStatus;
  totalScore: number;
  dimensionScores: Record<DimensionKey, number>;
  evaluationReason: string;
  improvementSuggestions: string[];
  questionQualityScore: number;
  /** 每条评分带版本号，AI 评审就绪后可整体替换评审器而历史不失效 */
  reviewVersion: string;
  humanReviewRequired: boolean;
  createdAt: number;
}

export interface Honor {
  id: string;
  name: string;
  category: HonorCategory;
  conditionText: string;
  achievedAt: number;
  evidence: string;
  ruleVersion: string;
  displayStatus: HonorDisplayStatus;
  level?: number;
}

export interface HonorHistory {
  id: string;
  beforeRealm: Realm | null;
  afterRealm: Realm;
  effectiveCount: number;
  qualityStats: {
    goodCount: number;
    excellentCount: number;
    averageScore: number;
  };
  audienceCoverage: Audience[];
  ruleVersion: string;
  promotedAt: number;
  /** 晋升依据快照，不可被普通运营操作修改 */
  snapshot: Record<string, unknown>;
}

export interface Activity {
  id: string;
  name: string;
  topic: string;
  title: string;
  description: string;
  coverPath: string;
  startAt: number;
  endAt: number;
  homepageEnabled: boolean;
  status: ActivityStatus;
  recommendationCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface AppState {
  profile: UserProfile;
  books: Book[];
  reviews: Review[];
  honors: Honor[];
  honorHistory: HonorHistory[];
  /** 用户选中的展示荣誉 id，分享图默认境界 + 1 枚自选 */
  honorPicks: string[];
  skin: Skin;
  activities: Activity[];
}

/** Local-only screenshot geometry. Neither pixels nor the original file path enter AppState. */
export interface CropRect { x: number; y: number; w: number; h: number }
export interface OcrBlock { text: string; bbox: { x0: number; y0: number; x1: number; y1: number }; confidence?: number }
