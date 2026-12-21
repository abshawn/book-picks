"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const repository_1 = require("../../services/repository");
const activity_1 = require("../../services/activity");
const utils_1 = require("../../services/utils");
const upload_1 = require("../../services/upload");
const skin_1 = require("../../services/skin");
const PRESETS = [
    { name: '新春荐书', topic: '新春荐书', title: '新春第一本书，写给新的一年', description: '推荐一本开启新一年的好书，写下你真实的阅读理由。' },
    { name: '世界读书日', topic: '世界读书日', title: '4·23 世界读书日 · 一人一书', description: '分享一本真正改变过你的书，留一个值得继续想的问题。' },
    { name: '儿童节荐书', topic: '儿童节荐书', title: '给孩子留一本好书', description: '为孩子挑选一本值得共读或反复翻阅的书。' },
    { name: '年度荐书', topic: '年度荐书', title: '我的年度挚爱书单', description: '回顾这一年，哪一本书最让你念念不忘？' },
];
function toDateStr(ts) {
    if (!ts || Number.isNaN(ts))
        return '';
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const STATUS_TEXT = {
    draft: '草稿',
    scheduled: '待发布',
    published: '已发布',
    paused: '已暂停',
    ended: '已结束',
};
function emptyActivity() {
    const now = Date.now();
    return {
        id: (0, utils_1.makeId)('act'),
        name: '',
        topic: '世界读书日',
        title: '',
        description: '',
        coverPath: '',
        startAt: 0,
        endAt: 0,
        homepageEnabled: false,
        status: 'draft',
        recommendationCount: 0,
        createdAt: now,
        updatedAt: now,
    };
}
Page({
    data: {
        skinClass: '',
        view: 'list',
        activities: [],
        editing: emptyActivity(),
        isNew: true,
        detail: null,
        topics: ['新春荐书', '世界读书日', '儿童节荐书', '年度荐书', '自定义'],
        topicIndex: 1,
        message: '',
        simulatedNow: Date.now(),
        cronLogs: [],
        coverUploading: false,
        cronRunning: false,
        presets: PRESETS,
        startDateStr: '',
        endDateStr: '',
        conflictWarning: '',
    },
    onShow() {
        const skin = (repository_1.repo.getState().skin || 'classic');
        (0, skin_1.applySkinChrome)(skin);
        this.setData({ skinClass: `skin-${skin}` });
        this.showList();
    },
    showList() {
        const state = repository_1.repo.getState();
        const now = this.data.simulatedNow;
        const activities = state.activities.map((a) => ({
            ...a,
            statusText: STATUS_TEXT[a.status],
            displayText: a.status === 'ended'
                ? '已结束'
                : a.startAt <= now && now < a.endAt && a.homepageEnabled && a.status !== 'paused'
                    ? '首页展示中'
                    : '未展示',
        }));
        this.setData({ view: 'list', activities });
    },
    newActivity() {
        const editing = emptyActivity();
        this.setData({
            view: 'edit',
            isNew: true,
            editing,
            topicIndex: 1,
            startDateStr: '',
            endDateStr: '',
            conflictWarning: '',
            message: '',
        });
    },
    editActivity(e) {
        const id = e.currentTarget.dataset.id;
        const found = repository_1.repo.getState().activities.find((a) => a.id === id);
        if (!found)
            return;
        if (found.status === 'ended') {
            this.setData({ message: '已结束活动为终态，只能复制，不能修改' });
            return;
        }
        const editing = { ...found };
        this.setData({
            view: 'edit',
            isNew: false,
            editing,
            startDateStr: toDateStr(editing.startAt),
            endDateStr: toDateStr(editing.endAt),
            conflictWarning: this.checkConflict(editing),
            message: '',
        });
    },
    viewDetail(e) {
        const id = e.currentTarget.dataset.id;
        const found = repository_1.repo.getState().activities.find((a) => a.id === id);
        if (found)
            this.setData({ view: 'detail', detail: { ...found }, message: '' });
    },
    onFieldInput(e) {
        const field = e.currentTarget.dataset.field;
        const value = field === 'startAt' || field === 'endAt'
            ? new Date(e.detail.value).getTime()
            : e.detail.value;
        this.setData({ editing: { ...this.data.editing, [field]: value } });
    },
    async onChooseCover() {
        if (this.data.coverUploading)
            return;
        const localPath = await (0, upload_1.chooseCover)();
        if (!localPath)
            return;
        this.setData({ coverUploading: true });
        const result = await (0, upload_1.uploadCover)(localPath, this.data.editing.id, 'activity');
        this.setData({
            editing: { ...this.data.editing, coverPath: result.path },
            coverUploading: false,
        });
        wx.showToast({
            title: result.ok ? '封面已上传' : result.message,
            icon: 'none',
        });
    },
    onTopicChange(e) {
        const index = Number(e.detail.value);
        const editing = { ...this.data.editing };
        if (index < this.data.topics.length - 1)
            editing.topic = this.data.topics[index];
        this.setData({ topicIndex: index, editing });
    },
    onHomepageToggle() {
        this.setData({
            editing: { ...this.data.editing, homepageEnabled: !this.data.editing.homepageEnabled },
        });
    },
    saveDraft() {
        const activity = { ...this.data.editing };
        const check = (0, activity_1.validateActivity)(activity, Date.now(), false);
        if (!check.ok) {
            this.setData({ message: check.message });
            return;
        }
        if (this.data.isNew)
            repository_1.repo.addActivity(activity);
        else
            repository_1.repo.updateActivity(activity);
        this.setData({ message: '配置已保存，活动状态不变' });
        this.showList();
    },
    onDatePick(e) {
        const field = e.currentTarget.dataset.field;
        const val = String(e.detail.value || '');
        const ts = val ? new Date(`${val.replace(/-/g, '/')} ${field === 'endAt' ? '23:59:59' : '00:00:00'}`).getTime() : 0;
        const editing = { ...this.data.editing, [field]: ts };
        this.setData({
            editing,
            startDateStr: field === 'startAt' ? val : this.data.startDateStr,
            endDateStr: field === 'endAt' ? val : this.data.endDateStr,
            conflictWarning: this.checkConflict(editing),
        });
    },
    applyPreset(e) {
        const preset = this.data.presets[Number(e.currentTarget.dataset.index)];
        if (!preset)
            return;
        const editing = {
            ...this.data.editing,
            name: preset.name,
            topic: preset.topic,
            title: preset.title,
            description: preset.description,
        };
        const topicIndex = Math.max(0, this.data.topics.indexOf(preset.topic));
        this.setData({ editing, topicIndex, message: `已套用「${preset.name}」预设模板` });
    },
    checkConflict(candidate) {
        if (!candidate.startAt || !candidate.endAt || candidate.endAt <= candidate.startAt)
            return '';
        const conflict = (0, activity_1.hasConflict)(repository_1.repo.getState().activities, candidate);
        return conflict ? `时间冲突：与现有活动「${conflict.name}」时间窗口重叠` : '';
    },
    confirmAction(title, content, action, needValidation) {
        wx.showModal({
            title,
            content,
            confirmText: '确认',
            cancelText: '取消',
            success: (res) => {
                if (res && res.confirm)
                    this.apply(action, needValidation);
            },
        });
    },
    publish() {
        const warn = this.checkConflict(this.data.editing);
        if (warn) {
            this.setData({ conflictWarning: warn, message: warn });
            return;
        }
        this.confirmAction('确认立即发布', '发布后符合时间窗口且首页开关开启时，用户端将可见。', 'publish', true);
    },
    schedule() {
        const warn = this.checkConflict(this.data.editing);
        if (warn) {
            this.setData({ conflictWarning: warn, message: warn });
            return;
        }
        this.apply('schedule', true);
    },
    pause() {
        this.confirmAction('确认暂停活动', '暂停后首页将暂不展示本活动，可随时恢复。', 'pause', false);
    },
    resume() {
        this.apply('resume', false);
    },
    end() {
        this.confirmAction('确认手动结束', '已结束活动为终态，无法修改或恢复，只能复制为新草稿。', 'end', false);
    },
    copyActivity() {
        this.apply('copy', false);
    },
    apply(action, needValidation) {
        const activity = { ...this.data.editing };
        if (needValidation) {
            const check = (0, activity_1.validateActivity)(activity, Date.now(), action === 'publish' || action === 'schedule');
            if (!check.ok) {
                this.setData({ message: check.message });
                return;
            }
        }
        const result = (0, activity_1.applyAction)(activity, action, Date.now());
        if (!result.ok) {
            this.setData({ message: result.message });
            return;
        }
        if (!result.next)
            return;
        if (result.next.id !== activity.id) {
            repository_1.repo.addActivity(result.next);
        }
        else if (this.data.isNew) {
            repository_1.repo.addActivity(result.next);
        }
        else {
            repository_1.repo.updateActivity(result.next);
        }
        this.setData({ message: result.message });
        if (action === 'copy' || this.data.view === 'detail') {
            this.showList();
            return;
        }
        this.setData({ view: 'detail', detail: result.next });
    },
    runScheduler() {
        const state = repository_1.repo.getState();
        const now = Date.now();
        const result = (0, activity_1.runCron)(state.activities, now);
        result.changed.forEach((a) => repository_1.repo.updateActivity(a));
        this.setData({ cronLogs: result.logs, simulatedNow: now });
        this.showList();
    },
    advanceTime(e) {
        const minutes = Number(e.currentTarget.dataset.minutes);
        const now = this.data.simulatedNow + minutes * 60 * 1000;
        this.setData({ simulatedNow: now });
        this.showList();
    },
    async onCloudCron() {
        if (this.data.cronRunning)
            return;
        if (typeof wx === 'undefined' || !wx.cloud) {
            this.setData({ message: '云开发不可用，请使用本地模拟调度' });
            return;
        }
        this.setData({ cronRunning: true });
        wx.showLoading({ title: '云端调度中…' });
        try {
            const res = await wx.cloud.callFunction({ name: 'activityCron', data: {} });
            const result = (res && res.result) || {};
            const logs = Array.isArray(result.logs) && result.logs.length
                ? result.logs
                : ['本次无状态变化'];
            this.setData({
                cronLogs: logs,
                message: `云端扫描 ${result.scanned || 0} 份状态，翻转 ${result.changed || 0} 项`,
            });
            // 云端状态更新后拉回本地，保证两端一致
            await repository_1.repo.syncNow();
            this.showList();
            wx.showToast({ title: result.ok ? '云端调度完成' : '云端调度失败', icon: 'none' });
        }
        catch (err) {
            this.setData({ message: `云端调度失败：${(err && err.message) || err}` });
        }
        finally {
            wx.hideLoading();
            this.setData({ cronRunning: false });
        }
    },
});
