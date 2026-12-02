/**
 * 活动状态定时翻转云函数（每 5 分钟）
 *
 * 数据源：user_state 集合（与 stateSync 同源，避免双写不一致）。
 * 规则：直接 require 前端编译产物 activity-rules.js，保证调度与展示规则同源。
 * 展示层不依赖调度是否准时：即使定时器延迟，isVisible 仍按时间正确展示。
 *
 * 事件可选 now（仅手动触发时用于模拟），定时触发使用真实 Date.now()。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const rules = require('./activity-rules.js')
const db = cloud.database()
const STATE_COLLECTION = 'user_state'
const LOG_COLLECTION = 'cron_logs'

function missingCollection(err) {
  return (
    (err && err.code === -502005) ||
    /collection.*not exist|not exist.*collection/i.test((err && err.message) || '')
  )
}

exports.main = async (event) => {
  const evt = event || {}
  const now = Number(evt.now) || Date.now()
  let docs = []

  try {
    const res = await db.collection(STATE_COLLECTION).limit(100).get()
    docs = res.data || []
  } catch (err) {
    if (missingCollection(err)) {
      return { ok: true, scanned: 0, changed: 0, logs: ['状态集合尚未创建，等待首次同步'] }
    }
    return { ok: false, message: (err && err.message) || String(err) }
  }

  const allLogs = []
  let changedCount = 0

  for (const doc of docs) {
    const state = doc.state
    if (!state || !Array.isArray(state.activities)) continue

    const result = rules.runCron(state.activities, now)
    if (!result.changed.length) continue

    const activities = state.activities.map((a) => {
      const hit = result.changed.find((c) => c.id === a.id)
      return hit || a
    })

    try {
      await db.collection(STATE_COLLECTION).doc(doc._id).update({
        data: {
          state: { ...state, activities },
          updatedAt: Math.max(now, doc.updatedAt || 0),
          cronAt: now,
        },
      })
      changedCount += result.changed.length
      allLogs.push(...result.logs)
    } catch (err) {
      allLogs.push(`[cron] 写入失败 ${doc._id}: ${(err && err.message) || err}`)
    }
  }

  if (allLogs.length) {
    try {
      await db.collection(LOG_COLLECTION).add({
        data: { at: now, logs: allLogs, changed: changedCount },
      })
    } catch (err) {
      try {
        await db.createCollection(LOG_COLLECTION)
        await db.collection(LOG_COLLECTION).add({
          data: { at: now, logs: allLogs, changed: changedCount },
        })
      } catch (retryErr) {
        // 日志写入失败不影响主流程
      }
    }
  }

  return { ok: true, scanned: docs.length, changed: changedCount, logs: allLogs }
}
