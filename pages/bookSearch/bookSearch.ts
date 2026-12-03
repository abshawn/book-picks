import { CatalogBook, searchBooks, featuredBooks } from '../../constants/bookCatalog';

const BUILD_TAG = 'v2.1 · 12-03';

interface BookView extends CatalogBook { key: string; }

interface SearchData {
  buildTag: string;
  skinClass: string;
  keyword: string;
  results: BookView[];
  searching: boolean;
  isFeatured: boolean;
  showFix: boolean;
  fixTitle: string;
  fixAuthor: string;
  fixPress: string;
  fixError: string;
}

interface SearchMethods {
  onInput(e: any): void;
  clearKeyword(): void;
  onPick(e: any): void;
  openFix(): void;
  onFixInput(e: any): void;
  confirmFix(): void;
  closeFix(): void;
  _returnBook(book: CatalogBook): void;
  noop(): void;
}

function toViews(list: CatalogBook[]): BookView[] {
  return list.map((b, i) => ({ ...b, key: `${b.title}-${i}` }));
}

Page<SearchData, SearchMethods>({
  data: {
    buildTag: BUILD_TAG,
    skinClass: 'skin-classic',
    keyword: '',
    results: toViews(featuredBooks()),
    searching: false,
    isFeatured: true,
    showFix: false,
    fixTitle: '',
    fixAuthor: '',
    fixPress: '',
    fixError: '',
  },

  onLoad() {
    try {
      const pages = getCurrentPages();
      const prev: any = pages[pages.length - 2];
      const skin = prev && prev.data && prev.data.skinClass ? prev.data.skinClass : 'skin-classic';
      this.setData({ skinClass: skin });
    } catch (e) { /* 保留默认皮肤 */ }
  },

  onInput(e: any) {
    const keyword = (e.detail.value || '').trim();
    if (!keyword) {
      this.setData({ keyword: '', results: toViews(featuredBooks()), searching: false, isFeatured: true });
      return;
    }
    this.setData({ keyword, searching: true, isFeatured: false, results: toViews(searchBooks(keyword)) });
  },

  clearKeyword() {
    this.setData({ keyword: '', results: toViews(featuredBooks()), searching: false, isFeatured: true });
  },

  onPick(e: any) {
    const index = Number(e.currentTarget.dataset.index);
    const book = this.data.results[index];
    if (!book) return;
    if (!book.complete) {
      // 信息不全：进入补充页（书名/作者/出版社三项必填）
      this.setData({
        showFix: true,
        fixTitle: book.title,
        fixAuthor: book.author,
        fixPress: book.press || '',
        fixError: '',
      });
      return;
    }
    this._returnBook(book);
  },

  openFix() {
    this.setData({ showFix: true, fixTitle: this.data.keyword, fixAuthor: '', fixPress: '', fixError: '' });
  },

  onFixInput(e: any) {
    const field = e.currentTarget.dataset.field as string;
    this.setData({ ['fix' + field.charAt(0).toUpperCase() + field.slice(1)]: e.detail.value, fixError: '' } as any);
  },

  confirmFix() {
    const title = (this.data.fixTitle || '').trim();
    const author = (this.data.fixAuthor || '').trim();
    const press = (this.data.fixPress || '').trim();
    if (!title || !author || !press) {
      this.setData({ fixError: '书名、作者、出版社三项都要填，其余可以留空' });
      return;
    }
    this._returnBook({
      title, author, press, year: '',
      desc: '', color: '#4A6178', complete: true,
    });
  },

  closeFix() { this.setData({ showFix: false, fixError: '' }); },

  _returnBook(book: CatalogBook) {
    try {
      const pages = getCurrentPages();
      const prev: any = pages[pages.length - 2];
      if (prev && typeof prev.applyPickedBook === 'function') {
        prev.applyPickedBook({
          title: book.title,
          author: book.author,
          press: book.press,
          year: book.year,
          coverColor: book.color,
        });
      }
    } catch (e) { /* 回填失败不阻断返回 */ }
    wx.navigateBack();
  },

  noop() { /* 占位 */ },
});
