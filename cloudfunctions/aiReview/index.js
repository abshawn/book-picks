/**
 * 混元 AI 评审云函数（影子模式）
 *
 * 安全边界：
 *  - 密钥只从云函数环境变量读取，不下发客户端、不写入仓库
 *  - 输出为「参考分」，客户端只展示不采纳，不写入正式 review 与荣誉
 *  - 未配置密钥时返回 NOT_CONFIGURED，客户端静默降级为规则基线
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const { extractJson, normalize } = require('./parse.js')

const SYSTEM_PROMPT = [
  '你是荐书小程序的质量评审助手，只输出 JSON，不要输出解释性文字。',
  '评审口径与已确认的业务规则一致：',
  '1. 有效性与质量分离：短理由不等于无效，不设字数门槛；只要说明了具体推荐原因就判 valid。',
  '2. 五维度各 0-20 分：motivation 推荐动机、understanding 内容理解、audienceFit 对象适配度、value 推荐价值、expression 表达质量；总分 0-100。',
  '3. 提问质量 questionQualityScore 为 0-100 的整数；只有能引发对方思考、与书相关、非机械问号的问题才给高分。',
  '4. 含广告、外链、刷单等同一个人判断为 invalid。',
  '5. 输出字段：validityStatus(valid/needs_revision/invalid/manual_review)、totalScore、dimensionScores(五个键)、evaluationReason、improvementSuggestions(字符串数组)、questionQualityScore。',
].join('\n')

function buildPrompt(book) {
  return [
    '请评审下面这条荐书：',
    `书名：${book.title || ''}`,
    `作者：${book.author || ''}`,
    `推荐对象：${book.audience || ''}`,
    `推荐理由：${book.reason || ''}`,
    `留下的提问：${book.question || ''}`,
    '严格按系统提示的 JSON 结构输出。',
  ].join('\n')
}

exports.main = async (event) => {
  const evt = event || {}
  const secretId = process.env.HUNYUAN_SECRET_ID
  const secretKey = process.env.HUNYUAN_SECRET_KEY

  if (!secretId || !secretKey) {
    return {
      ok: false,
      code: 'NOT_CONFIGURED',
      message: '未配置混元密钥（HUNYUAN_SECRET_ID / HUNYUAN_SECRET_KEY）',
    }
  }

  const book = evt.book
  if (!book || !book.title || !book.reason) {
    return { ok: false, code: 'BAD_INPUT', message: '书籍数据不完整' }
  }

  try {
    const tencentcloud = require('tencentcloud-sdk-nodejs-hunyuan')
    const HunyuanClient = tencentcloud.hunyuan.v20230901.Client
    const client = new HunyuanClient({
      credential: { secretId, secretKey },
      region: 'ap-guangzhou',
      profile: { httpProfile: { endpoint: 'hunyuan.tencentcloudapi.com' } },
    })

    const response = await client.ChatCompletions({
      Model: 'hunyuan-turbo',
      Messages: [
        { Role: 'system', Content: SYSTEM_PROMPT },
        { Role: 'user', Content: buildPrompt(book) },
      ],
      Temperature: 0.2,
    })

    const choice = (response.Choices || [])[0] || {}
    const text = ((choice.Message || {}).Content) || ''
    const parsed = extractJson(text)
    const review = normalize(parsed)

    if (!review) {
      return {
        ok: false,
        code: 'PARSE_FAILED',
        message: 'AI 返回无法解析为评审结构',
        raw: String(text).slice(0, 500),
      }
    }

    return { ok: true, review, raw: String(text).slice(0, 500), model: 'hunyuan-turbo' }
  } catch (err) {
    return { ok: false, code: 'API_ERROR', message: (err && err.message) || String(err) }
  }
}
