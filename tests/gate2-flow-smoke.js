'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const root = path.resolve(__dirname, '..');
const storage = new Map();
global.wx = {
  getStorageSync: (k) => storage.get(k) || '', setStorageSync: (k, v) => storage.set(k, v),
  removeStorageSync: (k) => storage.delete(k), switchTab: (o) => { global.lastUrl = o.url; }, navigateTo: (o)=>{global.lastUrl=o.url;},
  setNavigationBarColor: (o) => { global.navChrome = o; }, setBackgroundColor: (o) => { global.pageChrome = o; }, setTabBarStyle: (o) => { global.tabChrome = o; },
  showToast: () => {}, cloud: null,
};
let page;
global.Page = (definition) => { page = definition; };
require(path.join(root, 'pages/index/index.js'));
const indexCtx = { ...page, data: { ...page.data }, setData(p) { Object.assign(this.data, p); }, applyNavBar() {} };
for (const [audience, index] of [['child', 3], ['parent', 2], ['friend', 1]]) {
  indexCtx.goRecommendFor({ currentTarget: { dataset: { audience } } });
  assert.equal(storage.get('recommendAudience'), audience);
  assert.equal(global.lastUrl, '/pages/recommend/recommend');
}

require(path.join(root, 'pages/recommend/recommend.js'));
const recommendDef = page;
require(path.join(root, 'pages/posters/posters.js'));
const postersDef = page;
assert.ok(fs.readFileSync(path.join(root, 'pages/posters/posters.wxml'), 'utf8').includes('template-grid'));
assert.equal(postersDef.data.templates.length, 10);
assert.deepEqual(postersDef.data.templates.map((t) => t.name), ['2027 好书榜', '最值得读的一本书', '荐书官榜单', '我的荐书单', '想读清单', '年度最佳清单', '给朋友的荐书单', '给爸妈的荐书单', '给孩子的荐书单', '荐书官身份卡']);
const posterFixtureBooks = ['friend', 'parent', 'child'].map((audience) => ({ id: audience, title: audience, author: 'Writer', audience }));
const postersCtx = { ...postersDef, data: { ...postersDef.data, allBooks: posterFixtureBooks }, setData(p) { Object.assign(this.data, p); } };
assert.equal(postersCtx.templateAvailability('t3', []).available, false);
assert.equal(postersCtx.templateAvailability('t7', []).available, false);
assert.equal(postersCtx.templateAvailability('t1', []).available, false);
postersCtx.onTemplateChange({ currentTarget: { dataset: { index: 6 } } });
assert.equal(postersCtx.data.books.length, 1); assert.equal(postersCtx.data.books[0].audienceText, '朋友'); assert.equal(postersCtx.data.templateAvailable, true);
postersCtx.onTemplateChange({ currentTarget: { dataset: { index: 4 } } });
assert.equal(postersCtx.data.templateAvailable, false); assert.ok(postersCtx.data.templateMessage.includes('独立数据来源'));
postersCtx.data.posterPath = 'stale-image';
postersCtx.onExpressionChange({ currentTarget: { dataset: { value: 'question' } } });
assert.equal(postersCtx.data.posterPath, ''); assert.equal(postersCtx.data.previewDirty, true);
require(path.join(root, 'pages/honor/honor.js'));
page.goShare();
assert.equal(storage.get('posterExpression'), 'profile');
assert.equal(global.lastUrl, '/pages/posters/posters');
const { drawPoster } = require(path.join(root, 'services/poster.js'));
function canvasCapture() {
  const labels = []; const colors = [];
  return { labels, colors, clearRect() {}, fillRect() { colors.push(this.fillStyle); }, fillText(t) { labels.push(String(t)); }, measureText(t) { return { width: String(t).length * 12 }; }, drawImage() {} };
}
const sampleBook = { title: 'Sample', author: 'Writer', reason: 'Because this book helps readers think about real choices.', question: 'What choice matters?', audience: 'friend' };
const classicCanvas = canvasCapture();
drawPoster(classicCanvas, 750, 1000, sampleBook, { showRealm: true, showHonor: true, realmLabel: '炼气', honorLabel: '提问匠人', templateId: 't1', skin: 'classic', expression: 'question' });
const orientalCanvas = canvasCapture();
drawPoster(orientalCanvas, 750, 1000, sampleBook, { showRealm: true, showHonor: true, realmLabel: '炼气', honorLabel: '提问匠人', templateId: 't1', skin: 'oriental', expression: 'question' });
assert.ok(classicCanvas.labels.includes('What choice matters?'));
assert.notDeepEqual(classicCanvas.colors, orientalCanvas.colors);
const profileCanvas = canvasCapture();
drawPoster(profileCanvas, 750, 1000, sampleBook, { showRealm: true, showHonor: true, realmLabel: '炼气', honorLabel: '提问匠人', templateId: 't1', skin: 'minimal', expression: 'profile', ownerName: 'Reader' });
assert.ok(profileCanvas.labels.includes('Reader荐书档案'));
const listCanvas = canvasCapture();
drawPoster(listCanvas, 750, 1000, sampleBook, { showRealm: false, showHonor: false, realmLabel: '炼气', honorLabel: '', templateId: 't2', skin: 'classic', listBooks: [sampleBook, { ...sampleBook, title: 'Second' }] });
assert.ok(listCanvas.labels.includes('展示 2 / 2 本真实荐书'));
assert.ok(listCanvas.labels.some((label) => label.includes('Second')));
const badgeCanvas = canvasCapture();
drawPoster(badgeCanvas, 750, 1000, sampleBook, { showRealm: true, showHonor: true, realmLabel: '炼气', honorLabel: '提问匠人', templateId: 't10', skin: 'oriental', ownerName: 'Reader' });
assert.ok(badgeCanvas.labels.includes('Reader · 荐书官身份卡'));
const repo = require(path.join(root, 'services/repository.js')).repo;
const { reviewBook } = require(path.join(root, 'services/reviewer.js'));
repo.reset();
repo.addBook({ id: 'representative', title: 'Source Book', author: 'Source Author', reason: '这本书帮我理解了制度背后的成因。', question: '', realm: '进阶', audience: 'friend', topic: '', coverPath: '', ownerName: '', createdAt: 800, validityStatus: 'valid' });
repo.addHonorHistory({ id: 'history', beforeRealm: '炼气', afterRealm: '金丹', effectiveCount: 3, qualityStats: { goodCount: 2, excellentCount: 0, averageScore: 75 }, audienceCoverage: ['self', 'friend'], ruleVersion: 'realm-v1.0', promotedAt: 1000, snapshot: { conditionText: '3 条有效荐书，2 条良好', ruleIndex: 1, officiallyGranted: true } });
const honorCtx = { ...page, data: { ...page.data }, setData(p) { Object.assign(this.data, p); } };
honorCtx.onShow();
assert.ok(honorCtx.data.conditionRows.some((row) => row.label === '累计有效荐书' && row.value === '3 / 3 条'));
assert.ok(honorCtx.data.representativeQuote.includes('Source Book'));
repo.addHonor({ id: 'professional-1', name: '提问匠人·初阶', category: 'professional', conditionText: '3 条合格提问', contributionText: '3 条真实记录', displayStatus: 'achieved', achievedAt: 1000 });
postersCtx.onShow();
assert.equal(postersCtx.data.professionalHonors.length, 1); assert.equal(postersCtx.data.honorLabel, '');
postersCtx.onHonorChange({ detail: { value: 0 } });
assert.equal(postersCtx.data.honorLabel, '提问匠人·初阶');
assert.deepEqual(repo.getState().honorPicks, ['professional-1']);
repo.setSkin('oriental'); postersCtx.onShow();
assert.equal(global.tabChrome.selectedColor, '#8F382B');
const draftCtx = { ...recommendDef, data: { ...recommendDef.data }, setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); } };
draftCtx.onFieldInput({ currentTarget: { dataset: { field: 'reason' } }, detail: { value: '我喜欢这本书，它让我思考。' } });
assert.equal(storage.get('recommendDraft').reason, '我喜欢这本书，它让我思考。');
draftCtx.resetForm();
assert.equal(storage.has('recommendDraft'), false);
storage.set('recommendDraft', { title: 'Saved', author: 'Writer', reason: 'Saved draft', question: '', audience: 'friend', realmTagIndex: 2, coverLocalPath: '', coverPath: '' });
storage.set('recommendAudience', 'child');
const restoreCtx = { ...recommendDef, data: { ...recommendDef.data }, setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); } };
restoreCtx.onShow();
assert.equal(restoreCtx.data.title, 'Saved'); assert.equal(restoreCtx.data.audienceIndex, 3);
assert.equal(storage.has('recommendAudience'), false);
storage.delete('recommendDraft');
function submit(reason, historyReasons = []) {
  repo.reset();
  historyReasons.forEach((r, i) => repo.addBook({ id: `old-${i}`, title: `Old ${i}`, author: 'Author', reason: r, question: '', realm: '進階', audience: 'friend', topic: '', coverPath: '', ownerName: '', createdAt: i + 1, validityStatus: 'valid' }));
  const ctx = { ...recommendDef, data: { ...recommendDef.data, title: 'A Real Book', author: 'A Writer', press: 'A Publisher', reason, question: '', audienceIndex: 1, phase: 'editing' }, setData(p) { Object.assign(this.data, p); } };
  return ctx.onSubmit().then(() => ({ ctx, state: repo.getState() }));
}
(async () => {
  const validText = '书中写出制度背后的原因，让我重新思考生活中的选择。';
  const sample = { id: 'x', title: 'A Real Book', author: 'A Writer', reason: validText, question: '', audience: 'friend' };
  const valid = reviewBook(sample);
  assert.equal(valid.validity.status, 'valid'); assert.ok(valid.review);
  const revise = reviewBook(sample, [validText]);
  assert.equal(revise.validity.status, 'needs_revision'); assert.equal(revise.review, null);
  const human = reviewBook({ ...sample, reason: '有帮助' });
  assert.equal(human.validity.status, 'manual_review'); assert.equal(human.review, null);

  let out = await submit(validText);
  assert.equal(out.ctx.data.resultMode, 'passed'); assert.equal(out.ctx.data.validityStatus, 'valid');
  assert.equal(out.state.books.length, 1); assert.equal(out.state.reviews.length, 1); assert.ok(out.state.honors.length > 0);
  const { deriveHonors } = require(path.join(root, 'services/honor.js'));
  assert.equal(deriveHonors(out.state).newHonors.length, 0);
  out = await submit(validText, [validText]);
  assert.equal(out.ctx.data.resultMode, 'revise'); assert.equal(out.ctx.data.validityStatus, 'needs_revision');
  assert.equal(out.ctx.data.reviewView, null); assert.equal(out.state.books.length, 1); assert.equal(out.state.reviews.length, 0); assert.equal(out.state.honors.length, 0);
  out = await submit('有帮助');
  assert.equal(out.ctx.data.resultMode, 'human'); assert.equal(out.ctx.data.validityStatus, 'manual_review');
  assert.equal(out.ctx.data.reviewView, null); assert.equal(out.state.books.length, 0); assert.equal(out.state.reviews.length, 0); assert.equal(out.state.honors.length, 0);
  out = await submit('加微信领取优惠');
  assert.equal(out.ctx.data.resultMode, 'invalid'); assert.equal(out.ctx.data.validityStatus, 'invalid');
  assert.equal(out.state.books.length, 0); assert.equal(out.state.reviews.length, 0); assert.equal(out.state.honors.length, 0);
  console.log('PASS  Gate2 shortcut audience handoff (3 destinations)');
  console.log('PASS  local draft save and explicit clear');
  console.log('PASS  empty data-source templates stay unavailable; poster skin/expression affect Canvas drawing');
  console.log('PASS  self-selected professional honor persists to existing honorPicks data');
  console.log('PASS  valid saves one book/review and reaches score path');
  console.log('PASS  honor derivation is idempotent after a valid submission');
  console.log('PASS  invalid/needs_revision/manual_review reach correct UI; only valid saves/scored/derives honors');

  // 相册保存三路径：成功 / 授权被拒引导去设置 / 其他失败普通提示
  const albumCtx = { ...postersDef, data: { ...postersDef.data, posterPath: 'temp-file' }, setData(p) { Object.assign(this.data, p); } };
  const calls = { toast: [], modal: [], opened: 0, saved: null };
  global.wx.saveImageToPhotosAlbum = (o) => { calls.saved = o.filePath; o.success && o.success(); };
  global.wx.showToast = (o) => calls.toast.push(o.title);
  global.wx.showModal = (o) => { calls.modal.push(o); o.success && o.success({ confirm: true }); };
  global.wx.openSetting = () => { calls.opened++; };
  albumCtx.saveToAlbum();
  assert.equal(calls.saved, 'temp-file');
  assert.ok(calls.toast.includes('已保存到相册'));

  global.wx.saveImageToPhotosAlbum = (o) => o.fail && o.fail({ errMsg: 'saveImageToPhotosAlbum:fail auth deny' });
  calls.modal.length = 0; calls.opened = 0;
  albumCtx.saveToAlbum();
  assert.equal(calls.modal.length, 1);
  assert.equal(calls.modal[0].title, '需要相册权限');
  assert.equal(calls.opened, 1, '授权被拒必须引导用户去设置页');

  global.wx.saveImageToPhotosAlbum = (o) => o.fail && o.fail({ errMsg: 'saveImageToPhotosAlbum:fail file not found' });
  calls.modal.length = 0; calls.opened = 0; calls.toast.length = 0;
  albumCtx.saveToAlbum();
  assert.equal(calls.modal.length, 0);
  assert.equal(calls.opened, 0);
  assert.ok(calls.toast.includes('保存失败，请重试'));
  console.log('PASS  album save: success / auth-deny guides to settings / other failure shows generic toast');
})().catch((e) => { console.error(e); process.exitCode = 1; });
