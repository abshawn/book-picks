/**
 * 小程序码云函数
 * 使用 wxacode.getUnlimited（不限制生成数量），scene 最大 32 个可见字符。
 * 生成的码上传到云存储，返回 fileID；失败返回结构化错误，客户端降级为文字标识。
 */
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

function safeScene(input) {
  return String(input || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32)
}

exports.main = async (event) => {
  const evt = event || {}
  const scene = safeScene(evt.scene)
  if (!scene) return { ok: false, message: 'scene 缺失或非法' }

  try {
    const res = await cloud.openapi.wxacode.getUnlimited({
      scene,
      page: 'pages/index/index',
      checkPath: false,
      width: 280,
      autoColor: false,
      lineColor: { r: 43, g: 42, b: 38 },
    })

    const buffer = res && res.buffer
    if (!buffer) return { ok: false, message: '接口未返回图片数据' }

    const cloudPath = `qrcodes/${scene}_${Date.now()}.png`
    const upload = await cloud.uploadFile({ cloudPath, cloudContent: buffer })
    return { ok: true, fileID: upload.fileID, scene }
  } catch (err) {
    return { ok: false, message: (err && err.message) || String(err) }
  }
}
