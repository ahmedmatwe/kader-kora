// فريق التريند + فريق التحقيق: بيلاقي أقوى قصة كورة مصرية النهارده، ومش بيعدّيها إلا لو فيه جريدتين كبار على الأقل.
// لو مفيش تريند قوي: بيدوّر في Google Trends مصر (الناس بتبحث عن إيه) ويختار اللي ليه علاقة بالكورة/الرياضة.
import { search, article, FOOTBALL_QUERIES, paperOf } from './news.mjs';
import { learnText, CATS } from './learn.mjs';
import { json } from './ai.mjs';

/** أكتر حاجات الناس بتبحث عنها في مصر دلوقتي (Google Trends RSS) */
export async function googleTrends() {
  const r = await fetch('https://trends.google.com/trending/rss?geo=EG', { headers: { 'user-agent': 'Mozilla/5.0' } }).catch(() => null);
  if (!r?.ok) return [];
  const x = await r.text();
  return [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => ({
    q: (m[1].match(/<title>([^<]+)<\/title>/) || [])[1] || '',
    traffic: (m[1].match(/<ht:approx_traffic>([^<]+)</) || [])[1] || '',
  })).filter((t) => t.q);
}

const POLICY = `سياسة القناة: كورة/رياضة مصرية بالأساس، والعالمي بس لو يهم مصر (لاعب مصري، منتخب، أندية مصرية، بطولة مصر فيها).
ممنوع: شائعات من غير مصدرين، وفيات/حوادث/جرائم/أمراض لاعبين، سياسة أو دين، تشهير أو اتهام لحد، حياة شخصية، مراهنات.`;

