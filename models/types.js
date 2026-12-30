"use strict";
/**
 * 数据模型 · 对齐《荐书小程序 PRD V0.1》第六节数据字典
 * 与《level-rules》《quality-evaluation》《honor-system》规则附件。
 *
 * 设计约束：结构与存储实现无关。当前用本地 Storage，后续切云开发集合时
 * 只替换 services/repository.ts，页面与业务规则不改（PRD 待决事项 B）。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SKIN_LABELS = exports.AUDIENCE_LABELS = void 0;
exports.AUDIENCE_LABELS = {
    self: '自己',
    friend: '朋友',
    parent: '爸妈',
    child: '孩子',
    partner: '爱人',
};
exports.SKIN_LABELS = {
    classic: '典雅荣誉风',
    oriental: '东方修仙风',
    minimal: '现代极简风',
};
