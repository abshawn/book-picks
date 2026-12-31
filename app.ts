import { readSyncMeta } from './services/cloudSync';
import { repo } from './services/repository';

App<IAppOption>({
  globalData: {
    productName: 'AI 荐书',
  },
  onLaunch() {
    try { if (wx.cloud) {
      wx.cloud.init({
        env: 'book-pick-2026-d1go0q67ue516cbcb',
        traceUser: false,
      });
      // 云端恢复：失败静默，本地缓存保证离线可用
      if(readSyncMeta().enabled)repo.syncNow().catch(() => undefined);
    } } catch (_) { /* Cloud unavailable must not interrupt local use. */ }
  },
});
