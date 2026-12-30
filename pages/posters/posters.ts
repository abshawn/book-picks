import { Book, Honor } from '../../models/types';
import { repo } from '../../services/repository';
import { drawPoster, pickHonor, posterHeightFor } from '../../services/poster';
import { getPosterQrLocalPath, loadQrImage, qrSceneOf } from '../../services/posterQr';
import { loadPosterCover } from '../../services/posterCover';
import { applySkinChrome } from '../../services/skin';

const TEMPLATES = [
  { id: 't7', name: '2027 好书榜', desc: '把今年最想推荐的一本书放进榜单', kind: 'rank', ribbon: '2027 榜', tag: '榜单', disabled: true },
  { id: 't1', name: '最值得读的一本书', desc: '只推一本，把理由写透', kind: 'single', ribbon: '', tag: '主推', disabled: false },
  { id: 't9', name: '荐书官榜单', desc: '以荐书官身份整理你的书单', kind: 'rank', ribbon: '荐书官榜', tag: '榜单', disabled: false },
  { id: 't2', name: '我的荐书单', desc: '汇总你已荐过的书', kind: 'list', ribbon: '', tag: '全部', disabled: false },
  { id: 't3', name: '想读清单', desc: '还没读但想读的书', kind: 'list', ribbon: '', tag: '想读', disabled: true },
  { id: 't8', name: '年度最佳清单', desc: '年度阅读精选', kind: 'rank', ribbon: '年度精选', tag: '年度', disabled: true },
  { id: 't4', name: '给朋友的荐书单', desc: '为朋友挑的几本书', kind: 'list', ribbon: '', tag: '朋友', disabled: false },
  { id: 't5', name: '给爸妈的荐书单', desc: '为父母挑的几本书', kind: 'list', ribbon: '', tag: '爸妈', disabled: false },
  { id: 't6', name: '给孩子的荐书单', desc: '为孩子挑的几本书', kind: 'list', ribbon: '', tag: '孩子', disabled: false },
  { id: 't10', name: '荐书官身份卡', desc: '展示荐书身份与自选荣誉', kind: 'identity', ribbon: '', tag: '身份', disabled: false },
];

interface PostersData {
  skinClass: string;
  skin: 'classic' | 'oriental' | 'minimal';
  templates: typeof TEMPLATES;
  templateIndex: number;
  allBooks: Book[];
  templateAvailable: boolean;
  templateMessage: string;
  ownerName: string;
  books: Array<{ id: string; title: string; author: string; audienceText: string }>;
  selectedIndex: number;
  showRealm: boolean;
  showHonor: boolean;
  realmLabel: string;
  honorLabel: string;
  professionalHonors: Array<{ id: string; name: string }>;
  honorIndex: number;
  expression: 'book' | 'question' | 'profile';
  posterPath: string;
  previewDirty: boolean;
  previewNotice: string;
  generating: boolean;
}

interface PostersMethods {
  onTemplateChange(e: any): void;
  templateAvailability(id: string, books: Book[]): { available: boolean; message: string };
  booksForTemplate(id: string): Book[];
  selectBook(e: any): void;
  toggleRealm(): void;
  toggleHonor(): void;
  generate(): void;
  saveToAlbum(): void;
  onExpressionChange(e: any): void;
  onHonorChange(e: any): void;
}

const AUDIENCE_TEXT: Record<string, string> = {
  self: '自己',
  friend: '朋友',
  parent: '爸妈',
  child: '孩子',
  partner: '爱人',
};

