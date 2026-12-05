// 📈 موظف التعلّم من الأرقام: كل كام ساعة بيقرا مشاهدات كل فيديو (يوتيوب + إنستجرام)، يصنّف موضوعه،
// ويطلع درجة لكل نوع موضوع = الجمهور بيتفرج على إيه فعلًا. المصنع بيختار المواضيع على أساسها.
// النتيجة: data/learn.json { at, cats: {اسم: {n, score}}, top: [..], bottom: [..], note }
import fs from 'node:fs'; import path from 'node:path';
import { ROOT, readJson, writeJson } from '../lib.mjs';
import { json } from './ai.mjs';

export const CATS = ['صلاح', 'منتخب مصر', 'الأهلي', 'الزمالك', 'بيراميدز وباقي الدوري', 'محترفين مصريين برّه (غير صلاح)', 'كورة عالمية', 'إداري/انتخابات/عقود', 'ألعاب تانية', 'حكام وجدل', 'نفي/تصحيح'];
const F = path.join(ROOT, 'data/learn.json');

/** بيرجّع آخر تعلّم، وبيحدّثه لو عدّى عليه 6 ساعات */
export async function learn({ force = false, log = console.log } = {}) {
  const L = readJson(F, { at: 0, tags: {} });
  if (!force && Date.now() - L.at < 6 * 3600e3) return L;
  const posts = readJson(path.join(ROOT, 'data/stats.json'), { posts: [] }).posts.filter((p) => ['youtube', 'instagram'].includes(p.platform) && Date.now() - new Date(p.publishedAt) > 24 * 3600e3);
  if (posts.length < 10) return L;
  // 1) موضوع كل فيديو (بيتصنّف مرة واحدة ويتحفظ)
  const vids = [...new Set(posts.map((p) => p.video))];
  const topic = (v) => readJson(path.join(ROOT, 'videos', v, 'story.json'), null)?.topic || v.replace(/^\d+-/, '').replace(/-/g, ' ');
  const todo = vids.filter((v) => !L.tags?.[v]);
  for (let i = 0; i < todo.length; i += 40) {
    const chunk = todo.slice(i, i + 40);
    const r = await json(`صنّف كل فيديو كورة في نوع واحد بس من دول: ${CATS.join(' | ')}\n${chunk.map((v, j) => `${j}. ${topic(v)}`).join('\n')}\nرجّع JSON {"tags":["النوع لكل فيديو بالترتيب"]}`, { light: true, temp: 0 }).catch(() => ({}));
    chunk.forEach((v, j) => { const c = r.tags?.[j]; if (CATS.includes(c)) (L.tags ||= {})[v] = c; });
  }
  // 2) درجة كل فيديو = مشاهداته ÷ وسيط المنصة (عشان يوتيوب وإنستجرام يتقارنوا)
  const med = {}; for (const pl of ['youtube', 'instagram']) { const v = posts.filter((p) => p.platform === pl).map((p) => p.views || 0).sort((a, b) => a - b); med[pl] = Math.max(1, v[Math.floor(v.length / 2)] || 1); }
  const rel = {}; for (const p of posts) (rel[p.video] ||= []).push((p.views || 0) / med[p.platform]);
  const vs = Object.entries(rel).map(([v, a]) => ({ v, s: a.reduce((x, y) => x + y, 0) / a.length, c: L.tags?.[v] }));
  const cats = {};
  for (const c of CATS) { const a = vs.filter((x) => x.c === c).map((x) => x.s).sort((x, y) => x - y); if (a.length) cats[c] = { n: a.length, score: +a[Math.floor(a.length / 2)].toFixed(2) }; }
  vs.sort((a, b) => b.s - a.s);
  Object.assign(L, { at: Date.now(), cats, top: vs.slice(0, 8).map((x) => topic(x.v)), bottom: vs.slice(-8).map((x) => topic(x.v)) });
  writeJson(F, L);
  log(`📈 التعلّم من الأرقام: ${Object.entries(cats).sort((a, b) => b[1].score - a[1].score).map(([c, x]) => `${c} ${x.score}`).join(' · ')}`);
  return L;
}

/** نص للمحرر: الجمهور بيحب إيه */
export function learnText(L) {
  if (!L?.cats || !Object.keys(L.cats).length) return '';
  const r = Object.entries(L.cats).filter(([, x]) => x.n >= 2).sort((a, b) => b[1].score - a[1].score);
  return `\n📈 من أرقام قناتنا الحقيقية (1 = متوسط، أكبر = بيتشاف أكتر):\n${r.map(([c, x]) => `- ${c}: ${x.score} (${x.n} فيديو)`).join('\n')}\nأكتر حاجات اتشافت: ${(L.top || []).slice(0, 5).join(' | ')}\nأقل حاجات اتشافت: ${(L.bottom || []).slice(0, 5).join(' | ')}\n`;
}
