/**
 * 云同步客户端 · 云数据库 user_state 镜像
 *
 * 设计约束：
 *  - 页面读的是本地 Storage（同步接口不变），云端作为异步持久化镜像
 *  - 拉取后按 updatedAt 合并；相等时本地优先，避免新设备覆盖当前设备
 *  - 任何云端失败都只写 lastError，不阻断主流程（离线可用）
 */
import { AppState } from '../models/types'

const META_KEY = 'bookpick.sync.v1'

export interface SyncMeta {
  /** 本地最后一次变更时间（与云端文档 updatedAt 比较） */
  updatedAt: number
  lastSyncAt: number
  lastError: string
  enabled: boolean
  explicitConsent?: boolean
}

export function defaultSyncMeta(): SyncMeta {
  return { updatedAt: 0, lastSyncAt: 0, lastError: '', enabled: false, explicitConsent:false }
}

export function readSyncMeta(): SyncMeta {
  try {
    const raw = wx.getStorageSync(META_KEY)
    if (raw && typeof raw.updatedAt === 'number') {
      const meta=Object.assign(defaultSyncMeta(), raw) as SyncMeta;
      // Previous versions enabled sync by default; this is not explicit consent.
      return {...meta,enabled:meta.explicitConsent===true && meta.enabled===true}
    }
  } catch (err) {
    // 读取失败用默认值
  }
  return defaultSyncMeta()
}

export function writeSyncMeta(meta: SyncMeta): void {
  try {
    wx.setStorageSync(META_KEY, meta)
  } catch (err) {
    // 忽略：同步元数据不重要
  }
}

/**
 * 合并策略（纯函数，便于单测）：
 *  - 云端无数据 -> 用本地
 *  - 本地无数据 -> 用云端
 *  - 两边都有 -> 取 updatedAt 更大者；相等时本地优先
 */
export function mergeStates(
  local: AppState | null,
  remote: AppState | null,
  localUpdatedAt: number,
  remoteUpdatedAt: number,
): { state: AppState | null; source: 'local' | 'remote' } {
  if (!remote) return { state: local, source: 'local' }
  if (!local) return { state: remote, source: 'remote' }
  if (remoteUpdatedAt > localUpdatedAt) return { state: remote, source: 'remote' }
  return { state: local, source: 'local' }
}

export interface CloudResult {
  ok: boolean
  state?: AppState | null
  updatedAt?: number
  message?: string
}

export function cloudAvailable(): boolean {
  return typeof wx !== 'undefined' && !!wx.cloud
}

export async function pullState(): Promise<CloudResult> {
  if (!cloudAvailable()) return { ok: false, message: '云开发不可用' }
  try {
    const res: any = await wx.cloud.callFunction({
      name: 'stateSync',
      data: { action: 'get' },
    });
    const result = (res && res.result) || {};
    if (!result.ok) return { ok: false, message: result.message || '云端拉取失败' };
    return { ok: true, state: result.state || null, updatedAt: result.updatedAt || 0 };
  } catch (err: any) {
    return { ok: false, message: (err && err.message) || String(err) };
  }
}

export async function pushState(state: AppState, updatedAt: number): Promise<CloudResult> {
  if (!cloudAvailable()) return { ok: false, message: '云开发不可用' }
  try {
    const res: any = await wx.cloud.callFunction({
      name: 'stateSync',
      data: { action: 'put', state, updatedAt },
    });
    const result = (res && res.result) || {};
    if (!result.ok) return { ok: false, message: result.message || '云端写入失败' };
    return { ok: true, updatedAt: result.updatedAt };
  } catch (err: any) {
    return { ok: false, message: (err && err.message) || String(err) };
  }
}
