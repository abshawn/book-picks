import { AUDIENCE_LABELS, Audience, Book, DimensionKey, Review } from '../../models/types';
import { repo } from '../../services/repository';
import { reviewBook } from '../../services/reviewer';
import { deriveHonors } from '../../services/honor';
import { DIMENSIONS } from '../../constants/rules';
import { makeId, formatDate } from '../../services/utils';
import { chooseCover, saveManualCoverLocal } from '../../services/upload';
import { applySkinChrome } from '../../services/skin';
import { validateIsbn } from '../../services/isbn';
import { readSyncMeta } from '../../services/cloudSync';
import { requestAiReview, AiCallResult } from '../../services/aiReview';

const BUILD_TAG = 'v2.6 · 12-31';
const TONE_OF: Record<string, string> = { classic: 'gold', oriental: 'red', minimal: 'blue' };

interface ScoreView { key: DimensionKey; label: string; score: number; }
interface ReviewView {
  totalScore: number;
  grade: string;
  reason: string;
  suggestions: string[];
  dimensions: ScoreView[];
  questionScore: number;
  reviewVersion: string;
}
interface RecommendData {
  buildTag: string;
  skinClass: string;
  isMinimal: boolean;
  iconTone: string;
  // 7 字段
  audiences: Array<{ key: Audience; label: string }>;
  audienceIndex: number;
  title: string;
  author: string;
  press: string;
  year: string;
  isbn: string;
  coverSource: '' | 'upload' | 'screenshot_crop';
  editionConfirmed: boolean;
  aiOptIn: boolean;
  syncEnabled: boolean;
  activityId: string;
  activityTitle: string;
  publishedId: string;
  pickedBookInfo: string;
  pickedBookColor: string;
  reason: string;
  reasonLength: number;
  question: string;
  realmTags: string[];
  realmTagIndex: number;
  coverLocalPath: string;
  coverPath: string;
  coverUploading: boolean;
  // 草稿
  draftText: string;
  // 评审态
  phase: 'editing' | 'reviewing' | 'result';
  validityStatus: string;
  validityReasons: string[];
  resultMode: 'passed' | 'revise' | 'human' | 'invalid';
  reviewView: ReviewView | null;
  aiReviewView: ReviewView | null;
  aiReviewState: 'idle' | 'loading' | 'ready' | 'failed';
  aiReviewMessage: string;
  showScores: boolean;
  // 提交
  submitting: boolean;
  submitted: boolean;
  promotedRealm: string;
}

interface RecommendMethods {
  onAudienceChange(e: any): void;
  onRealmTagChange(e: any): void;
  goBookSearch(): void;
  applyPickedBook(book: { title: string; author: string; press: string; year: string; coverColor: string; isbn?: string; coverPath?: string; coverSource?: 'screenshot_crop' }): void;
  onAiOptIn(e: any): void;
  clearActivity():void;
  goPublishedCard():void;
  onFieldInput(e: any): void;
  onChooseCover(): void;
  onSubmit(): void;
  toggleScores(): void;
  goHonor(): void;
  resetForm(): void;
  saveDraft(): void;
  noop(): void;
}

function gradeOf(total: number): string {
  if (total >= 85) return '优秀';
  if (total >= 70) return '良好';
  if (total >= 60) return '合格';
  return '不合格';
}

function toView(review: Review): ReviewView {
  return {
    totalScore: review.totalScore,
    grade: gradeOf(review.totalScore),
    reason: review.evaluationReason,
    suggestions: review.improvementSuggestions || [],
    dimensions: DIMENSIONS.map((d) => ({
      key: d.key,
      label: d.label,
      score: (review.dimensionScores as any)[d.key] || 0,
    })),
    questionScore: review.questionQualityScore || 0,
    reviewVersion: review.reviewVersion,
  };
}