Page<PostersData, PostersMethods>({
  data: {
    skinClass: '',
    skin: 'classic',
    templates: TEMPLATES,
    templateIndex: 1,
    allBooks: [],
    templateAvailable: false,
    templateMessage: '还没有可分享的有效荐书。',
    ownerName: '我',
    books: [],
    selectedIndex: 0,
    showRealm: true,
    showHonor: true,
    realmLabel: '尚未起步',
    honorLabel: '',
    professionalHonors: [],
    honorIndex: -1,
    expression: 'book',
    posterPath: '',
    previewDirty: true,
    previewNotice: '选择模板与荐书后，生成同配置的分享图预览。',
    generating: false,
  },

  onShow() {
    const state = repo.getState();
    applySkinChrome(state.skin || 'classic');
    const requestedExpression = wx.getStorageSync('posterExpression');
    if (requestedExpression === 'profile' || requestedExpression === 'question' || requestedExpression === 'book') {
      this.setData({ expression: requestedExpression });
      wx.removeStorageSync('posterExpression');
    }
    const allBooks = state.books
      .filter((b) => b.validityStatus === 'valid')
      ;
    const books = allBooks.map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author,
        audienceText: AUDIENCE_TEXT[b.audience] || '朋友',
      }));
    const history = state.honorHistory[0];
    const professionalHonors = (state.honors || []).filter((h) => h.category === 'professional' && h.displayStatus === 'achieved').map((h) => ({ id: h.id, name: h.name }));
    const selectedHonorIndex = professionalHonors.findIndex((h) => (state.honorPicks || []).includes(h.id));
    const honor: Honor | null = selectedHonorIndex >= 0 ? pickHonor(state.honors, state.honorPicks) : null;
    const requestedBookId=wx.getStorageSync('posterBookId');
    const requestedIndex=allBooks.findIndex(b=>b.id===requestedBookId);
    if(requestedBookId)wx.removeStorageSync('posterBookId');
    const templateIndex=requestedIndex>=0?TEMPLATES.findIndex(t=>t.id==='t1'):this.data.templateIndex;
    const selectedId = TEMPLATES[templateIndex].id;
    const filtered = selectedId === 't4' ? allBooks.filter((b) => b.audience === 'friend') : selectedId === 't5' ? allBooks.filter((b) => b.audience === 'parent') : selectedId === 't6' ? allBooks.filter((b) => b.audience === 'child') : allBooks;
    const availability = this.templateAvailability(selectedId, filtered);
    this.setData({
      templateIndex,
      skinClass: `skin-${state.skin}`,
      skin: state.skin,
      posterPath: requestedIndex<0 && this.data.skin === state.skin ? this.data.posterPath : '',
      previewDirty: requestedIndex<0 && this.data.skin === state.skin ? this.data.previewDirty : true,
      previewNotice: this.data.skin === state.skin ? this.data.previewNotice : '皮肤已变化，重新生成以更新预览。',
      ownerName: state.profile.nickName || '我',
      allBooks,
      books: filtered.map((b) => ({ id: b.id, title: b.title, author: b.author, audienceText: AUDIENCE_TEXT[b.audience] || '朋友' })),
      templateAvailable: availability.available,
      templateMessage: availability.message,
      selectedIndex: requestedIndex>=0?requestedIndex:0,
      realmLabel: history ? history.afterRealm : '尚未起步',
      honorLabel: honor ? honor.name : '',
      professionalHonors,
      honorIndex: selectedHonorIndex,
    });
  },

  onTemplateChange(e: any) {
    const templateIndex = Number(e.currentTarget ? e.currentTarget.dataset.index : e.detail.value);
    const templateId = TEMPLATES[templateIndex] && TEMPLATES[templateIndex].id;
    const filtered = this.booksForTemplate(templateId);
    const availability = this.templateAvailability(templateId, filtered);
    this.setData({ templateIndex, books: filtered.map((b) => ({ id: b.id, title: b.title, author: b.author, audienceText: AUDIENCE_TEXT[b.audience] || '朋友' })), selectedIndex: 0, templateAvailable: availability.available, templateMessage: availability.message, posterPath: '', previewDirty: true, previewNotice: '模板已变化，重新生成以更新预览。' });
  },

  templateAvailability(id: string, books: Book[]) {
    if (id === 't3') return { available: false, message: '想读清单目前没有独立数据来源，暂不可生成。' };
    if (id === 't7') return { available: false, message: '2027 年尚无对应的真实荐书数据，暂不可生成榜单。' };
    if (id === 't8') return { available: false, message: '年度统计周期、筛选规则和数据来源尚未确认，暂不可生成榜单。' };
    if (!books.length) return { available: false, message: '这个模板暂无对应的有效荐书记录。' };
    return { available: true, message: id === 't2' ? `将使用 ${books.length} 条真实有效荐书。` : '内容来自真实有效荐书记录。' };
  },

  booksForTemplate(id: string): Book[] {
    if (id === 't4') return this.data.allBooks.filter((b) => b.audience === 'friend');
    if (id === 't5') return this.data.allBooks.filter((b) => b.audience === 'parent');
    if (id === 't6') return this.data.allBooks.filter((b) => b.audience === 'child');
    return this.data.allBooks;
  },

  onExpressionChange(e: any) {
    this.setData({ expression: e.currentTarget.dataset.value, posterPath: '', previewDirty: true, previewNotice: '分享表达已变化，重新生成以更新预览。' });
  },

  onHonorChange(e: any) {
    const index = Number(e.detail.value);
    const honor = this.data.professionalHonors[index];
    if (!honor) return;
    repo.setHonorPicks([honor.id]);
    this.setData({ honorIndex: index, honorLabel: honor.name, posterPath: '', previewDirty: true, previewNotice: '自选荣誉已变化，重新生成以更新预览。' });
  },

  selectBook(e: any) {
    this.setData({ selectedIndex: Number(e.currentTarget.dataset.index), posterPath: '', previewDirty: true, previewNotice: '荐书已变化，重新生成以更新预览。' });
  },

  toggleRealm() {
    this.setData({ showRealm: !this.data.showRealm, posterPath: '', previewDirty: true, previewNotice: '荣誉展示已变化，重新生成以更新预览。' });
  },

  toggleHonor() {
    this.setData({ showHonor: !this.data.showHonor, posterPath: '', previewDirty: true, previewNotice: '荣誉展示已变化，重新生成以更新预览。' });
  },

  async generate() {
    if (this.data.generating) return;
    const picked = this.data.books[this.data.selectedIndex];
    if (!picked || !this.data.templateAvailable) {
      wx.showToast({ title: this.data.templateMessage || '还没有可分享的荐书', icon: 'none' });
      return;
    }
    this.setData({ generating: true });

    // 先取真实小程序码；失败时走文字标识，不阻断海报生成
    const qrPath = await getPosterQrLocalPath(qrSceneOf(picked.id));
    const posterOptions = {
      showRealm: this.data.showRealm,
      showHonor: this.data.showHonor,
      realmLabel: this.data.realmLabel,
      honorLabel: this.data.honorLabel,
      templateId: this.data.templates[this.data.templateIndex].id,
      skin: this.data.skin,
      expression: this.data.expression,
      listBooks: this.booksForTemplate(this.data.templates[this.data.templateIndex].id),
      ownerName: this.data.ownerName,
    };

    const query = wx.createSelectorQuery();
    query
      .select('#poster')
      .fields({ node: true, size: true })
      .exec(async (res) => {
        const node = res && res[0] && res[0].node;
        if (!node) {
          // 降级：旧版 canvas 上下文
          const ctx = wx.createCanvasContext('poster-old', this);
          const book = repo.getState().books.find((b) => b.id === picked.id);
          if (book) {
            const qrImage = await loadQrImage(null, qrPath);
            const coverImage=await loadPosterCover(null,book.coverPath);
            drawPoster(ctx, 750, 1000, book, { ...posterOptions, qrImage,coverImage });
            ctx.draw(false, () => {
              wx.canvasToTempFilePath({
                canvasId: 'poster-old',
                success: (r: any) => this.setData({ posterPath: r.tempFilePath, generating: false, previewDirty: false, previewNotice: '兼容画布：超长理由可能显示篇幅提示，档案保留完整内容。' }),
                fail: () => this.setData({ generating: false }),
              }, this);
            });
          } else {
            this.setData({ generating: false });
          }
          return;
        }
        const canvas = node as any;
        canvas.width = 750;
        canvas.height = 1000;
        const book = repo.getState().books.find((b) => b.id === picked.id) as Book;
        const qrImage = await loadQrImage(canvas, qrPath);
        if(!book){this.setData({generating:false});return;}
        const height=posterHeightFor(canvas.getContext('2d'),750,book,posterOptions);
        canvas.height=height;
        const ctx=canvas.getContext('2d');
        const coverImage=await loadPosterCover(canvas,book.coverPath);
        drawPoster(ctx, 750, height, book, { ...posterOptions, qrImage,coverImage });
        wx.canvasToTempFilePath({
          canvas: canvas,
          success: (r: any) => this.setData({ posterPath: r.tempFilePath, generating: false, previewDirty: false, previewNotice: height>=4096?'超长理由可能显示篇幅提示，档案保留完整内容。':'预览与保存图片使用同一模板配置。' }),
          fail: () => this.setData({ generating: false }),
        }, this);
      });
  },

  saveToAlbum() {
    if (!this.data.posterPath) return;
    wx.saveImageToPhotosAlbum({
      filePath: this.data.posterPath,
      success: () => wx.showToast({ title: '已保存到相册' }),
      fail: (err: any) => {
        const msg = String((err && err.errMsg) || '');
        // 用户拒绝/未授权相册时，微信不会再次弹授权窗，必须引导去设置页打开
        if (/auth deny|authorize|scope|denied/i.test(msg)) {
          wx.showModal({
            title: '需要相册权限',
            content: '保存图片需要你允许「保存到相册」。请在设置里打开后重试。',
            confirmText: '去设置',
            cancelText: '暂不',
            success: (res: any) => { if (res.confirm) wx.openSetting(); },
          });
        } else {
          wx.showToast({ title: '保存失败，请重试', icon: 'none' });
        }
      },
    });
  },
});
