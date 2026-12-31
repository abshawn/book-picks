"use strict";
/**
 * 封面上传 · 云存储
 *
 * 失败不阻断主流程：返回本地临时路径，仍可提交荐书（只是不跨设备同步封面）。
 * 路径规则纯函数化，便于本地单测。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.coverCloudPath = coverCloudPath;
exports.extOf = extOf;
exports.chooseCover = chooseCover;
exports.uploadCover = uploadCover;
exports.toDisplayUrl = toDisplayUrl;
exports.saveManualCoverLocal = saveManualCoverLocal;
/** 云存储路径：covers/<用户标识>/<业务Id>.<扩展名> */
function coverCloudPath(owner, businessId, ext) {
    const safeOwner = (owner || 'me').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'me';
    const safeId = (businessId || 'draft').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'draft';
    const safeExt = /^\.[a-zA-Z0-9]{1,8}$/.test(ext) ? ext.toLowerCase() : '.jpg';
    return `covers/${safeOwner}/${safeId}${safeExt}`;
}
function extOf(filePath) {
    const match = /\.([a-zA-Z0-9]+)$/.exec(filePath || '');
    return match ? `.${match[1].toLowerCase()}` : '.jpg';
}
/** 选择图片，取消时返回空串 */
function chooseCover() {
    return new Promise((resolve) => {
        wx.chooseMedia({
            count: 1,
            mediaType: ['image'],
            sourceType: ['album', 'camera'],
            success: (res) => {
                const files = res && res.tempFiles;
                resolve(files && files[0] && files[0].tempFilePath ? files[0].tempFilePath : '');
            },
            fail: () => resolve(''),
        });
    });
}
/** 上传到云存储；失败时降级为本地路径 */
async function uploadCover(filePath, businessId, owner = 'me') {
    if (!filePath)
        return { ok: false, path: '', message: '未选择图片' };
    if (typeof wx === 'undefined' || !wx.cloud) {
        return { ok: false, path: filePath, message: '云开发不可用，保留本地图片' };
    }
    let uploadPath = filePath;
    try {
        const compressed = await wx.compressImage({ src: filePath, quality: 80 });
        uploadPath = (compressed && compressed.tempFilePath) || filePath;
    }
    catch (err) {
        // 压缩失败直接用原图
    }
    try {
        const res = await wx.cloud.uploadFile({
            cloudPath: coverCloudPath(owner, businessId, extOf(filePath)),
            filePath: uploadPath,
        });
        if (res && res.fileID)
            return { ok: true, path: res.fileID, message: '' };
        return { ok: false, path: filePath, message: '上传未返回 fileID' };
    }
    catch (err) {
        return {
            ok: false,
            path: filePath,
            message: (err && err.message) || '上传失败，已保留本地图片',
        };
    }
}
/** cloud:// 转临时 https 链接，供 canvas 使用；失败返回原值 */
async function toDisplayUrl(path) {
    if (!path || path.indexOf('cloud://') !== 0)
        return path;
    if (typeof wx === 'undefined' || !wx.cloud)
        return path;
    try {
        const res = await wx.cloud.getTempFileURL({ fileList: [path] });
        const file = res && res.fileList && res.fileList[0];
        return file && file.tempFileURL ? file.tempFileURL : path;
    }
    catch (err) {
        return path;
    }
}
/** Local-first manual cover: compress a separately selected cover and persist it; no network. */
async function saveManualCoverLocal(filePath) {
    if (!filePath)
        throw new Error('未选择图片');
    let path = filePath;
    try {
        const compressed = await wx.compressImage({ src: filePath, quality: 75 });
        path = compressed?.tempFilePath || filePath;
    }
    catch (_) { }
    return new Promise((resolve, reject) => wx.getFileSystemManager().saveFile({ tempFilePath: path, success: r => resolve(r.savedFilePath), fail: () => reject(new Error('封面本机保存失败，请重试')) }));
}
