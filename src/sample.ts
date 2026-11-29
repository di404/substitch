import { frameFromBitmap } from './importer';
import type { Frame } from './state';

const LINES = [
  '今天的风，好像比昨天温柔一点。',
  '你是说，我们还能再见面吗？',
  '只要你还记得这条路。',
  '那我一定会记得。',
  '一言为定。',
];

const SCENES: [string, string][] = [
  ['#1d3557', '#e76f51'],
  ['#264653', '#e9c46a'],
  ['#3d405b', '#81b29a'],
  ['#2b2d42', '#ef8354'],
  ['#22223b', '#c9ada7'],
];

/** 生成一组示例画面（带字幕），用于体验 */
export async function sampleFrames(): Promise<Frame[]> {
  const W = 1280;
  const H = 720;
  const frames: Frame[] = [];
  for (let i = 0; i < LINES.length; i++) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    const [a, b] = SCENES[i];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // 远山与太阳，制造画面内容
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(900 - i * 90, 220 + i * 18, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.72);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, H * 0.6 + Math.sin(x / 140 + i) * 40);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(160 + i * 120, 330, 34, 140);
    ctx.beginPath();
    ctx.arc(177 + i * 120, 315, 22, 0, Math.PI * 2);
    ctx.fill();
    // 字幕
    ctx.font = '600 44px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText(LINES[i], W / 2, H * 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(LINES[i], W / 2, H * 0.9);
    const bmp = await createImageBitmap(c);
    frames.push(await frameFromBitmap(bmp, `示例 ${i + 1}.png`));
  }
  return frames;
}
