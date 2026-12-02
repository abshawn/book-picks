/**
 * AI 返回解析与归一化（纯函数，可在本地单测）
 * 只输出参考分，不写入正式评审记录。
 */
const DIMS = ['motivation', 'understanding', 'audienceFit', 'value', 'expression']

function extractJson(text) {
  if (!text) return null
  let source = String(text).trim()
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(source)
  if (fenced) source = fenced[1].trim()
  const start = source.indexOf('{')
  const end = source.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(source.slice(start, end + 1))
  } catch (err) {
    return null
  }
}

function clampInt(value, min, max, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.max(min, Math.min(max, Math.round(number)))
}

function normalize(obj) {
  if (!obj || typeof obj !== 'object') return null
  const rawDims = obj.dimensionScores || {}
  const dimensionScores = {}
  DIMS.forEach((key) => {
    dimensionScores[key] = clampInt(rawDims[key], 0, 20, 0)
  })
  const fallbackTotal = DIMS.reduce((sum, key) => sum + dimensionScores[key], 0)
  const totalScore = clampInt(obj.totalScore, 0, 100, fallbackTotal)
  const allowedStatus = ['valid', 'needs_revision', 'invalid', 'manual_review']
  const validityStatus = allowedStatus.indexOf(obj.validityStatus) >= 0
    ? obj.validityStatus
    : 'manual_review'
  const suggestions = Array.isArray(obj.improvementSuggestions)
    ? obj.improvementSuggestions.filter((s) => typeof s === 'string').slice(0, 5)
    : []

  return {
    validityStatus,
    totalScore,
    dimensionScores,
    evaluationReason: typeof obj.evaluationReason === 'string'
      ? obj.evaluationReason.slice(0, 500)
      : '',
    improvementSuggestions: suggestions,
    questionQualityScore: clampInt(obj.questionQualityScore, 0, 100, 0),
    reviewVersion: 'ai-hunyuan-v0.1',
    humanReviewRequired: validityStatus === 'manual_review',
  }
}

module.exports = { DIMS, extractJson, normalize }
