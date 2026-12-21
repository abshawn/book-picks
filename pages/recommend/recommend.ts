import { AUDIENCE_LABELS, Audience, Book, DimensionKey, Review } from '../../models/types';
import { repo } from '../../services/repository';
import { reviewBook } from '../../services/reviewer';
import { deriveHonors } from '../../services/honor';
import { DIMENSIONS } from '../../constants/rules';
import { makeId, formatDate } from '../../services/utils';
import { chooseCover, uploadCover } from '../../services/upload';
import { applySkinChrome } from '../../services/skin';
import { requestAiReview, AiCallResult } from '../../services/aiReview';

const BUILD_TAG = 'v2.5 · 12-20';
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
  applyPickedBook(book: { title: string; author: string; press: string; year: string; coverColor: string }): void;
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
    ],
    audienceIndex: 1,
    title: '',
    author: '',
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
      this.setData({ skinClass: `skin-${skin}`, isMinimal: skin === 'minimal', iconTone: TONE_OF[skin] || 'gold' });
      const audience = wx.getStorageSync('recommendAudience');
      const audienceIndex = this.data.audiences.findIndex((item) => item.key === audience);
      let requestedAudienceIndex = -1;
      if (audienceIndex >= 0) {
        requestedAudienceIndex = audienceIndex;
        wx.removeStorageSync('recommendAudience');
        this.setData({ audienceIndex });
      }
      const draft = wx.getStorageSync('recommendDraft');
      if (draft && this.data.phase === 'editing' && !this.data.title && !this.data.reason) {
        const draftIndex = this.data.audiences.findIndex((item) => item.key === draft.audience);
        this.setData({ ...draft, reasonLength: (draft.reason || '').length, audienceIndex: requestedAudienceIndex >= 0 ? requestedAudienceIndex : draftIndex >= 0 ? draftIndex : this.data.audienceIndex, draftText: '已恢复本机草稿' });
      }
    } catch (e) { /* 静态骨架保留 */ }
  },

  onAudienceChange(e: any) { this.setData({ audienceIndex: Number(e.currentTarget.dataset.index) }, () => this.saveDraft()); },
  onRealmTagChange(e: any) { this.setData({ realmTagIndex: Number(e.currentTarget.dataset.index) }, () => this.saveDraft()); },

  goBookSearch() { wx.navigateTo({ url: '/pages/bookSearch/bookSearch' }); },

  applyPickedBook(book: { title: string; author: string; press: string; year: string; coverColor: string }) {
    const info = [book.press, book.year].filter(Boolean).join(' · ');
    this.setData({
      title: book.title,
      author: book.author,
      pickedBookInfo: info,
      pickedBookColor: book.coverColor || '#8A6C3C',
      draftText: '书籍信息已带出，补充理由即可提交',
    }, () => this.saveDraft());
  },

  onFieldInput(e: any) {
    const field = e.currentTarget.dataset.field as string;
    const value = e.detail.value as string;
    const patch: any = { [field]: value, draftText: '草稿已在本机自动保存' };
    if (field === 'reason') patch.reasonLength = value.length;
    if (field === 'title' || field === 'author') patch.pickedBookInfo = '';
    this.setData(patch, () => this.saveDraft());
  },

  saveDraft() {
    const { title, author, pickedBookInfo, pickedBookColor, reason, question, audienceIndex, realmTagIndex, coverLocalPath, coverPath } = this.data;
    wx.setStorageSync('recommendDraft', {
      title, author, pickedBookInfo, pickedBookColor, reason, question,
      audience: this.data.audiences[audienceIndex].key,
      realmTagIndex, coverLocalPath, coverPath,
    });
  },

  async onChooseCover() {
    if (this.data.coverUploading) return;
    const localPath = await chooseCover();
    if (!localPath) return;
    this.setData({ coverLocalPath: localPath, coverUploading: true }, () => this.saveDraft());
    const result = await uploadCover(localPath, makeId('cover'));
    this.setData({ coverPath: result.path, coverUploading: false }, () => this.saveDraft());
    if (!result.ok) wx.showToast({ title: result.message, icon: 'none' });
  },

  async onSubmit() {
    if (this.data.submitting) return;
    const title = this.data.title.trim();
    const author = this.data.author.trim();
    const reason = this.data.reason.trim();
    if (!title || !author) { wx.showToast({ title: '请填写书名和作者', icon: 'none' }); return; }
    if (!reason) { wx.showToast({ title: '请填写推荐理由', icon: 'none' }); return; }

    // 评审中过渡态（设计稿 1.4s）
    this.setData({ phase: 'reviewing', submitting: true });

    const state = repo.getState();
    const audience = this.data.audiences[this.data.audienceIndex].key;
    const book: Book = {
      id: makeId('book'),
      title, author, reason,
      question: this.data.question.trim(),
      realm: this.data.realmTags[this.data.realmTagIndex],
      audience,
      topic: '',
      coverPath: this.data.coverPath,
      ownerName: state.profile.nickName,
      createdAt: Date.now(),
      validityStatus: 'invalid',
    };

    const result = reviewBook(book, state.books.map((b) => b.reason));
    this.setData({ aiReviewState: 'loading', aiReviewView: null, aiReviewMessage: '正在请求混元模型，结果仅作参考。' });
    const aiResult: AiCallResult = await requestAiReview(book);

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
        : '当前由规则基线完成正式评审（AI 影子评审暂未接入或当前不可用）。',
      showScores: false,
    });

    if (!result.review) {
      if (result.validity.status === 'invalid') wx.showToast({ title: '未通过基础检查', icon: 'none' });
      return;
    }

    wx.removeStorageSync('recommendDraft');

    book.validityStatus = result.validity.status;
    repo.addBook(book);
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
      title: '', author: '', pickedBookInfo: '', reason: '', reasonLength: 0, question: '',
      audienceIndex: 1, realmTagIndex: 1, coverLocalPath: '', coverPath: '',
      phase: 'editing', submitted: false, reviewView: null, showScores: false,
      validityStatus: '', validityReasons: [], promotedRealm: '',
    });
  },
});
