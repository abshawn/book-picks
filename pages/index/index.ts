import { repo } from '../../services/repository';
import { SKIN_LABELS, Skin } from '../../models/types';

interface IndexData {
  productName: string;
  slogan: string;
  skinClass: string;
  skinLabel: string;
  realmLabel: string;
  effectiveCount: number;
  lastHonorName: string;
  hasData: boolean;
  hasActivity: boolean;
  activityTitle: string;
  selfCheckText: string;
}

interface IndexMethods {
  refresh(): void;
  goRecommend(): void;
  goProfile(): void;
  goRules(): void;
  onSelfCheck(): void;
}

Page<IndexData, IndexMethods>({
  data: {
    productName: '荐书',
    slogan: '荐一本好书，得一份荣誉，留一份心意',
    skinClass: 'skin-classic',
    skinLabel: '典雅荣誉风',
    realmLabel: '尚未起步',
    effectiveCount: 0,
    lastHonorName: '',
    hasData: false,
    hasActivity: false,
    activityTitle: '',
    selfCheckText: '',
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const state = repo.getState();
    const effectiveCount = state.books.filter((b) => b.validityStatus === 'valid').length;
    const realm = state.honorHistory.length ? state.honorHistory[0].afterRealm : '';
    const achieved = state.honors.filter((h) => h.displayStatus === 'achieved');

    // 展示层：按服务端时间实时判定（当前本地实现，接云开发后改用服务端时间）
    // 左闭右开 [startAt, endAt)，且状态非草稿 / 已暂停 / 已结束
    const now = Date.now();
    const activity = state.activities.find(
      (a) =>
        a.homepageEnabled &&
        a.startAt <= now &&
        now < a.endAt &&
        a.status !== 'draft' &&
        a.status !== 'paused' &&
        a.status !== 'ended',
    );

    const skin = state.skin as Skin;
    this.setData({
      skinClass: skin === 'classic' ? '' : `skin-${skin}`,
      skinLabel: SKIN_LABELS[skin] || '典雅荣誉风',
      realmLabel: realm || '尚未起步',
      effectiveCount,
      lastHonorName: achieved.length ? achieved[0].name : '',
      hasData: effectiveCount > 0,
      hasActivity: !!activity,
      activityTitle: activity ? activity.title : '',
    });
  },

  goRecommend() {
    wx.switchTab({ url: '/pages/recommend/recommend' });
  },

  goProfile() {
    wx.switchTab({ url: '/pages/profile/profile' });
  },

  goRules() {
    wx.showModal({
      title: '荐书与荣誉规则',
      content:
        '① 有效性与质量分开判断：理由短不等于无效，不设字数门槛。\n' +
        '② 评审当前为「规则基线评审」，不是 AI 评分。\n' +
        '③ 境界按累计有效荐书与质量晋升，一旦获得永久保留。\n' +
        '④ 未开放的荣誉只显示「待开放」，不展示获奖人数、编号或稀缺比例。',
      showCancel: false,
    });
  },

  /** Gate T0 云开发环境自检，保留为低频诊断入口 */
  onSelfCheck() {
    this.setData({ selfCheckText: '检查中…' });
    wx.cloud.callFunction({
      name: 'hello',
      data: { from: 'env-check' },
      success: (res: any) => {
        const r = res.result || {};
        this.setData({ selfCheckText: r.ok ? '云环境正常' : '云环境返回异常' });
      },
      fail: () => this.setData({ selfCheckText: '云环境不可用' }),
    });
  },
});
