/**
 * 运营活动管理（轻量单页三视图：列表 / 编辑 / 详情）
 * 管理端内置小程序，不另建 Web 后台；口令进入在后续版本接入。
 */
import { Activity, ActivityStatus } from '../../models/types';
import { repo } from '../../services/repository';
import {
  applyAction,
  hasConflict,
  runCron,
  validateActivity,
} from '../../services/activity';
import { makeId } from '../../services/utils';

type View = 'list' | 'edit' | 'detail';

interface AdminData {
  skinClass: string;
  view: View;
  activities: Array<Activity & { displayText: string; statusText: string }>;
  editing: Activity;
  isNew: boolean;
  detail: Activity | null;
  topics: string[];
  topicIndex: number;
  message: string;
  /** 模拟当前时间，用于验证展示层不依赖调度 */
  simulatedNow: number;
  cronLogs: string[];
}

interface AdminMethods {
  showList(): void;
  newActivity(): void;
  editActivity(e: any): void;
  viewDetail(e: any): void;
  onFieldInput(e: any): void;
  onTopicChange(e: any): void;
  onHomepageToggle(): void;
  saveDraft(): void;
  schedule(): void;
  publish(): void;
  pause(): void;
  resume(): void;
  end(): void;
  copyActivity(): void;
  runScheduler(): void;
  advanceTime(e: any): void;
  apply(action: string, needValidation: boolean): void;
}

const STATUS_TEXT: Record<ActivityStatus, string> = {
  draft: '草稿',
  scheduled: '待发布',
  published: '已发布',
  paused: '已暂停',
  ended: '已结束',
};

function emptyActivity(): Activity {
  const now = Date.now();
  return {
    id: makeId('act'),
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

Page<AdminData, AdminMethods>({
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
  },

  onShow() {
    const skin = repo.getState().skin;
    this.setData({ skinClass: skin === 'classic' ? '' : `skin-${skin}` });
    this.showList();
  },

  showList() {
    const state = repo.getState();
    const now = this.data.simulatedNow;
    const activities = state.activities.map((a) => ({
      ...a,
      statusText: STATUS_TEXT[a.status],
      displayText:
        a.status === 'ended'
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

  editActivity(e: any) {
    const id = e.currentTarget.dataset.id as string;
    const found = repo.getState().activities.find((a) => a.id === id);
    if (!found) return;
    if (found.status === 'ended') {
      this.setData({ message: '已结束活动为终态，只能复制，不能修改' });
      return;
    }
    this.setData({ view: 'edit', isNew: false, editing: { ...found }, message: '' });
  },

  viewDetail(e: any) {
    const id = e.currentTarget.dataset.id as string;
    const found = repo.getState().activities.find((a) => a.id === id);
    if (found) this.setData({ view: 'detail', detail: { ...found }, message: '' });
  },

  onFieldInput(e: any) {
    const field = e.currentTarget.dataset.field as string;
    const value =
      field === 'startAt' || field === 'endAt'
        ? new Date(e.detail.value).getTime()
        : e.detail.value;
    this.setData({ editing: { ...this.data.editing, [field]: value } });
  },

  onTopicChange(e: any) {
    const index = Number(e.detail.value);
    const editing = { ...this.data.editing };
    if (index < this.data.topics.length - 1) editing.topic = this.data.topics[index];
    this.setData({ topicIndex: index, editing });
  },

  onHomepageToggle() {
    this.setData({
      editing: { ...this.data.editing, homepageEnabled: !this.data.editing.homepageEnabled },
    });
  },

  saveDraft() {
    const activity = { ...this.data.editing };
    const check = validateActivity(activity, Date.now(), false);
    if (!check.ok) {
      this.setData({ message: check.message });
      return;
    }
    if (this.data.isNew) repo.addActivity(activity);
    else repo.updateActivity(activity);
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

  apply(action: any, needValidation: boolean) {
    const activity = { ...this.data.editing };
    if (needValidation) {
      const check = validateActivity(activity, Date.now(), action === 'publish' || action === 'schedule');
      if (!check.ok) {
        this.setData({ message: check.message });
        return;
      }
    }
    const result = applyAction(activity, action, Date.now());
    if (!result.ok) {
      this.setData({ message: result.message });
      return;
    }
    if (!result.next) return;

    if (result.next.id !== activity.id) {
      repo.addActivity(result.next);
    } else if (this.data.isNew) {
      repo.addActivity(result.next);
    } else {
      repo.updateActivity(result.next);
    }
    this.setData({ message: result.message });

    if (action === 'copy' || this.data.view === 'detail') {
      this.showList();
      return;
    }
    this.setData({ view: 'detail', detail: result.next });
  },

  runScheduler() {
    const state = repo.getState();
    const now = Date.now();
    const result = runCron(state.activities, now);
    result.changed.forEach((a) => repo.updateActivity(a));
    this.setData({ cronLogs: result.logs, simulatedNow: now });
    this.showList();
  },

  advanceTime(e: any) {
    const minutes = Number(e.currentTarget.dataset.minutes);
    const now = this.data.simulatedNow + minutes * 60 * 1000;
    this.setData({ simulatedNow: now });
    this.showList();
  },
});
