"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const repository_1 = require("./services/repository");
App({
    globalData: {
        productName: 'AI 荐书',
    },
    onLaunch() {
        if (wx.cloud) {
            wx.cloud.init({
                env: 'book-pick-2026-d1go0q67ue516cbcb',
                traceUser: true,
            });
            // 云端恢复：失败静默，本地缓存保证离线可用
            repository_1.repo.syncNow().catch(() => undefined);
        }
    },
});
