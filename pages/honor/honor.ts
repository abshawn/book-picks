import { repo } from '../../services/repository';

interface HonorData {
  skinClass: string;
  realmLabel: string;
  conditionText: string;
  representativeQuote: string;
  distributionText: string;
  hasHistory: boolean;
}

interface HonorMethods {
  goBack(): void;
}

Page<HonorData, HonorMethods>({
  data: {
    skinClass: '',
    realmLabel: '尚未获得境界',
    conditionText: '完成第一条有效荐书即可获得「炼气」。',
    representativeQuote: '',
    distributionText: '暂无足够数据，不展示占比',
    hasHistory: false,
  },

  onShow() {
    const state = repo.getState();
    const history = state.honorHistory[0];
    this.setData({
      skinClass: state.skin === 'classic' ? '' : `skin-${state.skin}`,
      hasHistory: !!history,
      realmLabel: history ? history.afterRealm : '尚未获得境界',
      conditionText: history
        ? `${history.effectiveCount} 条有效荐书 · ${history.qualityStats.goodCount} 条良好 · 覆盖 ${history.audienceCoverage.length} 类对象`
        : '完成第一条有效荐书即可获得「炼气」。',
      representativeQuote: '',
      // 冷启动保护：没有真实分布数据时明确说明，不伪造比例
      distributionText: '暂无足够数据，不展示占比',
    });
  },

  goBack() {
    wx.navigateBack();
  },
});