export async function pickStory({ recent = [], log = console.log, request = '', idleMin = 0, learned = null } = {}) {
  // 1) أخبار الجرايد الكبيرة آخر 24 ساعة (ولو صاحب القناة طالب موضوع، بندوّر عليه هو الأول)
  const hits = []; const seen = new Set();
  if (request) { for (const h of await search(request, 4)) if (!seen.has(h.url)) { seen.add(h.url); hits.push({ ...h, searched: request }); } log(`📝 طلب صاحب القناة: «${request}» — ${hits.length} خبر`); }
  for (const q of request ? [] : FOOTBALL_QUERIES) for (const h of await search(q, 1)) if (!seen.has(h.url)) { seen.add(h.url); hits.push(h); }
  // 2) اللي الناس بتبحث عنه
  const gt = await googleTrends();
  const sporty = gt.length ? (await json(`${POLICY}\nدي أكتر حاجات الناس بتبحث عنها في مصر النهارده. اختار بس اللي ليها علاقة بالكورة أو الرياضة (لاعب، نادي، مدرب، ماتش، بطولة).\n${gt.map((t) => `- ${t.q} (${t.traffic})`).join('\n')}\nرجّع JSON {"sport":["..."]}`, { light: true }).catch(() => ({ sport: [] }))).sport || [] : [];
  for (const q of sporty.slice(0, 6)) for (const h of await search(q, 2)) if (!seen.has(h.url)) { seen.add(h.url); hits.push({ ...h, searched: q }); }
  log(`📰 ${hits.length} خبر من الجرايد الكبيرة · 🔎 بحث الناس: ${sporty.join('، ') || '—'}`);
  if (!hits.length) return null;
  // 3) تجميع القصص وترتيبها
  const list = hits.slice(0, 160).map((h, i) => `${i}. [${h.paper}] ${h.title}${h.searched ? ` (الناس بتبحث: ${h.searched})` : ''}`).join('\n');
  const r = await json(`${POLICY}
إنت رئيس تحرير قناة شورتس «كادر كورة». دي عناوين آخر 24-48 ساعة من الجرايد المصرية الكبيرة:
${list}

جمّع العناوين اللي بتتكلم عن نفس القصة، واختار أقوى 5 قصص تنفع فيديو شورت 45 ثانية النهارده:
- القصة لازم تكون مذكورة في جريدتين مختلفتين على الأقل (رقم العناوين من جرايد مختلفة).
${request ? `- صاحب القناة طالب الموضوع ده بالاسم: «${request}» — اختار القصص اللي عنه بس.\n` : ''}- إحنا قناة تريند: الأولوية القصوى للقصص المرتبطة بحاجة «الناس بتبحث» عنها، وبعدها القصص اللي كل الجرايد بتكتب عنها (3 جرايد أو أكتر). أي خبر عادي مش متداول ما تختارهوش.
- رتّب حسب: قد إيه الناس مهتمة/بتبحث، جديدة، فيها رقم أو مفارقة أو جدل كروي مشروع.
- مواضيع كبيرة بس: نجم أو فريق كبير أو المنتخب. الحاجات الصغيرة (جداول، ألعاب تانية، أخبار إدارية) ما بتجيبش مشاهدات.${learnText(learned)}
- استبعد أي قصة اتعملت قبل كده أو قريبة منها (نفس الحدث أو نفس الرقم أو نفس اللاعب في نفس الموضوع): ${recent.length ? recent.join(' | ') : 'مفيش'}
رجّع JSON {"stories":[{"topic":"وصف القصة في سطر","slug":"english-slug-2-4-words","ids":[أرقام العناوين],"why":"ليه تريند","type":"news|match-reaction|evergreen","searched":true|false,"cat":"نوع واحد من: ${CATS.join(' | ')}"}]}`, { temp: 0.3, fast: true });
  const stories = Array.isArray(r) ? r : (r.stories || []);
  // ترتيب التريند في الكود: مرتبطة ببحث الناس > عدد الجرايد اللي كاتبة عنها. أقل من 3 جرايد ومن غير بحث = مش تريند
  // التغطية الحقيقية: كل عنوان في أي جريدة بيتكلم عن نفس القصة (مش بس اللي رئيس التحرير اختاره)
  const trendScore = (st) => { const hs = [...(st.ids || []).map((i) => hits[i]).filter(Boolean), ...hits.filter((h) => overlap(h.title, st.topic) >= 0.35)]; const papers = new Set(hs.map((h) => h.paper)).size; st.papers = papers; return (hs.some((h) => h.searched) ? 10 : 0) + papers * 2; };
  // 📈 درجة الجمهور من الأرقام الحقيقية: النوع اللي بيتشاف أكتر بياخد زيادة، والضعيف بينقص
  const aud = (st) => { const x = learned?.cats?.[st.cat]; return x && x.n >= 2 ? Math.max(-6, Math.min(6, Math.round((x.score - 1) * 5))) : 0; };
  for (const st of stories) { st.trend = trendScore(st) + aud(st); st.aud = aud(st); }
  stories.sort((a, b) => b.trend - a.trend);
  // لو بقالنا كتير من غير فيديو، ناخد أقوى خبر متداول في جريدتين (الإنتاج ما يقفش) — غير كده تريند بس
  const minScore = request ? 0 : (idleMin >= 90 ? 4 : 6);
  for (const st of stories.filter((x) => x.trend < minScore)) log(`⊘ «${st.topic}»: مش تريند كفاية (${st.papers} جرايد${st.trend >= 10 ? ' + بحث' : ''})`);
  if (minScore === 4) log(`⏱️ بقالنا ${idleMin} دقيقة من غير فيديو — بناخد أقوى خبر متداول`);
  stories.splice(0, stories.length, ...stories.filter((x) => x.trend >= minScore));
  if (!stories.length) log(`⊘ رئيس التحرير ما اختارش قصص: ${JSON.stringify(r).slice(0, 200)}`);
  for (const s of stories) {
    const dup = recent.find((t) => overlap(t, s.topic) >= 0.3);
    if (dup) { log(`⊘ «${s.topic}»: متعمل قبل كده («${dup.slice(0, 60)}»)`); continue; }
    if (/احتمال|أنباء|انباء|شائع|تقارير|مفاوض|محادثات|اقتراب|يقترب (?!من (التأهل|الصدارة|اللقب|حسم))|مرتقب|محتمل|تطورات مثيرة|يقترب من (الرحيل|العودة|الانتقال)|مرشح لـ?(الرحيل|الانتقال)|جدل/.test(s.topic)) { log(`⊘ «${s.topic}»: كلام أنباء/مفاوضات مش خبر مؤكد — ممنوع`); continue; }
    const src = [...new Map((s.ids || []).map((i) => hits[i]).filter(Boolean).map((h) => [h.paper, h])).values()];
    if (src.length < 2) { log(`⊘ «${s.topic}»: مصدر واحد بس`); continue; }
    const v = await verify(s, src, log, hits.slice().sort((a, b) => b.at - a.at).slice(0, 40));
    if (v) return v;
  }
  return null;
}

