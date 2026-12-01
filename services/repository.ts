/**
 * 数据仓储 · 本地 Storage 实现
 *
 * 页面只依赖 Repository 接口。云开发集合接入时新增 CloudRepository 并替换
 * 导出的 repo 实例即可，业务规则与页面无需改动（PRD 待决事项 B）。
 * 写入失败时保留内存态（PRD 第七节），不因存储异常让主流程崩溃。
 */

import {
  AppState,
  Activity,
  Book,
  Honor,
  HonorHistory,
  Review,
  Skin,
} from '../models/types';

const STORAGE_KEY = 'bookpick.state.v1';

export interface Repository {
  getState(): AppState;
  saveState(state: AppState): void;
  addBook(book: Book): void;
  addReview(review: Review): void;
  addHonor(honor: Honor): void;
  addHonorHistory(record: HonorHistory): void;
  addActivity(activity: Activity): void;
  updateActivity(activity: Activity): void;
  setProfileNick(nickName: string, avatarUrl: string): void;
  setSkin(skin: Skin): void;
  setHonorPicks(ids: string[]): void;
  /** 仅供开发自检，不暴露给用户入口 */
  reset(): void;
}

export function createEmptyState(): AppState {
  return {
    profile: { nickName: '', avatarUrl: '', joinedAt: Date.now() },
    books: [],
    reviews: [],
    honors: [],
    honorHistory: [],
    honorPicks: [],
    skin: 'classic',
    activities: [],
  };
}

function isState(value: unknown): value is AppState {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<AppState>;
  return Array.isArray(v.books) && Array.isArray(v.reviews) && Array.isArray(v.honors);
}

class LocalRepository implements Repository {
  private fallback: AppState | null = null;

  getState(): AppState {
    try {
      const raw = wx.getStorageSync(STORAGE_KEY);
      if (isState(raw)) return raw;
    } catch (err) {
      // 读取失败：退回内存态，保证主流程可用
    }
    if (!this.fallback) this.fallback = createEmptyState();
    return this.fallback;
  }

  saveState(state: AppState): void {
    this.fallback = state;
    try {
      wx.setStorageSync(STORAGE_KEY, state);
    } catch (err) {
      // 写入失败：保留内存态，由调用方决定是否提示用户
    }
  }

  addBook(book: Book): void {
    const state = this.getState();
    state.books.unshift(book);
    this.saveState(state);
  }

  addReview(review: Review): void {
    const state = this.getState();
    state.reviews.unshift(review);
    this.saveState(state);
  }

  addHonor(honor: Honor): void {
    const state = this.getState();
    state.honors.unshift(honor);
    this.saveState(state);
  }

  addHonorHistory(record: HonorHistory): void {
    const state = this.getState();
    state.honorHistory.unshift(record);
    this.saveState(state);
  }

  addActivity(activity: Activity): void {
    const state = this.getState();
    state.activities.unshift(activity);
    this.saveState(state);
  }

  updateActivity(activity: Activity): void {
    const state = this.getState();
    const index = state.activities.findIndex((item) => item.id === activity.id);
    if (index >= 0) {
      state.activities[index] = activity;
      this.saveState(state);
    }
  }

  setProfileNick(nickName: string, avatarUrl: string): void {
    const state = this.getState();
    state.profile.nickName = nickName;
    state.profile.avatarUrl = avatarUrl;
    this.saveState(state);
  }

  setSkin(skin: Skin): void {
    const state = this.getState();
    state.skin = skin;
    this.saveState(state);
  }

  setHonorPicks(ids: string[]): void {
    const state = this.getState();
    state.honorPicks = ids;
    this.saveState(state);
  }

  reset(): void {
    this.fallback = createEmptyState();
    try {
      wx.removeStorageSync(STORAGE_KEY);
    } catch (err) {
      // 忽略：内存态已重置
    }
  }
}

export const repo: Repository = new LocalRepository();
