"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.nativeOcrAvailable = nativeOcrAvailable;
exports.chooseScreenshot = chooseScreenshot;
exports.canvasNode = canvasNode;
exports.imageInfo = imageInfo;
exports.readScreenshot = readScreenshot;
exports.runNativeOcr = runNativeOcr;
exports.parseNativeScan = parseNativeScan;
exports.validCoverCrop = validCoverCrop;
exports.saveLocalCoverCrop = saveLocalCoverCrop;
/** Native VisionKit image OCR. No upload, HTTP request, or cloud function.
 * See official photo-ocr-detect example: mode 2 receives local RGBA pixels.
 */
const coverSuggest_1 = require("./coverSuggest");
const metadataParser_1 = require("./metadataParser");
const coverPhoto_1 = require("./coverPhoto");
function nativeOcrAvailable(api = wx) {
    return typeof api.createVKSession === 'function' && typeof api.createOffscreenCanvas === 'function';
}
function chooseScreenshot(api = wx, mode = 'detail') {
    return new Promise(resolve => api.chooseMedia({
        count: 1, mediaType: ['image'], sourceType: mode === 'photo' ? ['album', 'camera'] : ['album'], sizeType: ['original'],
        success: (res) => resolve(res?.tempFiles?.[0]?.tempFilePath || ''),
        fail: () => resolve(''),
    }));
}
function withTimeout(fn, ms = 10000) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('操作超时，请重试或手动录入')), ms);
        try {
            fn(value => { clearTimeout(timer); resolve(value); }, err => { clearTimeout(timer); reject(err); });
        }
        catch (err) {
            clearTimeout(timer);
            reject(err);
        }
    });
}
function canvasNode(id, api = wx) {
    return withTimeout((resolve, reject) => api.createSelectorQuery().select(id).node().exec((items) => {
        if (items && items[0] && items[0].node)
            resolve(items[0].node);
        else
            reject(new Error('当前环境不支持原生画布'));
    }));
}
function imageInfo(path, api = wx) {
    return withTimeout((resolve, reject) => api.getImageInfo({ src: path, success: resolve, fail: () => reject(new Error('图片读取失败')) }));
}
function canvasImage(canvas, path) {
    return withTimeout((resolve, reject) => {
        const image = canvas.createImage();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('图片解码失败'));
        image.src = path;
    });
}
async function readScreenshot(path, api = wx) {
    if (!nativeOcrAvailable(api))
        throw new Error('当前微信版本不支持原生图片识别，请手动录入');
    const info = await imageInfo(path, api);
    if (!(info.width > 0 && info.height > 0))
        throw new Error('图片尺寸无效');
    // Cap memory while retaining enough resolution for typical mobile detail screenshots.
    const scale = Math.min(1, 2400 / Math.max(info.width, info.height));
    const width = Math.max(1, Math.round(info.width * scale));
    const height = Math.max(1, Math.round(info.height * scale));
    const canvas = api.createOffscreenCanvas({ type: '2d', width, height });
    const ctx = canvas.getContext('2d');
    if (!ctx)
        throw new Error('无法读取原生图片像素');
    const image = await canvasImage(canvas, path);
    ctx.drawImage(image, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height).data;
    return { data: new Uint8ClampedArray(data), width, height, sourceWidth: info.width, sourceHeight: info.height };
}
function nativeError(status) {
    if (status === 104)
        return '未获得所需权限，请检查微信权限或手动录入';
    if (status === 112)
        return '小程序隐私声明尚未配置原生识别权限，请手动录入';
    return '当前设备或微信版本暂不支持原生识别，请手动录入';
}
/** Start, listen, pump the frame loop and release the native session on every exit. */
function runNativeOcr(image, canvas, api = wx, timeoutMs = 12000) {
    let cancel = () => { };
    const promise = new Promise((resolve, reject) => {
        let session;
        let pendingFrame;
        let settled = false;
        let timeout;
        let settleAnchor;
        let best = '';
        const finish = (text, error) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timeout);
            if (settleAnchor)
                clearTimeout(settleAnchor);
            if (session) {
                try {
                    if (pendingFrame !== undefined && typeof session.cancelAnimationFrame === 'function')
                        session.cancelAnimationFrame(pendingFrame);
                }
                catch (_) { }
                try {
                    if (typeof session.off === 'function') {
                        session.off('updateAnchors', onAnchors);
                        session.off('addAnchors', onAnchors);
                    }
                }
                catch (_) { }
                try {
                    session.stop();
                }
                catch (_) { }
                try {
                    session.destroy();
                }
                catch (_) { }
            }
            if (error)
                reject(error);
            else
                resolve(text || '');
        };
        function onAnchors(anchors) {
            if (settled || !Array.isArray(anchors))
                return;
            // Official still-image mode returns whole text on the first anchor. Prefer it;
            // fall back to visible subtext/text fragments if a platform returns fragments.
            const whole = typeof anchors[0]?.text === 'string' ? anchors[0].text.trim() : '';
            const parts = anchors.map(a => typeof a?.subtext === 'string' ? a.subtext.trim() : typeof a?.text === 'string' ? a.text.trim() : '').filter(Boolean);
            const joined = Array.from(new Set(parts)).join('\n');
            const candidate = whole.length >= joined.length ? whole : joined;
            if (candidate.length > best.length)
                best = candidate;
            if (best) {
                if (settleAnchor)
                    clearTimeout(settleAnchor);
                settleAnchor = setTimeout(() => finish(best), 500);
            }
        }
        cancel = () => finish(undefined, new Error('已停止识别，可重新选择或手动录入'));
        timeout = setTimeout(() => finish(best || undefined, best ? undefined : new Error('识别超时或未读取到文字，请换图或手动录入')), timeoutMs);
        try {
            if (!nativeOcrAvailable(api) || !canvas)
                throw new Error('当前微信版本不支持原生图片识别');
            canvas.width = 16;
            canvas.height = 16;
            const gl = canvas.getContext('webgl');
            if (!gl)
                throw new Error('设备原生画布不可用');
            session = api.createVKSession({ track: { OCR: { mode: 2 } }, version: 'v1', gl });
            if (!session || typeof session.runOCR !== 'function')
                throw new Error('当前设备不支持原生图片识别');
            session.start((status) => {
                if (settled)
                    return;
                if (status) {
                    finish(undefined, new Error(nativeError(status)));
                    return;
                }
                try {
                    session.on('updateAnchors', onAnchors);
                    session.on('addAnchors', onAnchors);
                    const frame = () => {
                        if (settled)
                            return;
                        try {
                            if (typeof session.getVKFrame === 'function')
                                session.getVKFrame(canvas.width, canvas.height);
                            if (!settled && typeof session.requestAnimationFrame === 'function')
                                pendingFrame = session.requestAnimationFrame(frame);
                        }
                        catch (_) { /* OCR still may deliver its text event */ }
                    };
                    if (typeof session.requestAnimationFrame === 'function')
                        pendingFrame = session.requestAnimationFrame(frame);
                    session.runOCR({ frameBuffer: image.data.buffer, width: image.width, height: image.height });
                }
                catch (err) {
                    finish(undefined, err);
                }
            });
        }
        catch (err) {
            finish(undefined, err);
        }
    });
    return { promise, cancel: () => cancel() };
}
function parseNativeScan(rawText, image, hint, mode = 'detail') {
    const metadata = mode === 'photo' ? (0, coverPhoto_1.parseCoverPhoto)(rawText, hint) : (0, metadataParser_1.parseBookMetadataFromOcr)(rawText, hint);
    const suggestion = mode === 'photo' ? { rect: { x: .06, y: .06, w: .88, h: .88 }, confidence: 'low', reason: '实体书封照片，请手动框选书封；不包含桌面或手。' } : (0, coverSuggest_1.suggestCoverRect)(image, []);
    if (mode === 'detail' && suggestion.multiple) {
        metadata.reviewIssue = 'multiple_results';
        metadata.author.value = metadata.press.value = metadata.year.value = metadata.isbn.value = '';
        metadata.title.value = hint.trim();
    }
    return { rawText, metadata, suggestion };
}
function validCoverCrop(rect, mode = 'detail') {
    const r = (0, coverSuggest_1.normalizeCropRect)(rect);
    return mode === 'photo' ? r.w * r.h <= .97 && r.w <= .99 && r.h <= .99 : r.w * r.h <= .55 && r.w < .92 && r.h < .96;
}
/** Save only an explicitly confirmed bounded crop (never copy the screenshot file). */
async function saveLocalCoverCrop(path, rect, canvas, api = wx, mode = 'detail') {
    if (!validCoverCrop(rect, mode))
        throw new Error('请选择单本书封，不能保存整张截图');
    const r = (0, coverSuggest_1.normalizeCropRect)(rect);
    const info = await imageInfo(path, api);
    const sx = Math.round(r.x * info.width), sy = Math.round(r.y * info.height);
    const sw = Math.max(1, Math.min(info.width - sx, Math.round(r.w * info.width)));
    const sh = Math.max(1, Math.min(info.height - sy, Math.round(r.h * info.height)));
    const scale = Math.min(1, 600 / Math.max(sw, sh));
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const image = await canvasImage(canvas, path);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const temp = await withTimeout((resolve, reject) => api.canvasToTempFilePath({
        canvas, fileType: 'jpg', quality: .8,
        x: 0, y: 0, width: canvas.width, height: canvas.height, destWidth: canvas.width, destHeight: canvas.height,
        success: (out) => resolve(out.tempFilePath),
        fail: () => reject(new Error('封面裁切失败，可选择不保存封面')),
    }));
    if (!temp || temp === path)
        throw new Error('未生成独立裁切图片');
    return withTimeout((resolve, reject) => api.getFileSystemManager().saveFile({
        tempFilePath: temp,
        success: (result) => result.savedFilePath && result.savedFilePath !== path ? resolve(result.savedFilePath) : reject(new Error('书封保存失败')),
        fail: () => reject(new Error('本地书封保存失败，可不保存封面')),
    }));
}
