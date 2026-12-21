"use strict";
/**
 * 分享卡小程序码客户端封装。
 * 云函数失败时返回空串，由 poster 绘制文字占位，不阻断分享卡生成。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.qrSceneOf = qrSceneOf;
exports.getPosterQrLocalPath = getPosterQrLocalPath;
exports.loadQrImage = loadQrImage;
function qrSceneOf(bookId) {
    return `b_${bookId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
}
async function getPosterQrLocalPath(scene) {
    if (!scene)
        return '';
    if (typeof wx === 'undefined' || !wx.cloud)
        return '';
    try {
        const res = await wx.cloud.callFunction({
            name: 'qrcode',
            data: { scene },
        });
        const result = res && res.result;
        if (!result || !result.ok || !result.fileID) {
            console.warn('[posterQr] 云函数未返回有效 fileID:', result);
            return '';
        }
        const download = await wx.cloud.downloadFile({ fileID: result.fileID });
        if (!download || !download.tempFilePath) {
            console.warn('[posterQr] 下载小程序码失败:', download);
            return '';
        }
        return download.tempFilePath;
    }
    catch (err) {
        console.warn('[posterQr] 获取小程序码异常:', err);
        return '';
    }
}
/** 新画布用 createImage 加载，旧画布直接把本地路径交给 drawImage */
async function loadQrImage(canvas, localPath) {
    if (!localPath)
        return null;
    if (!canvas || typeof canvas.createImage !== 'function')
        return localPath;
    try {
        const image = canvas.createImage();
        await new Promise((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error('小程序码图片加载失败'));
            image.src = localPath;
        });
        return image;
    }
    catch (err) {
        return null;
    }
}
