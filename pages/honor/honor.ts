import { repo } from '../../services/repository';
import { REALM_RULES } from '../../constants/rules';
import { formatDate } from '../../services/utils';
import { applySkinChrome } from '../../services/skin';

interface ConditionRow { label: string; value: string; achieved: boolean; }

interface HonorData {
  skinClass: string;
  realmLabel: string;
  sealLabel: string;
  conditionText: string;
  representativeQuote: string;
  distributionText: string;
  hasHistory: boolean;
  conditionRows: ConditionRow[];
  achievementDate: string;
  ruleVersion: string;
  grantStatus: string;
  ritualKicker: string;
  ritualTitle: string;
  ritualDesc: string;
}

interface HonorMethods {
  goBack(): void;
  goShare(): void;
}

Page<HonorData, HonorMethods>({
  data: {
    skinClass: '',
    realmLabel: '尚未获得境界',
    sealLabel: '未起步',
    conditionText: '完成第一条有效荐书即可获得「炼气」。',
    representativeQuote: '',
    distributionText: '暂无足够数据，不展示占比',
    hasHistory: false,
    conditionRows: [],
    achievementDate: '',
    ruleVersion: '',
    grantStatus: '',
    ritualKicker: '',
    ritualTitle: '',
    ritualDesc: '',
  },

  onShow() {
    const state = repo.getState();
    applySkinChrome(state.skin || 'classic');
    const history = state.honorHistory[0];
    const snapshot = history && history.snapshot ? history.snapshot : {};
    const qualityStats = history && history.qualityStats ? history.qualityStats : { goodCount: 0, excellentCount: 0, averageScore: 0 };
    const audienceCoverage = history && Array.isArray(history.audienceCoverage) ? history.audienceCoverage : [];
    const promotionBooks = history ? (state.books || []).filter((b) => b.validityStatus === 'valid' && b.createdAt <= history.promotedAt) : [];
    const promotionMonths = new Set(promotionBooks.map((b) => {
      const date = new Date(b.createdAt);
      return `${date.getFullYear()}-${date.getMonth()}`;
    })).size;
    const targetIndex = history && Number.isInteger(Number(snapshot.ruleIndex)) ? Number(snapshot.ruleIndex) : history ? REALM_RULES.findIndex((r) => r.realm === history.afterRealm) : -1;
    const target = targetIndex >= 0 ? REALM_RULES[targetIndex] : undefined;
    const representative = history
      ? (state.books || []).filter((b) => b.validityStatus === 'valid' && !!b.reason && b.createdAt <= history.promotedAt).sort((a, b) => b.createdAt - a.createdAt)[0]
      : undefined;
    this.setData({
      skinClass: `skin-${state.skin}`,
      hasHistory: !!history,
      conditionRows: history && target ? [
        { label: '累计有效荐书', value: `${history.effectiveCount} / ${target.effectiveCount} 条`, achieved: history.effectiveCount >= target.effectiveCount },
        ...(target.minQualityBand !== '不设门槛' ? [{ label: '质量门槛', value: target.minQualityBand, achieved: true }] : []),
        ...(target.goodCount ? [{ label: '达到良好', value: `${qualityStats.goodCount} / ${target.goodCount} 条`, achieved: qualityStats.goodCount >= target.goodCount }] : []),
        ...(target.excellentCount ? [{ label: '达到优秀', value: `${qualityStats.excellentCount} / ${target.excellentCount} 条`, achieved: qualityStats.excellentCount >= target.excellentCount }] : []),
        ...(target.minQualityBand.includes('优秀') ? [{ label: '平均质量分', value: `${qualityStats.averageScore} / 85 分`, achieved: qualityStats.averageScore >= 85 }] : []),
        ...(target.audienceCoverage ? [{ label: '推荐对象覆盖', value: `${audienceCoverage.length} / ${target.audienceCoverage} 类`, achieved: audienceCoverage.length >= target.audienceCoverage }] : []),
        ...(target.distinctMonths ? [{ label: '持续荐书', value: `${promotionMonths} / ${target.distinctMonths} 个自然月`, achieved: promotionMonths >= target.distinctMonths }] : []),
      ] : [],
      achievementDate: history && history.promotedAt ? formatDate(history.promotedAt) : '',
      ruleVersion: history ? history.ruleVersion : '',
      grantStatus: history ? (snapshot.officiallyGranted === false ? '规则基线预评估 · 待正式开放' : '已授予') : '尚未获得',
      realmLabel: history ? history.afterRealm : '尚未获得境界',
      sealLabel: history ? history.afterRealm : '未起步',
      conditionText: history
        ? `${snapshot.conditionText || `${history.effectiveCount} 条有效荐书`} · 均分 ${qualityStats.averageScore} 分 · 覆盖 ${audienceCoverage.length} 类对象 · 规则 ${history.ruleVersion || '历史版本'}`
        : '完成第一条有效荐书即可获得「炼气」。',
      representativeQuote: representative ? `《${representative.title}》：「${representative.reason}」` : '',
      ritualKicker: history ? (history.afterRealm === '大乘' || history.afterRealm === '仙人' ? '里程碑晋升 · 仪式存档' : '成长留痕 · 境界达成') : '',
      ritualTitle: history ? `已步入「${history.afterRealm}」` : '',
      ritualDesc: history
        ? (history.afterRealm === '大乘' || history.afterRealm === '仙人'
          ? '你的持续荐书与思考已达成高阶境界，这份证书与当时的代表理由会永久保存在你的荣誉档案中。'
          : '每一次认真写下的推荐理由，都会沉淀在你的成长时间轴里。境界永久保留，不降级。')
        : '',
      // 冷启动保护：没有真实分布数据时明确说明，不伪造比例
      distributionText: '暂无足够数据，不展示占比',
    });
  },

  goBack() {
    wx.navigateBack();
  },

  goShare() {
    wx.setStorageSync('posterExpression', 'profile');
    wx.navigateTo({ url: '/pages/posters/posters' });
  },
});
