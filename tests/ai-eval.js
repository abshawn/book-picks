/**
 * AI 评审测试集对比报告
 *
 * 用法：
 *   node tests/ai-eval.js
 *   node tests/ai-eval.js --ai tests/ai-results.json
 *
 * 规则基线一定参与评估；AI 结果可选（从云函数影子调用导出）。
 * 本脚本 NEVER 自动修改 AI_REVIEW_VERIFIED：正式授予必须人工确认。
 */
const fs = require('fs')
const path = require('path')
const reviewer = require('../services/reviewer.js')
const aiParse = require('../cloudfunctions/aiReview/parse.js')
const rules = require('../constants/rules.js')

const fixtures = require('./ai-fixtures.json')

function loadAiResults() {
  const index = process.argv.indexOf('--ai')
  if (index < 0) return null
  const file = process.argv[index + 1]
  if (!file || !fs.existsSync(file)) {
    console.error(`AI 结果文件不存在: ${file}`)
    process.exit(2)
  }
  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (Array.isArray(data)) {
    const map = {}
    data.forEach((item) => { map[item.id] = item })
    return map
  }
  return data
}

function check(expected, got) {
  if (!got) return { ok: false, detail: '无评审记录' }
  const problems = []
  if (expected.validityStatus && got.validity !== expected.validityStatus) {
    problems.push(`有效性 ${got.validity} != ${expected.validityStatus}`)
  }
  if (expected.minTotal && got.total < expected.minTotal) {
    problems.push(`总分 ${got.total} < ${expected.minTotal}`)
  }
  if (expected.questionPass === true && !got.questionPass) problems.push('提问未达合格线')
  if (expected.questionPass === false && got.questionPass) problems.push('机械提问被误判为合格')
  return { ok: problems.length === 0, detail: problems.join('; ') }
}

const aiResults = loadAiResults()
let rulePass = 0
let aiPass = 0
let aiCount = 0

console.log('\n=== AI 评审测试集对比报告 ===')
console.log(`样本数: ${fixtures.length} | 规则版本: ${rules.REVIEW_VERSION} | AI 正式授予: ${rules.AI_REVIEW_VERIFIED ? '已开启' : '未开启'}\n`)
console.log('ID    业务期望                  规则基线                  AI 参考')
console.log('----------------------------------------------------------------------------')

fixtures.forEach((fixture) => {
  const result = reviewer.reviewBook(fixture.book, fixture.existingReasons || [])
  const ruleGot = {
    validity: result.validity.status,
    total: result.review ? result.review.totalScore : 0,
    questionPass: result.questionScore >= reviewer.QUESTION_PASS_SCORE,
  }
  const ruleCheck = check(fixture.expected, ruleGot)
  if (ruleCheck.ok) rulePass += 1

  let aiText = '-'
  if (aiResults && aiResults[fixture.id]) {
    const raw = aiResults[fixture.id]
    const normalized = aiParse.normalize(raw.review || raw) || raw
    const aiGot = {
      validity: normalized.validityStatus || '',
      total: Number(normalized.totalScore) || 0,
      questionPass: (Number(normalized.questionQualityScore) || 0) >= reviewer.QUESTION_PASS_SCORE,
    }
    const aiCheck = check(fixture.expected, aiGot)
    if (aiCheck.ok) aiPass += 1
    aiCount += 1
    aiText = `${aiGot.validity}/${aiGot.total}/${aiGot.questionPass ? 'PASS' : 'FAIL'}`
    if (!aiCheck.ok) aiText += ` (${aiCheck.detail})`
  }

  const expectedText = `${fixture.expected.validityStatus || '-'}/${fixture.expected.minTotal || '-'}/${fixture.expected.questionPass === undefined ? '-' : (fixture.expected.questionPass ? 'PASS' : 'FAIL')}`
  console.log(
    `${fixture.id}  ${expectedText.padEnd(24)}  ${`${ruleGot.validity}/${ruleGot.total}/${ruleGot.questionPass ? 'PASS' : 'FAIL'}`.padEnd(24)}  ${aiText}`,
  )
})

const ruleRate = rulePass / fixtures.length
console.log(`\n规则基线一致率: ${rulePass}/${fixtures.length} = ${(ruleRate * 100).toFixed(1)}%`)

if (aiResults) {
  const aiRate = aiCount ? aiPass / aiCount : 0
  console.log(`AI 参考一致率: ${aiPass}/${aiCount} = ${(aiRate * 100).toFixed(1)}%`)
  if (aiRate >= 0.85) {
    console.log('结论: AI 影子验证达标。仍需人工审阅样本并显式修改 AI_REVIEW_VERIFIED 才可正式授予。')
  } else {
    console.log('结论: AI 未达 85% 门槛，保持规则基线为唯一正式评审。')
  }
} else {
  console.log('提示: 未传 --ai，仅评估规则基线。AI 结果可从云函数影子调用导出后重跑。')
}

// 解析层自检：云函数返回的 JSON 文本必须能归一化
const sample = aiParse.normalize(aiParse.extractJson('```json\n{"totalScore":88,"dimensionScores":{"motivation":20},"validityStatus":"valid","questionQualityScore":90}\n```'))
if (!sample || sample.totalScore !== 88 || sample.dimensionScores.motivation !== 20) {
  console.error('FAIL: AI 返回解析/归一化自检未通过')
  process.exit(1)
}
console.log('AI 解析层自检: PASS')

process.exit(ruleRate < 0.8 ? 1 : 0)