Page<RecommendData, RecommendMethods>({
  data: {
    buildTag: BUILD_TAG,
    skinClass: 'skin-classic',
    isMinimal: false,
    iconTone: 'gold',
    audiences: [
      { key: 'self', label: '自己' },
      { key: 'friend', label: '朋友' },
      { key: 'parent', label: '爸妈' },
      { key: 'child', label: '孩子' },
      { key: 'partner', label: '爱人' },
    ],
    audienceIndex: -1,
    title: '',
    author: '',
    press: '', year: '', isbn: '', coverSource: '', editionConfirmed: false, aiOptIn: false, syncEnabled: false, activityId:'',activityTitle:'',publishedId:'',
    pickedBookInfo: '',
    pickedBookColor: '#8A6C3C',
    reason: '',
    reasonLength: 0,
    question: '',
    realmTags: ['入门', '进阶', '深度'],
    realmTagIndex: 1,
    coverLocalPath: '',
    coverPath: '',
    coverUploading: false,
    draftText: '',
    phase: 'editing',
    validityStatus: '',
    validityReasons: [],
    resultMode: 'passed',
    reviewView: null,
    aiReviewView: null,
    aiReviewState: 'idle',
    aiReviewMessage: '',
    showScores: false,
    submitting: false,
    submitted: false,
    promotedRealm: '',
  },

  onShow() {
    try {
      const state = repo.getState();
      const skin = (state.skin || 'classic') as 'classic' | 'oriental' | 'minimal';
      applySkinChrome(skin);
      this.setData({ skinClass: `skin-${skin}`, isMinimal: skin === 'minimal', iconTone: TONE_OF[skin] || 'gold', syncEnabled: readSyncMeta().enabled });
      const open=wx.getStorageSync('recommendOpen');
      if(open){wx.removeStorageSync('recommendOpen');if(this.data.phase==='result')this.resetForm();}
      const audience = wx.getStorageSync('recommendAudience');
      const audienceIndex = this.data.audiences.findIndex((item) => item.key === audience);
      let requestedAudienceIndex = -1;
      if (audienceIndex >= 0) {
        requestedAudienceIndex = audienceIndex;
        wx.removeStorageSync('recommendAudience');
        this.setData({ audienceIndex });
      }
      const draft = wx.getStorageSync('recommendDraft');
      const requestedActivity=wx.getStorageSync('recommendActivity');
      if (draft && this.data.phase === 'editing' && !this.data.title && !this.data.reason) {
        const draftIndex = this.data.audiences.findIndex((item) => item.key === draft.audience);
        const patch: any = {};
        for (const k of ['title','author','press','year','isbn','pickedBookInfo','pickedBookColor','reason','question','coverLocalPath','coverPath','coverSource','activityId','activityTitle']) {
          if(typeof draft[k]==='string') patch[k]=draft[k];
        }
        if (typeof draft.realmTagIndex==='number' && draft.realmTagIndex>=0 && draft.realmTagIndex<this.data.realmTags.length) patch.realmTagIndex=draft.realmTagIndex;
        if (typeof draft.editionConfirmed==='boolean') patch.editionConfirmed=draft.editionConfirmed;
        this.setData({ ...patch, reasonLength: (patch.reason || '').length, audienceIndex: requestedAudienceIndex >= 0 ? requestedAudienceIndex : draftIndex >= 0 ? draftIndex : this.data.audienceIndex, draftText: '已恢复本机草稿' });
      }
      if(requestedActivity&&typeof requestedActivity.id==='string'&&typeof requestedActivity.title==='string'){wx.removeStorageSync('recommendActivity');if(this.data.phase!=='editing')this.resetForm();this.setData({activityId:requestedActivity.id,activityTitle:requestedActivity.title},()=>this.saveDraft());}
    } catch (e) { /* 静态骨架保留 */ }
  },

  onAudienceChange(e: any) { this.setData({ audienceIndex: Number(e.currentTarget.dataset.index) }, () => this.saveDraft()); },
  onRealmTagChange(e: any) { this.setData({ realmTagIndex: Number(e.currentTarget.dataset.index) }, () => this.saveDraft()); },

  goBookSearch() { this.saveDraft(); wx.navigateTo({ url: '/pages/bookSearch/bookSearch' }); },

  applyPickedBook(book: { title: string; author: string; press: string; year: string; coverColor: string; isbn?: string; coverPath?: string; coverSource?: 'screenshot_crop' }) {
    const info = [book.press, book.year].filter(Boolean).join(' · ');
    const sameBook = this.data.title.trim() === book.title.trim() && this.data.author.trim() === book.author.trim() && this.data.press.trim() === book.press.trim();
    this.setData({
      title: book.title,
      author: book.author,
      press: book.press, year: book.year || '', isbn: book.isbn || '', editionConfirmed: true,
      coverLocalPath: book.coverPath || (sameBook ? this.data.coverLocalPath : ''),
      coverPath: book.coverPath || (sameBook ? this.data.coverPath : ''),
      coverSource: book.coverSource || (sameBook ? this.data.coverSource : ''),
      pickedBookInfo: info,
      pickedBookColor: book.coverColor || '#8A6C3C',
      draftText: '书籍信息已带出，补充理由即可提交',
    }, () => this.saveDraft());
  },

  onFieldInput(e: any) {
    const field = e.currentTarget.dataset.field as string;
    if (!['title','author','press','year','isbn','reason','question'].includes(field)) return;
    const value = String(e.detail.value || '');
    const patch: any = { [field]: value, draftText: '草稿已在本机自动保存' };
    if (field === 'reason') patch.reasonLength = value.length;
    if (['title','author','press','year','isbn'].includes(field)) { patch.pickedBookInfo = ''; patch.editionConfirmed = false; }
    if (field === 'title' || field === 'author') { patch.coverLocalPath = ''; patch.coverPath = ''; patch.coverSource = ''; }
    this.setData(patch, () => this.saveDraft());
  },

  clearActivity(){this.setData({activityId:'',activityTitle:''},()=>this.saveDraft());},
  goPublishedCard(){if(!this.data.publishedId)return;wx.navigateTo({url:'/pages/card/card?id='+encodeURIComponent(this.data.publishedId)});},
  onAiOptIn(e: any) { this.setData({aiOptIn: !!e.detail.value}); },
  saveDraft() {
    const { title, author, press, year, isbn, editionConfirmed, coverSource, activityId, activityTitle, pickedBookInfo, pickedBookColor, reason, question, audienceIndex, realmTagIndex, coverLocalPath, coverPath } = this.data;
    try { wx.setStorageSync('recommendDraft', {
      title, author, press, year, isbn, editionConfirmed, coverSource, activityId, activityTitle, pickedBookInfo, pickedBookColor, reason, question,
      audience: this.data.audiences[audienceIndex]?.key||null,
      realmTagIndex, coverLocalPath, coverPath,
    }); } catch (_) { wx.showToast({title:'本机草稿保存失败',icon:'none'}); }
  },

  async onChooseCover() {
    if (this.data.coverUploading) return;
    const localPath = await chooseCover();
    if (!localPath) return;
    this.setData({coverUploading:true});
    try{const path=await saveManualCoverLocal(localPath);this.setData({coverLocalPath:path,coverPath:path,coverSource:'upload',coverUploading:false},()=>this.saveDraft());}
    catch(err:any){this.setData({coverUploading:false});wx.showToast({title:err?.message||'封面保存失败',icon:'none'});}
  },

  async onSubmit() {
    if (this.data.submitting || this.data.phase !== 'editing') return;
    if(!this.data.audiences[this.data.audienceIndex]){wx.showToast({title:'请选择推荐对象',icon:'none'});return;}
    const title = this.data.title.trim();
    const author = this.data.author.trim();
    const reason = this.data.reason.trim();
    const press=this.data.press.trim(), year=this.data.year.trim(), isbn=this.data.isbn.trim();
    if (!title || !author || !press) { wx.showToast({ title: '请填写书名、作者、出版社', icon: 'none' }); return; }
    if(isbn && !validateIsbn(isbn).valid){wx.showToast({title:'ISBN 不正确，请核对或留空',icon:'none'});return;}
    if (this.data.coverUploading) {wx.showToast({title:'等待封面处理完成',icon:'none'});return;}
    if (!reason) { wx.showToast({ title: '请填写推荐理由', icon: 'none' }); return; }

    // 评审中过渡态（设计稿 1.4s）
    this.setData({ phase: 'reviewing', submitting: true });

    const state = repo.getState();
    const audience = this.data.audiences[this.data.audienceIndex].key;
    const book: Book = {
      id: makeId('book'),
      title, author, press, year, isbn, coverSource:this.data.coverSource || undefined, reason,
      question: this.data.question.trim(),
      realm: this.data.realmTags[this.data.realmTagIndex],
      audience,
      topic: this.data.activityTitle || '',
      activityId: this.data.activityId || undefined,
      coverPath: this.data.coverPath,
      ownerName: state.profile.nickName,
      createdAt: Date.now(),
      validityStatus: 'invalid',
    };

    const result = reviewBook(book, state.books.map((b) => b.reason));
    // Shadow AI is now explicitly optional; never supply image paths to it.
    let aiResult: AiCallResult = {ok:false, message:'未启用可选 AI 影子评审'};
    if (this.data.aiOptIn) {
      this.setData({ aiReviewState:'loading', aiReviewView:null, aiReviewMessage:'已启用 AI 参考评审（书目信息和理由会发送至云端）。' });
      aiResult=await requestAiReview({...book,coverPath:''});
    }

    // 稍作延迟让用户看到评审中状态（规则评审本身是同步的）
    await new Promise((r) => setTimeout(r, 900));

    let mode: 'passed' | 'revise' | 'human' | 'invalid' = 'passed';
    if (result.validity.status === 'invalid') mode = 'invalid';
    else if (result.validity.status === 'needs_revision') mode = 'revise';
    else if (result.validity.status === 'manual_review') mode = 'human';

    this.setData({
      phase: 'result',
      submitting: false,
      submitted: true,
      resultMode: mode,
      validityStatus: result.validity.status,
      validityReasons: result.validity.reasons || [],
      reviewView: result.review ? toView(result.review) : null,
      aiReviewView: aiResult.ok && aiResult.review ? toView(aiResult.review) : null,
      aiReviewState: aiResult.ok && aiResult.review ? 'ready' : 'failed',
      aiReviewMessage: aiResult.ok && aiResult.review
        ? '本次模型调用已返回；AI 结果仅作参考，不参与正式计分与荣誉。'
        : (this.data.aiOptIn ? '当前由规则基线完成正式评审（AI 影子评审暂不可用）。' : '当前由本机规则完成正式评审，未启用可选 AI 影子评审。'),
      showScores: false,
    });

    if (!result.review) {
      if (result.validity.status === 'invalid') wx.showToast({ title: '未通过基础检查', icon: 'none' });
      return;
    }

    wx.removeStorageSync('recommendDraft');

    book.validityStatus = result.validity.status;
    repo.addBook(book);
    this.setData({publishedId:book.id});
    repo.addReview(result.review);
    const derived = deriveHonors(repo.getState());
    derived.newHonors.forEach((h) => repo.addHonor(h));
    if (derived.newHistory) repo.addHonorHistory(derived.newHistory);
    if (derived.newHistory) {
      this.setData({ promotedRealm: derived.newHistory.afterRealm });
    }
  },

  toggleScores() { this.setData({ showScores: !this.data.showScores }); },
  goHonor() { wx.navigateTo({ url: '/pages/honor/honor' }); },
  noop() { /* 占位 */ },

  resetForm() {
    wx.removeStorageSync('recommendDraft');
    this.setData({
      title: '', author: '', press: '', year:'', isbn:'', editionConfirmed:false, coverSource:'', aiOptIn:false, activityId:'',activityTitle:'',publishedId:'', pickedBookInfo: '', reason: '', reasonLength: 0, question: '',
      audienceIndex: -1, realmTagIndex: 1, coverLocalPath: '', coverPath: '',
      phase: 'editing', submitted: false, reviewView: null, showScores: false,
      validityStatus: '', validityReasons: [], promotedRealm: '',
    });
  },
});
