import { SKIN_LABELS, Skin } from '../../models/types';
import { repo } from '../../services/repository';
import { readSyncMeta } from '../../services/cloudSync';
import { formatDate } from '../../services/utils';

interface ProfileData {
  skinClass: string;
  skinLabel: string;
  skins: Array<{ key: Skin; label: string }>;
  skinIndex: number;
  nickName: string;
  realmLabel: string;
  effectiveCount: number;
  goodCount: number;
  honorCount: number;
  joinedDays: number;
  pendingText: string;
  syncText: string;
  syncing: boolean;
}

interface ProfileMethods {
  onSkinChange(e: any): void;
  goHonor(): void;
  onSync(): void;
}

Page<ProfileData, ProfileMethods>({
  data: {
    skinClass: '',
    skinLabel: '典雅荣誉风',
    skins: [
      { key: 'classic', label: SKIN_LABELS.classic },
      { key: 'oriental', label: SKIN_LABELS.oriental },
      { key: 'minimal', label: SKIN_LABELS.minimal },
    ],
    skinIndex: 0,
    nickName: '',
    realmLabel: '尚未起步',
    effectiveCount: 0,
    goodCount: 0,
    honorCount: 0,
    joinedDays: 0,
    pendingText: '独立采纳、同行者、年度荣誉、全局限量编号等：待开放（缺少真实数据）',
    syncText: '尚未同步',
    syncing: false,
  },

  onShow() {
    const state = repo.getState();
    const skin = state.skin;
    const index = this.data.skins.findIndex((s) => s.key === skin);
    const effectiveCount = state.books.filter((b) => b.validityStatus === 'valid').length;
    const goodCount = state.reviews.filter((r) => r.totalScore >= 70).length;
    const syncMeta = readSyncMeta();
    const syncText = syncMeta.lastError
      ? `上次同步失败：${syncMeta.lastError}`
      : syncMeta.lastSyncAt
        ? `上次同步 ${formatDate(syncMeta.lastSyncAt)}`
        : '尚未同步';
    this.setData({
      skinClass: skin === 'classic' ? '' : `skin-${skin}`,
      skinLabel: SKIN_LABELS[skin] || SKIN_LABELS.classic,
      skinIndex: index >= 0 ? index : 0,
      nickName: state.profile.nickName || '',
      realmLabel: state.honorHistory.length ? state.honorHistory[0].afterRealm : '尚未起步',
      effectiveCount,
      goodCount,
      honorCount: state.honors.filter((h) => h.displayStatus === 'achieved').length,
      joinedDays: Math.max(1, Math.floor((Date.now() - state.profile.joinedAt) / 86400000) + 1),
      syncText,
    });
  },

  onSkinChange(e: any) {
    const index = Number(e.detail.value);
    const skin = this.data.skins[index].key;
    repo.setSkin(skin);
    this.setData({
      skinIndex: index,
      skinClass: skin === 'classic' ? '' : `skin-${skin}`,
      skinLabel: SKIN_LABELS[skin],
    });
  },

  goHonor() {
    wx.navigateTo({ url: '/pages/honor/honor' });
  },

  async onSync() {
    if (this.data.syncing) return;
    this.setData({ syncing: true, syncText: '正在同步…' });
    const meta = await repo.syncNow();
    this.setData({
      syncing: false,
      syncText: meta.lastError
        ? `同步失败：${meta.lastError}`
        : `已同步 ${formatDate(meta.lastSyncAt || Date.now())}`,
    });
    wx.showToast({
      title: meta.lastError ? '云端不可用，已保留本地数据' : '同步完成',
      icon: 'none',
    });
  },
});
