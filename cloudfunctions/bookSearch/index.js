/**
 * 图书搜索云函数 —— 服务端代理豆瓣图书建议接口。
 *
 * 为什么放云函数：小程序端有 request 合法域名白名单，且豆瓣不允许小程序直连；
 * 云函数在服务端运行，不受域名白名单限制。
 *
 * 数据源：https://book.douban.com/j/subject_suggest?q=<关键词>
 * 返回字段：title / author_name / year / pic / url / id
 * 封面图豆瓣有反爬（直连 418），故不下发 pic，由客户端用本地色块兜底。
 *
 * 失败时返回 ok:false + code，客户端降级到本地书库，保证始终可用。
 */
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const https = require('https')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
const PALETTE = ['#7E3A34', '#27566B', '#5C4E79', '#3E6B5B', '#8A6C3C', '#4A6178', '#6B4A5E', '#2F5D62']

function fetchSuggest(keyword) {
  return new Promise((resolve, reject) => {
    const url = 'https://book.douban.com/j/subject_suggest?q=' + encodeURIComponent(keyword)
    const req = https.get(url, { headers: { 'User-Agent': UA, 'Referer': 'https://book.douban.com/' } }, (res) => {
      let data = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => { data += chunk })
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode))
        try { resolve(JSON.parse(data)) } catch (e) { reject(new Error('JSON parse failed')) }
      })
    })
    req.setTimeout(8000, () => req.destroy(new Error('timeout')))
    req.on('error', reject)
  })
}

function parseSubtitleYear(raw) {
  const m = String(raw || '').match(/\b(19|20)\d{2}\b/)
  return m ? m[0] : ''
}

function normalize(list) {
  if (!Array.isArray(list)) return []
  return list.filter((x) => x && x.title).slice(0, 20).map((x, i) => {
    const title = String(x.title || '').trim()
    const year = x.year ? String(x.year) : parseSubtitleYear(x.sub_title)
    return {
      title,
      author: x.author_name ? String(x.author_name).trim() : '',
      press: '', // suggest 接口不含出版社，留空由用户补充（设计稿允许出版信息留空）
      year,
      desc: '',
      color: PALETTE[i % PALETTE.length],
      complete: false, // 出版社缺失 → 走「先补信息」流程，符合设计稿
      source: 'douban',
      doubanId: x.id ? String(x.id) : '',
    }
  })
}

// 导出纯函数供本地单测（云函数运行时忽略）
exports._normalize = normalize

exports.main = async (event) => {
  const evt = event || {}
  const keyword = String(evt.keyword || '').trim()
  if (!keyword) return { ok: false, code: 'BAD_INPUT', message: '缺少搜索关键词' }

  try {
    const raw = await fetchSuggest(keyword)
    const books = normalize(raw)
    return { ok: true, books, source: 'douban', keyword }
  } catch (err) {
    return {
      ok: false,
      code: 'UPSTREAM_ERROR',
      message: (err && err.message) || String(err),
      books: [],
    }
  }
}
