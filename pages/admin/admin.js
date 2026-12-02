"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const repository_1 = require("../../services/repository");
const activity_1 = require("../../services/activity");
const utils_1 = require("../../services/utils");
const upload_1 = require("../../services/upload");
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
    },
    onShow() {
        const skin = repository_1.repo.getState().skin;
        this.setData({ skinClass: skin === 'classic' ? '' : `skin-${skin}` });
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
        this.setData({
            view: 'edit',
            isNew: true,
            editing: emptyActivity(),
            topicIndex: 1,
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
        this.setData({ view: 'edit', isNew: false, editing: { ...found }, message: '' });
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
    publish() {
        this.apply('publish', true);
    },
    schedule() {
        this.apply('schedule', true);
    },
    pause() {
        this.apply('pause', false);
    },
    resume() {
        this.apply('resume', false);
    },
    end() {
        this.apply('end', false);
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
