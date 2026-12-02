/**
 * 数据仓储 · 本地 Storage + 云端镜像（混合实现）
 *
 * 页面只依赖 Repository 接口，读操作同步返回本地缓存（离线可用），
 * 写操作落地本地后异步镜像到云数据库 user_state（stateSync 云函数）。
 * 云端失败只记录 lastError，不阻断主流程（PRD 第七节）。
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
import {
  SyncMeta,
  mergeStates,
  pullState,
  pushState,
  readSyncMeta,
  writeSyncMeta,
} from './cloudSync';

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
  /** 手动同步：拉取云端并与本地合并，返回同步状态 */
  syncNow(): Promise<SyncMeta>;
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

/** 合并写：1 秒内的多次保存只推一次云端，避免连续 add 触发多次云函数 */
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPush: { state: AppState; updatedAt: number } | null = null;

function scheduleCloudPush(state: AppState): void {
  const meta = readSyncMeta();
  if (!meta.enabled) return;
  const updatedAt = Date.now();
  writeSyncMeta({ ...meta, updatedAt });
  pendingPush = { state, updatedAt };
  if (pushTimer) return;

  pushTimer = setTimeout(async () => {
    pushTimer = null;
    const task = pendingPush;
    pendingPush = null;
    if (!task) return;
    const result = await pushState(task.state, task.updatedAt);
    const current = readSyncMeta();
    writeSyncMeta({
      ...current,
      lastSyncAt: result.ok ? Date.now() : current.lastSyncAt,
      lastError: result.ok ? '' : result.message || '云端同步失败',
    });
  }, 1000);
}

class HybridRepository implements Repository {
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
      // 写入失败：保留内存态
    }
    scheduleCloudPush(state);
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

  async syncNow(): Promise<SyncMeta> {
    const local = this.getState();
    const meta = readSyncMeta();
    const pulled = await pullState();

    if (!pulled.ok) {
      writeSyncMeta({ ...meta, lastError: pulled.message || '云端拉取失败' });
      return readSyncMeta();
    }

    const merged = mergeStates(
      local,
      pulled.state || null,
      meta.updatedAt,
      pulled.updatedAt || 0,
    );

    if (merged.source === 'remote' && merged.state) {
      this.fallback = merged.state;
      try {
        wx.setStorageSync(STORAGE_KEY, merged.state);
      } catch (err) {
        // 内存态已更新
      }
      writeSyncMeta({
        ...readSyncMeta(),
        lastSyncAt: Date.now(),
        lastError: '',
      });
    } else {
      const pushed = await pushState(local, meta.updatedAt);
      writeSyncMeta({
        ...readSyncMeta(),
        lastSyncAt: pushed.ok ? Date.now() : 0,
        lastError: pushed.ok ? '' : pushed.message || '云端写入失败',
      });
    }
    return readSyncMeta();
  }

  reset(): void {
    this.fallback = createEmptyState();
    try {
      wx.removeStorageSync(STORAGE_KEY);
    } catch (err) {
      // 内存态已重置
    }
    writeSyncMeta({ ...readSyncMeta(), updatedAt: Date.now() });
  }
}

export const repo: Repository = new HybridRepository();
