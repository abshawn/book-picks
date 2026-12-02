import { AUDIENCE_LABELS, Audience, Book, DimensionKey, Review } from '../../models/types';
import { repo } from '../../services/repository';
import { reviewBook } from '../../services/reviewer';
import { deriveHonors } from '../../services/honor';
import { DIMENSIONS } from '../../constants/rules';
import { makeId } from '../../services/utils';
import { chooseCover, uploadCover } from '../../services/upload';
import { requestAiReview, shadowCompare } from '../../services/aiReview';

interface ReviewView {
  totalScore: number;
  grade: string;
  reason: string;
  suggestions: string[];
  dimensions: Array<{ key: DimensionKey; label: string; score: number }>;
  questionScore: number;
  reviewVersion: string;
}

interface RecommendData {
  skinClass: string;
  audiences: Array<{ key: Audience; label: string }>;
  audienceIndex: number;
  title: string;
  author: string;
  reason: string;
  question: string;
  realmTag: string;
  submitting: boolean;
  submitted: boolean;
  validityStatus: string;
  validityReasons: string[];
  reviewView: ReviewView | null;
  promotedRealm: string;
  provisionalRealm: string;
  coverLocalPath: string;
  coverPath: string;
  coverUploading: boolean;
  aiLoading: boolean;
  aiShadow: { ruleTotal: number; aiTotal: number; delta: number; note: string } | null;
}

interface RecommendMethods {
  onAudienceChange(e: any): void;
  onFieldInput(e: any): void;
  onChooseCover(): void;
  onAiShadow(): void;
  onSubmit(): void;
  goHonor(): void;
  resetForm(): void;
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
    suggestions: review.improvementSuggestions,
    dimensions: DIMENSIONS.map((d) => ({
      key: d.key,
      label: d.label,
      score: (review.dimensionScores as any)[d.key] || 0,
    })),
    questionScore: review.questionQualityScore,
    reviewVersion: review.reviewVersion,
  };
}

Page<RecommendData, RecommendMethods>({
  data: {
    skinClass: '',
    audiences: [
      { key: 'self', label: AUDIENCE_LABELS.self },
      { key: 'friend', label: AUDIENCE_LABELS.friend },
      { key: 'parent', label: AUDIENCE_LABELS.parent },
      { key: 'child', label: AUDIENCE_LABELS.child },
    ],
    audienceIndex: 0,
    title: '',
    author: '',
    reason: '',
    question: '',
    realmTag: '',
    submitting: false,
    submitted: false,
    validityStatus: '',
    validityReasons: [],
    reviewView: null,
    promotedRealm: '',
    provisionalRealm: '',
    coverLocalPath: '',
    coverPath: '',
    coverUploading: false,
    aiLoading: false,
    aiShadow: null,
  },

  onShow() {
    const skin = repo.getState().skin;
    this.setData({ skinClass: skin === 'classic' ? '' : `skin-${skin}` });
  },

  onAudienceChange(e: any) {
    this.setData({ audienceIndex: Number(e.detail.value) });
  },

  onFieldInput(e: any) {
    const field = e.currentTarget.dataset.field as string;
    this.setData({ [field]: e.detail.value } as any);
  },

  async onChooseCover() {
    if (this.data.coverUploading) return;
    const localPath = await chooseCover();
    if (!localPath) return;
    this.setData({ coverLocalPath: localPath, coverUploading: true });
    const bookId = makeId('cover');
    const result = await uploadCover(localPath, bookId);
    this.setData({ coverPath: result.path, coverUploading: false });
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' });
    }
  },

  async onAiShadow() {
    if (this.data.aiLoading) return;
    const state = repo.getState();
    const book =
      state.books.find(
        (b) => b.title === this.data.title && b.author === this.data.author,
      ) || state.books[0];
    if (!book) return;

    this.setData({ aiLoading: true });
    const ai = await requestAiReview(book);
    if (!ai.ok || !ai.review) {
      this.setData({ aiLoading: false });
      wx.showToast({
        title: ai.code === 'NOT_CONFIGURED' ? 'AI 影子评审未启用' : ai.message || 'AI 评审失败',
        icon: 'none',
      });
      return;
    }

    const rule = reviewBook(
      book,
      state.books.filter((b) => b.id !== book.id).map((b) => b.reason),
    );
    if (!rule.review) {
      this.setData({ aiLoading: false });
      return;
    }
    const compared = shadowCompare(rule.review, ai.review);
    this.setData({
      aiLoading: false,
      aiShadow: {
        ruleTotal: compared.ruleTotal,
        aiTotal: compared.aiTotal,
        delta: compared.delta,
        note: compared.note,
      },
    });
  },

  async onSubmit() {
    if (this.data.submitting) return;
    const title = this.data.title.trim();
    const author = this.data.author.trim();
    const reason = this.data.reason.trim();

    if (!title || !author) {
      wx.showToast({ title: '请填写书名和作者', icon: 'none' });
      return;
    }
    if (!reason) {
      wx.showToast({ title: '请填写推荐理由', icon: 'none' });
      return;
    }

    const state = repo.getState();
    const audience = this.data.audiences[this.data.audienceIndex].key;
    const book: Book = {
      id: makeId('book'),
      title,
      author,
      reason,
      question: this.data.question.trim(),
      realm: this.data.realmTag.trim(),
      audience,
      topic: '',
      coverPath: this.data.coverPath,
      ownerName: state.profile.nickName,
      createdAt: Date.now(),
      validityStatus: 'invalid',
    };

    const result = reviewBook(book, state.books.map((b) => b.reason));

    this.setData({
      submitted: true,
      validityStatus: result.validity.status,
      validityReasons: result.validity.reasons,
      reviewView: result.review ? toView(result.review) : null,
      promotedRealm: '',
      provisionalRealm: '',
    });

    // 基础检查不通过：不保存、不计入成长，允许修改后重交
    if (!result.review) {
      wx.showToast({ title: '未通过基础检查', icon: 'none' });
      return;
    }

    this.setData({ submitting: true });
    book.validityStatus = result.validity.status;
    repo.addBook(book);
    repo.addReview(result.review);

    // 荣誉推导：只对当前用户的荐书统计
    const derived = deriveHonors(repo.getState());
    derived.newHonors.forEach((h) => repo.addHonor(h));
    if (derived.newHistory) repo.addHonorHistory(derived.newHistory);

    this.setData({
      submitting: false,
      promotedRealm: derived.newHistory ? derived.newHistory.afterRealm : '',
      provisionalRealm: derived.provisionalRealm || '',
    });

    // 晋升用独立页面，不用 Toast 打断
    if (derived.newHistory) {
      wx.navigateTo({ url: '/pages/honor/honor' });
    }
  },

  goHonor() {
    wx.navigateTo({ url: '/pages/honor/honor' });
  },

  resetForm() {
    this.setData({
      submitted: false,
      title: '',
      author: '',
      reason: '',
      question: '',
      realmTag: '',
      validityStatus: '',
      validityReasons: [],
      reviewView: null,
      promotedRealm: '',
      provisionalRealm: '',
      coverLocalPath: '',
      coverPath: '',
      coverUploading: false,
      aiLoading: false,
      aiShadow: null,
    });
  },
});
