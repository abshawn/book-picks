import { AUDIENCE_LABELS, Audience, Book, DimensionKey, Review } from '../../models/types';
import { repo } from '../../services/repository';
import { reviewBook } from '../../services/reviewer';
import { deriveHonors } from '../../services/honor';
import { DIMENSIONS } from '../../constants/rules';
import { makeId, formatDate } from '../../services/utils';
import { chooseCover, uploadCover } from '../../services/upload';

const BUILD_TAG = 'v2.3 · 12-03';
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
    showScores: false,
    submitting: false,
    submitted: false,
    promotedRealm: '',
  },

  onShow() {
    try {
      const state = repo.getState();
      const skin = (state.skin || 'classic') as 'classic' | 'oriental' | 'minimal';
      this.setData({ skinClass: `skin-${skin}`, isMinimal: skin === 'minimal', iconTone: TONE_OF[skin] || 'gold' });
    } catch (e) { /* 静态骨架保留 */ }
  },

  onAudienceChange(e: any) { this.setData({ audienceIndex: Number(e.currentTarget.dataset.index) }); },
  onRealmTagChange(e: any) { this.setData({ realmTagIndex: Number(e.currentTarget.dataset.index) }); },

  goBookSearch() { wx.navigateTo({ url: '/pages/bookSearch/bookSearch' }); },

  applyPickedBook(book: { title: string; author: string; press: string; year: string; coverColor: string }) {
    const info = [book.press, book.year].filter(Boolean).join(' · ');
    this.setData({
      title: book.title,
      author: book.author,
      pickedBookInfo: info,
      pickedBookColor: book.coverColor || '#8A6C3C',
      draftText: '书籍信息已带出，补充理由即可提交',
    });
  },

  onFieldInput(e: any) {
    const field = e.currentTarget.dataset.field as string;
    const value = e.detail.value as string;
    const patch: any = { [field]: value, draftText: '草稿已在本机自动保存' };
    if (field === 'reason') patch.reasonLength = value.length;
    if (field === 'title' || field === 'author') patch.pickedBookInfo = '';
    this.setData(patch);
  },

  async onChooseCover() {
    if (this.data.coverUploading) return;
    const localPath = await chooseCover();
    if (!localPath) return;
    this.setData({ coverLocalPath: localPath, coverUploading: true });
    const result = await uploadCover(localPath, makeId('cover'));
    this.setData({ coverPath: result.path, coverUploading: false });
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

    // 稍作延迟让用户看到评审中状态（规则评审本身是同步的）
    await new Promise((r) => setTimeout(r, 900));

    let mode: 'passed' | 'revise' | 'human' | 'invalid' = 'passed';
    if (!result.review) mode = 'invalid';
    else if (result.validity.status === 'needs_revision') mode = 'revise';
    else if (result.validity.status === 'manual_review' || result.review.humanReviewRequired) mode = 'human';

    this.setData({
      phase: 'result',
      submitting: false,
      submitted: true,
      resultMode: mode,
      validityStatus: result.validity.status,
      validityReasons: result.validity.reasons || [],
      reviewView: result.review ? toView(result.review) : null,
      showScores: false,
    });

    if (!result.review) {
      wx.showToast({ title: '未通过基础检查', icon: 'none' });
      return;
    }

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
    this.setData({
      title: '', author: '', pickedBookInfo: '', reason: '', reasonLength: 0, question: '',
      audienceIndex: 1, realmTagIndex: 1, coverLocalPath: '', coverPath: '',
      phase: 'editing', submitted: false, reviewView: null, showScores: false,
      validityStatus: '', validityReasons: [], promotedRealm: '',
    });
  },
});
