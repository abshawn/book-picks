/**
 * 用户状态云同步函数
 *
 * 集合：user_state（每个 openid 一条文档，docId = state_<openid>）
 * action:
 *   get  -> { ok, state, updatedAt }  文档不存在返回 state:null，不报错
 *   put  -> { ok, updatedAt }         集合不存在时自动创建后重试一次
 *
 * 安全：只按调用者 OPENID 读写自己的文档，不接受传入的 openid。
 * 降级：任何异常都返回结构化错误，客户端保留本地 Storage 并继续可用。
 */
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const COLLECTION = 'user_state'
const db = cloud.database()

function docIdOf(openid) {
  return `state_${openid}`
}

function isMissingCollection(err) {
  const code = err && err.code
  const msg = (err && err.message) || ''
  return code === -502005 || /collection.*not exist|not exist.*collection/i.test(msg)
}

async function readState(openid) {
  try {
    const res = await db.collection(COLLECTION).doc(docIdOf(openid)).get()
    const data = res.data || {}
    return {
      ok: true,
      state: data.state || null,
      updatedAt: data.updatedAt || 0,
    }
  } catch (err) {
    if (isMissingCollection(err) || (err && err.code === -502000)) {
      return { ok: true, state: null, updatedAt: 0 }
    }
    return { ok: false, message: (err && err.message) || String(err), state: null, updatedAt: 0 }
  }
}

async function writeState(openid, state, clientUpdatedAt) {
  if (!state || typeof state !== 'object') {
    return { ok: false, message: 'state 缺失或格式错误' }
  }
  const updatedAt = Math.max(Date.now(), Number(clientUpdatedAt) || 0)
  const payload = {
    openid,
    state,
    updatedAt,
    syncedAt: Date.now(),
  }
  const docId = docIdOf(openid)

  try {
    await db.collection(COLLECTION).doc(docId).set({ data: payload })
    return { ok: true, updatedAt }
  } catch (err) {
    if (isMissingCollection(err)) {
      try {
        await db.createCollection(COLLECTION)
        await db.collection(COLLECTION).doc(docId).set({ data: payload })
        return { ok: true, updatedAt }
      } catch (retryErr) {
        return { ok: false, message: (retryErr && retryErr.message) || String(retryErr) }
      }
    }
    return { ok: false, message: (err && err.message) || String(err) }
  }
}

exports.main = async (event) => {
  const eventObj = event || {}
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID || ''

  if (!openid) {
    return { ok: false, message: '无法获取调用者身份' }
  }

  switch (eventObj.action) {
    case 'get':
      return readState(openid)
    case 'put':
      return writeState(openid, eventObj.state, eventObj.updatedAt)
    default:
      return { ok: false, message: `未知 action: ${eventObj.action || ''}` }
  }
}
