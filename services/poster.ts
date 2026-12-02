/**
 * 分享卡绘制：书为主角，荣誉克制展示。
 * 规则：默认只显示境界 + 1 枚自选专业荣誉，可全部关闭；
 * 不展示全局编号、获奖人数、稀缺比例、「你的第一步」。
 */
import { Book, Honor } from '../models/types';

export interface PosterOptions {
  showRealm: boolean;
  showHonor: boolean;
  realmLabel: string;
  honorLabel: string;
  /** 真实小程序码（新画布 image 对象或旧画布本地路径），缺省时画文字标识 */
  qrImage?: any;
}

export function wrapText(ctx: any, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number): number {
  let line = '';
  let currentY = y;
  let lines = 0;
  for (let i = 0; i < text.length; i += 1) {
    const testLine = line + text[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = text[i];
      currentY += lineHeight;
      lines += 1;
      if (lines >= maxLines - 1) break;
    } else {
      line = testLine;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(`${line}${lines >= maxLines - 1 ? '…' : ''}`, x, currentY);
  }
  return currentY;
}

/** 用旧版 canvas 2d 接口绘制（基础库 2.9+ 兼容，无需 New Canvas 节点） */
export function drawPoster(ctx: any, width: number, height: number, book: Book, options: PosterOptions): void {
  const skinBg = '#F7F5F0';
  const ink = '#2B2A26';
  const accent = '#8A6C3C';

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = skinBg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = accent;
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('荐 书', 40, 60);

  ctx.fillStyle = ink;
  ctx.font = 'bold 40px sans-serif';
  wrapText(ctx, book.title, 40, 130, width - 80, 52, 3);

  ctx.fillStyle = '#5C584F';
  ctx.font = '22px sans-serif';
  ctx.fillText(`${book.author || '佚名'}  ·  荐给${{ self: '自己', friend: '朋友', parent: '爸妈', child: '孩子' }[book.audience] || '朋友'}`, 40, 260);

  ctx.fillStyle = '#E6E1D6';
  ctx.fillRect(40, 300, width - 80, 2);

  ctx.fillStyle = ink;
  ctx.font = '24px sans-serif';
  wrapText(ctx, book.reason, 40, 360, width - 80, 40, 6);

  let y = 620;
  if (options.showHonor && options.honorLabel) {
    ctx.fillStyle = accent;
    ctx.font = '20px sans-serif';
    ctx.fillText(`专业荣誉  ${options.honorLabel}`, 40, y);
    y += 40;
  }
  if (options.showRealm && options.realmLabel) {
    ctx.fillStyle = accent;
    ctx.font = '20px sans-serif';
    ctx.fillText(`境界  ${options.realmLabel}`, 40, y);
    y += 40;
  }

  ctx.fillStyle = '#6F6A5E';
  ctx.font = '18px sans-serif';
  ctx.fillText('荐一本好书，得一份荣誉，留一份心意', 40, height - 50);

  if (options.qrImage) {
    try {
      ctx.drawImage(options.qrImage, width - 190, height - 205, 150, 150);
      ctx.fillStyle = '#6F6A5E';
      ctx.font = '16px sans-serif';
      ctx.fillText('长按识别', width - 176, height - 44);
    } catch (err) {
      ctx.fillText('小程序码', width - 176, height - 50);
    }
  } else {
    ctx.fillText('小程序码未生成', width - 190, height - 50);
  }
}

export function pickHonor(honors: Honor[], honorPicks: string[]): Honor | null {
  const picked = honors.find((h) => honorPicks.includes(h.id) && h.category === 'professional' && h.displayStatus === 'achieved');
  if (picked) return picked;
  return honors.find((h) => h.category === 'professional' && h.displayStatus === 'achieved') || null;
}
