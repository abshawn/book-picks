#!/usr/bin/env node
/**
 * 把 aiReview 云函数的影子调用结果整理成 ai-eval.js 需要的格式。
 *
 * 用法：
 *   1) 收集影子结果：在小程序真机/模拟器对 tests/ai-fixtures.json 的每个
 *      book 调用 aiReview 云函数，把返回逐条存成 rows.json：
 *      [{ "id": "f01", "review": { validityStatus, totalScore, questionQualityScore, ... } }, ...]
 *   2) 生成本工具可读文件：
 *      node tests/export-ai-results.js rows.json -o tests/ai-results.json
 *   3) 跑对比报告：
 *      node tests/ai-eval.js --ai tests/ai-results.json
 *
 * 重要：本工具 NEVER 修改 AI_REVIEW_VERIFIED。正式授予须人工审阅样本后手动开启。
 */
const fs = require('fs')
const path = require('path')

const [, , input, ...rest] = process.argv
const oi = rest.indexOf('-o')
const output = oi >= 0 ? rest[oi + 1] : path.join(__dirname, 'ai-results.json')

if (!input || !fs.existsSync(input)) {
  console.error(`用法: node tests/export-ai-results.js <rows.json> [-o <out.json>]`)
  console.error(`输入文件不存在: ${input || '(未指定)'}`)
  process.exit(2)
}

const rows = JSON.parse(fs.readFileSync(input, 'utf8'))
if (!Array.isArray(rows)) {
  console.error('输入必须是数组 [{id, review}, ...]')
  process.exit(2)
}

const fixtures = require('./ai-fixtures.json')
const expectedIds = new Set(fixtures.map((f) => f.id))
const map = {}
let skipped = 0
for (const row of rows) {
  if (!row || !expectedIds.has(row.id)) { skipped += 1; continue }
  if (!row.review) { skipped += 1; continue }
  map[row.id] = {
    validityStatus: row.review.validityStatus,
    totalScore: Number(row.review.totalScore) || 0,
    questionQualityScore: Number(row.review.questionQualityScore) || 0,
    dimensionScores: row.review.dimensionScores || {},
    evaluationReason: row.review.evaluationReason || '',
  }
}

fs.writeFileSync(output, JSON.stringify(map, null, 2), 'utf8')
console.log(`导出 ${Object.keys(map).length} 条影子结果 -> ${output}`)
if (skipped) console.log(`跳过 ${skipped} 条（id 不匹配或无 review）`)
console.log('提示：ai-eval.js 一致率 ≥85% 后仍需人工审阅，且须手动修改 constants/rules.ts 的 AI_REVIEW_VERIFIED 才会正式授予。')
