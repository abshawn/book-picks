/**
 * AI 评审客户端封装 · 影子模式
 *
 * AI 结果只用于展示对比，不写入正式 Review、不参与荣誉推导。
 * 正式启用需先通过 tests/ai-eval.js 测试集验证，并由人工修改 AI_REVIEW_VERIFIED。
 */
import { Book, Review } from '../models/types';

export interface AiCallResult {
  ok: boolean;
  code?: string;
  message?: string;
  review?: Review;
}

export async function requestAiReview(book: Book): Promise<AiCallResult> {
  if (typeof wx === 'undefined' || !wx.cloud) {
    return { ok: false, code: 'NO_CLOUD', message: '云开发不可用' };
  }
  try {
    const res: any = await wx.cloud.callFunction({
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
    return { ok: true, review: result.review as Review };
  } catch (err: any) {
    return {
      ok: false,
      code: 'CALL_FAILED',
      message: (err && err.message) || String(err),
    };
  }
}

export function gradeOf(score: number): string {
  if (score >= 85) return '优秀';
  if (score >= 70) return '良好';
  if (score >= 60) return '合格';
  return '不合格';
}

export interface ShadowCompare {
  ruleTotal: number;
  aiTotal: number;
  delta: number;
  sameGrade: boolean;
  note: string;
}

/** 纯函数：对比规则基线与 AI 参考分，仅用于展示 */
export function shadowCompare(rule: Review, ai: Review): ShadowCompare {
  return {
    ruleTotal: rule.totalScore,
    aiTotal: ai.totalScore,
    delta: ai.totalScore - rule.totalScore,
    sameGrade: gradeOf(rule.totalScore) === gradeOf(ai.totalScore),
    note: '影子模式：AI 结果仅供参考，不写入正式评审与荣誉',
  };
}
