"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const cloudSync_1 = require("./services/cloudSync");
const repository_1 = require("./services/repository");
App({
    globalData: {
        productName: 'AI 荐书',
    },
    onLaunch() {
        try {
            if (wx.cloud) {
                wx.cloud.init({
                    env: 'book-pick-2026-d1go0q67ue516cbcb',
                    traceUser: false,
                });
                // 云端恢复：失败静默，本地缓存保证离线可用
                if ((0, cloudSync_1.readSyncMeta)().enabled)
                    repository_1.repo.syncNow().catch(() => undefined);
            }
        }
        catch (_) { /* Cloud unavailable must not interrupt local use. */ }
    },
});
