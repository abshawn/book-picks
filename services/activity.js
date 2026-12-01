"use strict";
/**
 * 运营活动规则服务
 *
 * 依据：运营活动管理 PRD / 开发与部署方案 2.6
 *  - 展示层与调度层分离
 *  - 展示：homepageEnabled && start <= now < end && status 不在 {draft,paused,ended}
 *  - 调度：分钟级状态翻转，不影响展示
 *  - 左闭右开 [start, end)
 *  - 首页同时最多一个活动，发布/恢复/编辑已发布保存时做冲突校验
 *  - 已结束为终态，只读，不可恢复，只能复制
 *
 * 纯函数，便于本地单测。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isVisible = isVisible;
exports.visibleActivity = visibleActivity;
exports.overlaps = overlaps;
exports.hasConflict = hasConflict;
exports.validateActivity = validateActivity;
exports.applyAction = applyAction;
exports.runCron = runCron;
/** 展示层：决定用户端是否出现活动卡（不读调度状态是否翻转） */
function isVisible(activity, now) {
    return (activity.homepageEnabled &&
        activity.startAt <= now &&
        now < activity.endAt &&
        activity.status !== 'draft' &&
        activity.status !== 'paused' &&
        activity.status !== 'ended');
}
/** 取当前应展示的活动（最多一个，取第一个作为渲染兜底，不做优先级排序） */
function visibleActivity(activities, now) {
    return activities.find((a) => isVisible(a, now)) || null;
}
/** 时间区间是否重叠（左闭右开） */
function overlaps(a, b) {
    return a.startAt < b.endAt && b.startAt < a.endAt;
}
/**
 * 首页单活动冲突校验。
 * 候选活动需 homepageEnabled 且状态为 published/scheduled 时才参与冲突判定。
 */
function hasConflict(activities, candidate, excludeId) {
    if (!candidate.homepageEnabled)
        return null;
    if (candidate.status !== 'published' && candidate.status !== 'scheduled')
        return null;
    return (activities.find((a) => a.id !== excludeId && a.id !== candidate.id && a.status !== 'ended' && overlaps(a, candidate)) || null);
}
/** 活动表单校验：结束必须晚于开始；发布时间不能已过 */
function validateActivity(activity, now, publishing) {
    if (!activity.name.trim())
        return { ok: false, message: '请填写活动名称' };
    if (!activity.title.trim())
        return { ok: false, message: '请填写用户端主标题' };
    if (!activity.topic.trim())
        return { ok: false, message: '请选择或填写活动主题' };
    if (!activity.startAt || !activity.endAt) {
        return { ok: false, message: publishing ? '发布前需设置起止时间' : '请填写起止时间' };
    }
    if (activity.endAt <= activity.startAt) {
        return { ok: false, message: '结束时间必须晚于开始时间' };
    }
    if (publishing && activity.endAt <= now) {
        return { ok: false, message: '结束时间已过，请重新设置时间后发布' };
    }
    return { ok: true, message: '' };
}
/**
 * 活动状态机。
 * 规则：编辑保存不改状态；只有发布/暂停/恢复/结束改状态；已结束为终态。
 */
function applyAction(activity, action, now) {
    if (action === 'copy') {
        return {
            ok: true,
            message: '已复制为新草稿',
            next: {
                ...activity,
                id: `${activity.id}_copy_${now}`,
                name: `${activity.name}（副本）`,
                startAt: 0,
                endAt: 0,
                status: 'draft',
                homepageEnabled: false,
                recommendationCount: 0,
                createdAt: now,
                updatedAt: now,
            },
        };
    }
    if (activity.status === 'ended') {
        return { ok: false, message: '已结束活动为终态，只能复制，不能修改或恢复' };
    }
    let nextStatus = activity.status;
    let message = '';
    switch (action) {
        case 'saveDraft':
            nextStatus = activity.status === 'draft' ? 'draft' : activity.status;
            message = '配置已保存，活动状态不变';
            break;
        case 'schedule':
            if (activity.startAt <= now && activity.endAt > now) {
                nextStatus = 'published';
                message = '开始时间已过，已立即上线';
            }
            else if (activity.endAt <= now) {
                return { ok: false, message: '结束时间已过，请重新设置时间' };
            }
            else {
                nextStatus = 'scheduled';
                message = '已设为待发布';
            }
            break;
        case 'publish':
            nextStatus = 'published';
            message = '已立即发布';
            break;
        case 'pause':
            nextStatus = 'paused';
            message = '已暂停，首页入口立即撤下';
            break;
        case 'resume':
            if (activity.endAt <= now) {
                return { ok: false, message: '活动已到结束时间，请使用复制活动重新举办' };
            }
            nextStatus = 'published';
            message = '已恢复';
            break;
        case 'end':
            nextStatus = 'ended';
            message = '已结束，内容与荐书记录保留';
            break;
    }
    return {
        ok: true,
        message,
        next: { ...activity, status: nextStatus, updatedAt: now },
    };
}
/**
 * 调度层：分钟级触发，只负责持久化状态与终态固化。
 * 即使任务延迟，展示层仍按 isVisible 正确工作。
 */
function runCron(activities, now) {
    const changed = [];
    const logs = [];
    activities.forEach((activity) => {
        if (activity.status === 'ended' || activity.status === 'draft')
            return;
        if (now >= activity.endAt) {
            changed.push({ ...activity, status: 'ended', updatedAt: now });
            logs.push(`[cron] ${activity.name}: ${activity.status} -> ended (到期)`);
            return;
        }
        if (activity.status === 'scheduled' &&
            activity.startAt <= now &&
            now < activity.endAt) {
            changed.push({ ...activity, status: 'published', updatedAt: now });
            logs.push(`[cron] ${activity.name}: scheduled -> published (到开始时间)`);
        }
    });
    return { changed, logs };
}
