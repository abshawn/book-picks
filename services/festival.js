"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACTIVITIES = void 0;
exports.currentFestival = currentFestival;
exports.ACTIVITIES = [
    { id: '2027-new-year', title: '2027 新年荐书', subtitle: '给未来的一份礼物', prompt: '如果只选一本书送给2027年的自己，或你在乎的一个人，你会选哪本？为什么？', start: '2026-12-30', end: '2027-01-03' },
    { id: '2027-spring-festival', title: '2027 春节荐书', subtitle: '把心意放进一本书', prompt: '春节团聚，你想把哪本书送给亲人？为什么？', start: '2027-02-03', end: '2027-02-12' },
    { id: '2027-world-book-day', title: '2027 世界读书日荐书', subtitle: '一本真正改变过我的书', prompt: '哪本书改变过你的认识、选择或生活？你愿意把它推荐给谁？', start: '2027-04-20', end: '2027-04-26' },
    { id: '2027-mothers-day', title: '2027 母亲节荐书', subtitle: '把想说的话放进书里', prompt: '如果可以送妈妈或一位重要的人一本书，你想说什么？', start: '2027-05-07', end: '2027-05-10' },
    { id: '2027-childrens-day', title: '2027 儿童节荐书', subtitle: '陪孩子一起长大', prompt: '哪本书值得和孩子一起读、一起讨论？', start: '2027-05-29', end: '2027-06-03' },
    { id: '2027-dragon-boat', title: '2027 端午荐书', subtitle: '从书里认识我们的文化', prompt: '哪本书让你更理解传统、历史或家乡？你想推荐给谁？', start: '2027-06-07', end: '2027-06-11' },
    { id: '2027-fathers-day', title: '2027 父亲节荐书', subtitle: '把想说的话放进书里', prompt: '如果送给爸爸或一位重要的人一本书，你会怎么选择？', start: '2027-06-18', end: '2027-06-21' },
    { id: '2027-back-to-school', title: '2027 开学季荐书', subtitle: '给新的学习旅程', prompt: '新学期，哪本书值得推荐给一个想继续成长的人？', start: '2027-08-29', end: '2027-09-05' },
    { id: '2027-mid-autumn', title: '2027 中秋荐书', subtitle: '把思念写进一本书', prompt: '有谁是你想念的人？你愿意用哪本书给对方写一封信？', start: '2027-09-13', end: '2027-09-17' },
    { id: '2027-year-end', title: '2027 年末荐书', subtitle: '今年最想推荐的那一本', prompt: '这一年哪本书最值得留给别人，也留给未来的自己？', start: '2027-12-24', end: '2027-12-29' },
    { id: '2028-new-year', title: '2028 新年荐书', subtitle: '给未来的一份礼物', prompt: '如果只选一本书送给新一年的自己，或你在乎的一个人，你会选哪本？为什么？', start: '2027-12-30', end: '2028-01-03' },
];
function currentFestival(now = Date.now()) {
    const d = new Date(now + 8 * 3600000);
    const day = [d.getUTCFullYear(), String(d.getUTCMonth() + 1).padStart(2, '0'), String(d.getUTCDate()).padStart(2, '0')].join('-');
    return exports.ACTIVITIES.find(a => a.start <= day && day <= a.end) || null;
}
