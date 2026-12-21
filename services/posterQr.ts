/**
 * 分享卡小程序码客户端封装。
 * 云函数失败时返回空串，由 poster 绘制文字占位，不阻断分享卡生成。
 */

export function qrSceneOf(bookId: string): string {
  return `b_${bookId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
}

export async function getPosterQrLocalPath(scene: string): Promise<string> {
  if (!scene) return '';
  if (typeof wx === 'undefined' || !wx.cloud) return '';

  try {
    const res: any = await wx.cloud.callFunction({
      name: 'qrcode',
      data: { scene },
    });
    const result = res && res.result;
    if (!result || !result.ok || !result.fileID) {
      console.warn('[posterQr] 云函数未返回有效 fileID:', result);
      return '';
    }

    const download: any = await wx.cloud.downloadFile({ fileID: result.fileID });
    if (!download || !download.tempFilePath) {
      console.warn('[posterQr] 下载小程序码失败:', download);
      return '';
    }
    return download.tempFilePath;
  } catch (err) {
    console.warn('[posterQr] 获取小程序码异常:', err);
    return '';
  }
}

/** 新画布用 createImage 加载，旧画布直接把本地路径交给 drawImage */
export async function loadQrImage(canvas: any, localPath: string): Promise<any> {
  if (!localPath) return null;
  if (!canvas || typeof canvas.createImage !== 'function') return localPath;

  try {
    const image = canvas.createImage();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('小程序码图片加载失败'));
      image.src = localPath;
    });
    return image;
  } catch (err) {
    return null;
  }
}