// تشابه المواضيع (كلمات مشتركة بعد شيل الحروف الزايدة) — حارس ضد التكرار مش معتمد على الموديل
const STOP = new Set(['في', 'من', 'على', 'عن', 'بعد', 'مع', 'و', 'ال', 'منتخب', 'مصر', 'الى', 'إلى', 'أمام', 'امام', 'قبل', 'بين', 'هدف', 'هدفا']);
const toks = (t) => new Set(String(t).replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').split(/[^\u0600-\u06FFa-z0-9]+/i).map((w) => w.replace(/^(وال|بال|لل|ال|و)/, '')).filter((w) => w.length > 2 && !STOP.has(w)));
export function overlap(a, b) { const A = toks(a), B = toks(b); let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(1, Math.min(A.size, B.size)); }

/** فريق التحقيق: يقرا المقالات نفسها ويطلّع الحقايق اللي متأكدة بس */
export async function verify(story, src, log = console.log, latest = []) {
  const today = new Date().toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'full', timeStyle: 'short' });
  const arts = [];
  for (const h of src.slice(0, 5)) { const a = await article(h.url); if (a.text.length > 300) arts.push({ ...h, ...a }); }
  if (new Set(arts.map((a) => a.paper)).size < 2) { log(`⊘ «${story.topic}»: ما قدرناش نقرا جريدتين`); return null; }
  const r = await json(`${POLICY}
إنت فريق التحقيق والتدقيق. القصة: ${story.topic}
المقالات (كل واحدة باسم جريدتها):
${arts.map((a, i) => `### [${i}] ${a.paper} — ${a.title} (${a.date || 'تاريخ مش واضح'})\n${a.text.slice(0, 2500)}`).join('\n\n')}

المطلوب:
1) facts: الحقايق اللي في جريدتين أو أكتر (اكتب الجرايد). أي حاجة في جريدة واحدة تتكتب "بحسب <الجريدة>" في claim_single، أو تتشال لو مش مهمة.
2) conflicts: أي أرقام أو معلومات مختلفة بين الجرايد.
3) ok=false لو: شائعة مش مؤكدة، أو القصة كلها «أنباء/تقارير/مفاوضات/اقتراب صفقة» من غير حدث حصل فعلًا، أو المصدر الأساسي موقع أجنبي، أو مخالفة للسياسة، أو القصة قديمة (أكتر من 3 أيام)، أو مفيش حقيقتين مؤكدتين.
3ب) فحص الحداثة (مهم جدًا): النهارده ${today}. أحدث العناوين في الجرايد دلوقتي:
${latest.map((h) => `- [${h.paper}] ${h.title}`).join('\n')}
لو القصة عن حاجة «جاية» (ماتش، تشكيل، توقعات، استعداد، مؤتمر قبل الماتش) والحاجة دي حصلت خلاص حسب التاريخ أو حسب العناوين الأحدث (فيه نتيجة) → ok=false و reason يبدأ بـ«قديم:». الفيديو لازم يكون صح لحظة نشره.
4) people: الأسماء الأساسية (لاعب/مدرب/نادي) بالإنجليزي زي ما مكتوبة في ويكيبيديا، عشان الصور. role: وظيفته الحالية بالعربي من الحقايق بس (≤ 26 حرف، مثلًا «المدير الفني لمنتخب مصر» أو «لاعب الأهلي») — لو مش متأكد سيبها فاضية.
رجّع JSON {"ok":true,"reason":"","facts":[{"fact":"","papers":[""]}],"claim_single":[{"fact":"","paper":""}],"conflicts":[""],"people":[{"ar":"","en":"","role":""}],"next_match":{"name":"","when":""}|null}`, { temp: 0.1, fast: true });
  if (!r.ok || (r.facts || []).length < 2) { log(`⊘ «${story.topic}»: ${r.reason || 'حقايق مش كفاية'}`); return null; }
  log(`✓ القصة: «${story.topic}» — ${r.facts.length} حقيقة مؤكدة من ${new Set(arts.map((a) => a.paper)).size} جرايد`);
  return { ...story, ...r, sources: arts.map((a) => ({ paper: a.paper, title: a.title, url: a.url, date: a.date })) };
}
