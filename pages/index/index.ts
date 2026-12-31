import { currentFestival } from '../../services/festival';
import { repo } from '../../services/repository';
import { SKIN_LABELS, Skin, Realm, Honor } from '../../models/types';
import { REALM_ORDER, REALM_RULES, REVIEW_VERSION } from '../../constants/rules';
import { applySkinChrome } from '../../services/skin';

/** 版本标识：让用户一眼确认拿到的是不是新包（白屏排查用） */
const BUILD_TAG = 'v2.6 · 12-31';

interface StatItem { value: string; label: string; }
interface SkinOption {
  key: Skin; name: string; desc: string; swatch: string; bar: string; bg: string;
}
interface HonorView {
  name: string;
  categoryText: string;
  dateText: string;
}
interface IndexData {
  buildTag: string;
  productName: string;
  slogan: string;
  skinClass: string;
  skinLabel: string;
  iconTone: string;
  iconToneInv: string;
  skins: SkinOption[];
  skinIndex: number;
  // 可晋升提示
  promotable: boolean;
  promoteText: string;
  // 我的荐书
  hasData: boolean;
  recordCount:number; draftExists:boolean;
  stats: StatItem[];
  realmText: string;
  realmBadge: string;
  isMinimal: boolean;
  // 最近获得
  latestHonor: HonorView | null;
  noHonorText: string;
  // 活动
  hasActivity: boolean;
  activityTitle: string;
  activityId: string;
  activityPrompt: string;
  // 规则弹层
  showRules: boolean;
  ruleSections: Array<{ title: string; body: string }>;
}

interface IndexMethods {
  refresh(): void;
  applyNavBar(skin: Skin): void;
  onSkinChange(e: any): void;
  goRecommend(): void;
  goActivity(): void;
  goRecommendFor(e: any): void;
  goProfile(): void;
  goPosters(): void;
  goHonor(): void;
  openRules(): void;
  closeRules(): void;
  onSelfCheck(): void;
  noop(): void;
}

/** 皮肤 → 图标色调（对应 styles/icons.wxss 的 ico-*-<tone>） */
const TONE_OF: Record<string, string> = { classic: 'gold', oriental: 'red', minimal: 'blue' };

const SKIN_OPTIONS: SkinOption[] = [
  { key: 'classic', name: '典雅', desc: '典雅荣誉风', swatch: 'sw-classic', bar: '#F7F5F0', bg: '#F7F5F0' },
  { key: 'oriental', name: '东方', desc: '东方修仙风', swatch: 'sw-oriental', bar: '#F3EFE5', bg: '#F3EFE5' },
  { key: 'minimal', name: '极简', desc: '现代极简风', swatch: 'sw-minimal', bar: '#FFFFFF', bg: '#FFFFFF' },
];

const RULE_SECTIONS = [
  {
    title: '什么算有效荐书',
    body: '书籍信息真实可识别，理由由你本人撰写、有具体内容，无广告违规。写得短也可以发布，没有字数门槛。',
  },
  {
    title: '质量如何评价',
    body: '从推荐动机、内容理解、对象适配度、推荐价值、表达质量五方面打分，各 20 分。当前为规则基线评审，非 AI 正式评分。',
  },
  {
    title: '荣誉如何授予',
    body: '境界按累计有效荐书与质量自动晋升，永久保留；专业荣誉需达到对应标准。不展示获奖人数、编号或稀缺比例。',
  },
];

/**  calculates realm progress text from real state */
function buildRealmText(realm: string, effectiveCount: number, goodCount: number, avg: number, coverage: number): string {
  const idx = REALM_ORDER.indexOf(realm as Realm);
  if (idx < 0 || idx >= REALM_ORDER.length - 1) return '已达最高境界，继续写下你的荐书。';
  const next = REALM_RULES[idx + 1];
  const gaps: string[] = [];
  if (effectiveCount < next.effectiveCount) gaps.push(`有效荐书还差 ${next.effectiveCount - effectiveCount} 条`);
  if (goodCount < next.goodCount) gaps.push(`良好及以上还差 ${next.goodCount - goodCount} 条`);
  if (avg < 85) gaps.push(`均分还差 ${85 - avg} 分`);
  if (coverage < next.audienceCoverage) gaps.push(`对象覆盖还差 ${next.audienceCoverage - coverage} 类`);
  return gaps.length ? `距${next.realm}：${gaps.join('、')}。` : `已满足${next.realm}晋升条件，查看荣誉详情。`;
}

