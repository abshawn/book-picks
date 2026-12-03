/**
 * 图书搜索客户端：云函数实时搜（豆瓣）→ 失败降级本地书库。
 * 纯函数 merge/normalize 便于单测；云开发不可用时静默降级，主流程不中断。
 */
import { CatalogBook, searchBooks, featuredBooks } from '../constants/bookCatalog'

export interface SearchOutcome {
  books: CatalogBook[]
  source: 'online' | 'local'
  tip: string
}

/** 归一化云函数返回，防御字段缺失/类型错误 */
export function normalizeRemoteBooks(list: any): CatalogBook[] {
  if (!Array.isArray(list)) return []
  const palette = ['#7E3A34', '#27566B', '#5C4E79', '#3E6B5B', '#8A6C3C', '#4A6178', '#6B4A5E', '#2F5D62']
  return list.filter((x) => x && typeof x.title === 'string' && x.title.trim()).slice(0, 20).map((x: any, i: number) => ({
    title: String(x.title).trim(),
    author: x.author ? String(x.author).trim() : '',
    press: x.press ? String(x.press).trim() : '',
    year: x.year ? String(x.year).trim() : '',
    desc: x.desc ? String(x.desc) : '',
    color: /^#[0-9A-Fa-f]{6}$/.test(x.color) ? x.color : palette[i % palette.length],
    complete: !!x.complete,
  }))
}

/** 查询为空时展示猜你想找 */
export function queryOrFeatured(keyword: string): SearchOutcome {
  return { books: featuredBooks(), source: 'local', tip: '' }
}

/** 云端结果为空 → 用本地书库再搜一次 */
export function mergeOutcome(keyword: string, remoteBooks: CatalogBook[], onlineOk: boolean): SearchOutcome {
  if (onlineOk && remoteBooks.length > 0) {
    return { books: remoteBooks, source: 'online', tip: '实时图书库' }
  }
  const local = searchBooks(keyword)
  if (local.length > 0) {
    return { books: local, source: 'local', tip: onlineOk ? '实时库无结果 · 显示内置书' : '离线内置书' }
  }
  return { books: [], source: onlineOk ? 'online' : 'local', tip: '' }
}

/** 实际搜索：调云函数，任何失败都降级本地 */
export async function searchBooksOnline(keyword: string): Promise<SearchOutcome> {
  const q = (keyword || '').trim()
  if (!q) return queryOrFeatured(q)

  try {
    if (typeof wx === 'undefined' || !(wx as any).cloud) {
      return mergeOutcome(q, [], false)
    }
    const res: any = await (wx as any).cloud.callFunction({
      name: 'bookSearch',
      data: { keyword: q },
    })
    const result = (res && res.result) || {}
    const remote = normalizeRemoteBooks(result.books)
    return mergeOutcome(q, remote, !!result.ok)
  } catch (err) {
    return mergeOutcome(q, [], false)
  }
}
