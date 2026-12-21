/**
 * 小程序码云函数
 * 使用 wxacode.getUnlimited（不限制生成数量），scene 最大 32 个可见字符。
 * 生成的码上传到云存储，返回 fileID；失败返回结构化错误，客户端降级为文字标识。
 *
 * 依赖 config.json 声明 permissions.openapi: ["wxacode.getUnlimited"]，
 * 且 cloud.uploadFile 参数必须使用 fileContent（而非 cloudContent）。
 */
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

function safeScene(input) {
  return String(input || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32)
}

async function generateCode(scene, envVersion) {
  return cloud.openapi.wxacode.getUnlimited({
    scene,
    page: 'pages/index/index',
    checkPath: false,
    envVersion,
    width: 280,
    autoColor: false,
    lineColor: { r: 43, g: 42, b: 38 },
  })
}

exports.main = async (event) => {
  const evt = event || {}
  const scene = safeScene(evt.scene)
  if (!scene) return { ok: false, message: 'scene 缺失或非法' }

  const requestedEnv = evt.envVersion || 'release'

  try {
    let res
    try {
      res = await generateCode(scene, requestedEnv)
    } catch (firstErr) {
      // 小程序尚未发布正式版时，release 会失败；自动回退到 develop 便于预览验证
      if (requestedEnv === 'release') {
        console.warn('[qrcode] release 失败，回退 develop:', firstErr && firstErr.message)
        res = await generateCode(scene, 'develop')
      } else {
        throw firstErr
      }
    }

    const buffer = res && res.buffer
    if (!buffer) return { ok: false, message: '接口未返回图片数据' }

    const cloudPath = `qrcodes/${scene}_${Date.now()}.png`
    const upload = await cloud.uploadFile({ cloudPath, fileContent: buffer })
    return { ok: true, fileID: upload.fileID, scene }
  } catch (err) {
    console.error('[qrcode] 生成失败:', err)
    return { ok: false, errCode: err && err.errCode, message: (err && err.message) || String(err) }
  }
}