Page<IndexData, IndexMethods>({
  data: {
    buildTag: BUILD_TAG,
    productName: '荐书',
    slogan: '荐一本好书，得一份荣誉，留一份心意。',
    skinClass: 'skin-classic',
    skinLabel: '典雅荣誉风',
    iconTone: 'gold',
    iconToneInv: 'white',
    skins: SKIN_OPTIONS,
    skinIndex: 0,
    promotable: false,
    promoteText: '',
    hasData: false,
    recordCount:0,draftExists:false,
    stats: [],
    realmText: '',
    realmBadge: '尚未起步',
    isMinimal: false,
    latestHonor: null,
    noHonorText: '完成第一条有效荐书后，这里会出现你的第一份荣誉。它只记在你的成长时间轴里。',
    hasActivity: false,
    activityTitle: '',
    activityId:'', activityPrompt:'',
    showRules: false,
    ruleSections: RULE_SECTIONS,
  },

  onShow() {
    // 抗白屏：任何异常都不能让整页空白，静态骨架已在 WXML 写死
    try { this.refresh(); } catch (e) { /* 保留静态骨架 */ }
  },

  refresh() {
    const state = repo.getState();
    const books = state.books || [];
    const reviews = state.reviews || [];
    const honors = state.honors || [];
    const history = state.honorHistory || [];

    const effective = books.filter((b) => b && b.validityStatus === 'valid');
    const good = reviews.filter((r) => r && r.totalScore >= 70);
    const avg = reviews.length
      ? Math.round(reviews.reduce((s, r) => s + (r.totalScore || 0), 0) / reviews.length)
      : 0;
    const coverage = new Set(effective.map((b) => b.audience).filter(Boolean)).size;
    const realm: string = history.length ? history[0].afterRealm : '炼气';
    const achieved = honors.filter((h) => h && h.displayStatus === 'achieved');

    const skin = (state.skin || 'classic') as Skin;
    const skinIndex = Math.max(0, SKIN_OPTIONS.findIndex((s) => s.key === skin));

    const now = Date.now();
    const activity = (state.activities || []).find(
      (a) => a && a.homepageEnabled && a.startAt <= now && now < a.endAt &&
        a.status !== 'draft' && a.status !== 'paused' && a.status !== 'ended',
    );

    const festival = activity ? null : currentFestival(now);
    const promotable = effective.length >= 10 && good.length >= 7 && avg >= 85 && coverage >= 3;

    let latestHonor: HonorView | null = null;
    if (achieved.length) {
      const h: Honor = achieved[0];
      const d = h.achievedAt ? new Date(h.achievedAt) : null;
      latestHonor = {
        name: h.name,
        categoryText: h.category === 'realm' ? '境界荣誉' : h.category === 'professional' ? '专业荣誉' : '事件荣誉',
        dateText: d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} 授予 · 规则 V1.0` : '规则 V1.0',
      };
    }

    this.setData({
      skinClass: `skin-${skin}`,
      skinLabel: SKIN_LABELS[skin] || '典雅荣誉风',
      iconTone: TONE_OF[skin] || 'gold',
      iconToneInv: 'white',
      skinIndex,
      isMinimal: skin === 'minimal',
      promotable,
      promoteText: '你已满足大乘晋升条件 · 均分已达 85、覆盖 3 类对象，进入荣誉详情查看仪式。',
      hasData: effective.length > 0,
      stats: [
        { value: String(effective.length), label: '有效荐书' },
        { value: String(good.length), label: '达到良好' },
        { value: String(avg), label: '平均质量分' },
      ],
      realmBadge: realm,
      realmText: buildRealmText(realm, effective.length, good.length, avg, coverage),
      latestHonor,
      recordCount:effective.length,draftExists:!!wx.getStorageSync('recommendDraft'),
      hasActivity: !!(activity || festival),
      activityTitle: activity?.title || festival?.title || '',
      activityId: activity?.id || festival?.id || '',
      activityPrompt: activity?.description || festival?.prompt || '',
    });
    this.applyNavBar(skin);
  },

  applyNavBar(skin: Skin) {
    applySkinChrome(skin);
  },

  onSkinChange(e: any) {
    const index = Number(e.currentTarget.dataset.index);
    const option = SKIN_OPTIONS[index];
    if (!option) return;
    try { repo.setSkin(option.key); } catch (e) { /* 忽略 */ }
    this.setData({
      skinClass: `skin-${option.key}`,
      skinLabel: SKIN_LABELS[option.key],
      iconTone: TONE_OF[option.key] || 'gold',
      iconToneInv: 'white',
      skinIndex: index,
      isMinimal: option.key === 'minimal',
    });
    this.applyNavBar(option.key);
    wx.showToast({ title: `已切换到${SKIN_LABELS[option.key]}`, icon: 'none' });
  },

  goActivity() { if(!this.data.activityId)return; wx.setStorageSync('recommendActivity',{id:this.data.activityId,title:this.data.activityTitle}); wx.switchTab({url:'/pages/recommend/recommend'}); },
  goRecommend() { wx.setStorageSync('recommendOpen','newOrResume');wx.switchTab({ url: '/pages/recommend/recommend' }); },
  goRecommendFor(e: any) {
    const audience = e.currentTarget.dataset.audience;
    const allowed = ['child', 'parent', 'friend', 'partner'];
    wx.setStorageSync('recommendAudience', allowed.includes(audience) ? audience : 'friend');
    wx.setStorageSync('recommendOpen','newOrResume');
    wx.switchTab({ url: '/pages/recommend/recommend' });
  },
  goProfile() { wx.switchTab({ url: '/pages/profile/profile' }); },
  goPosters() { wx.navigateTo({ url: '/pages/posters/posters' }); },
  goHonor() { wx.navigateTo({ url: '/pages/honor/honor' }); },
  openRules() { this.setData({ showRules: true }); },
  closeRules() { this.setData({ showRules: false }); },
  noop() { /* 遮罩点击拦截 */ },

  onSelfCheck() {
    wx.cloud.callFunction({
      name: 'hello',
      data: { from: 'env-check' },
      success: () => wx.showToast({ title: '云环境正常', icon: 'none' }),
      fail: () => wx.showToast({ title: '云环境不可用', icon: 'none' }),
    });
  },
});
