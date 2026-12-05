// فريق الهوكات + فريق السيناريو + مراجع السيناريو (مستقل) + فريق المشاهد (الموشن).
import { json } from './ai.mjs';

const factsText = (s) => [
  ...s.facts.map((f, i) => `- [F${i + 1}] ${f.fact} (${f.papers.join('، ')})`),
  ...(s.claim_single || []).map((f) => `- بحسب ${f.paper}: ${f.fact}`),
  ...(s.conflicts || []).map((c) => `- خلاف بين الجرايد: ${c}`),
].join('\n');
export { factsText };

/** فريق الهوكات: 8 افتتاحيات → تقييم → الأقوى */
export async function hooks(story) {
  const r = await json(`إنت فريق الهوكات في «كادر كورة» (شورتس كورة مصرية). القصة: ${story.topic}
الحقايق المؤكدة:\n${factsText(story)}
اكتب 8 افتتاحيات مختلفة (أول جملة في الفيديو، ≤ 14 كلمة، بالعامية المصرية). الهوك لازم يقوم على حقيقة مؤكدة [F..] بس — مش على «بحسب» ولا على خلاف. رأي أي حد يتقال كرأيه («شايف إن»)، مش كحقيقة، ومن غير «فضح/كشف حقيقة/نارية». أنواع: سؤال، مفارقة، رقم صادم، «محدش واخد باله»، مقارنة. صادقة 100% من الحقايق بس، من غير تهويل أو وعد مش في الفيديو.
قيّم كل واحدة من 10 في: فضول، وضوح من أول ثانيتين، صدق. رجّع JSON {"hooks":[{"text":"","curiosity":0,"clarity":0,"truth":0}]}`, { temp: 0.9 });
  const best = (r.hooks || []).filter((h) => h.truth >= 9).sort((a, b) => (b.curiosity + b.clarity) - (a.curiosity + a.clarity));
  return { best: best[0]?.text, all: r.hooks || [] };
}

const SCRIPT_RULES = `- ممنوع تذكر أسماء مواقع أو جرايد أجنبية، وممنوع «تقارير صحفية» أو «أنباء» — بس الحقايق المؤكدة.
- عامية مصرية طبيعية زي مذيع ستوديو تحليلي، جمل قصيرة، من غير فصحى.
- الأرقام والسنين مكتوبة بالحروف زي ما بتتنطق (سبعين، ألفين وتلاتاشر، خمسة صفر) — عشان الصوت.
- 11 لـ 15 سطر، المجموع 155 لـ 200 كلمة (دقيقة وخمس ثواني تقريبًا — تيك توك ما بيحاسبش على أقل من دقيقة). كل سطر فكرة واحدة.
- الترتيب (عشان الفيديو يبقى «أصلي» مش قراية خبر — شرط الربح في يوتيوب وتيك توك وفيسبوك):
  1) الهوك. 2) الخبر نفسه من الحقايق. 3) السياق: ليه ده مهم دلوقتي (من الحقايق بس: ماتش جاي، أرقام، تاريخ).
  4) «تحليل كادر كورة»: 2 لـ 3 سطور id يبدأ بـ "analysis" — قراءتنا إحنا: ده معناه إيه للفريق/اللاعب/الدوري، إيه السيناريوهات، إيه اللي محتاج يحصل.
     التحليل بيتقال كتحليل («في رأينا»، «ده معناه إن»، «السؤال دلوقتي») ومبني على الحقايق، من غير أي معلومة أو رقم أو اسم أو حدث جديد مش في الحقايق، ومن غير توقع نتيجة على إنه أكيد.
  5) outro: سؤال للكومنتات.
- أول سطر = الهوك بالظبط. آخر سطر id="outro": سؤال للكومنتات (ولو فيه ماتش جاي اذكره).
- رأي أو اتهام أي حد (مدرب، لاعب، مسؤول) يتقال على إنه رأيه: «شايف إن»، «بيقول إن» — عمره ما يتقال كحقيقة («كشف حقيقة»، «فضح»، «أثبت»). ممنوع كلمات زي «نارية»، «فضيحة»، «صادم».
- قصة واحدة بس من أولها لآخرها: ما تدخلش في مواضيع جانبية (مدرب تاني، ماتش تاني، أخبار مالهاش علاقة).
- الأساس هو الحقايق المؤكدة [F..]. معلومة «بحسب» جريدة واحدة: سطر واحد بالكتير ولازم «بحسب <الجريدة>». الخلافات: اذكرها بس لو هي نفسها قلب القصة.
- ممنوع: معلومة مش في الحقايق، رأي مسيء في حد، «حصري»، «صوت AI»، أسماء مواقع غير الجرايد.
- hi: كلمة أو اتنين من السطر نفسه (بالظبط زي ما مكتوبة) تتلوّن في الترجمة.`;

/** فريق السيناريو */
export async function script(story, hook, notes = []) {
  return json(`إنت فريق السيناريو في «كادر كورة». القصة: ${story.topic}\nالحقايق:\n${factsText(story)}\nالهوك المختار: ${hook}\n${SCRIPT_RULES}${notes.length ? `\nملاحظات المراجع على النسخة اللي فاتت (لازم تتصلح): ${notes.join(' | ')}` : ''}
رجّع JSON {"lines":[{"id":"hook","vo":"","hi":[""]},{"id":"english_id","vo":"","hi":[]}, ... ,{"id":"outro","vo":"","hi":[]}]}`, { temp: 0.6 });
}

/** مراجع السيناريو (مستقل وقاسي): كل سطر لازم يتربط بحقيقة، والسطر اللي مالوش سند بيتشال */
export async function reviewScript(story, sc) {
  const r = await json(`إنت مراجع مستقل وقاسي في «كادر كورة». شغلتك تمنع أي غلطة توصل للجمهور.
الحقايق (F = مؤكدة من جريدتين، «بحسب» = جريدة واحدة):\n${factsText(story)}\nالقواعد:\n${SCRIPT_RULES}\nالسيناريو:\n${JSON.stringify(sc.lines, null, 1)}
لكل سطر: support = "F1"/"F2"... لو كل كلامه مؤكد، أو "single:<الجريدة>" لو من جريدة واحدة ومكتوب فيه «بحسب»، أو "analysis" لسطر تحليل (id بيبدأ بـ analysis) لو هو قراءة/رأي متقال كتحليل وكل معلومة فيه موجودة في الحقايق — لو فيه أي اسم/رقم/حدث جديد أو توقع متقال كأكيد يبقى none، أو "none" لو فيه أي معلومة مش في الحقايق، أو حقيقة اتقالت أكيدة وهي من جريدة واحدة، أو موضوع جانبي.
صلّح السطر لو ينفع يتصلّح من الحقايق (واكتب support الجديد)، ولو ما ينفعش سيبه none. سطر outro: support="outro".
الهوك لازم يكون F. رجّع JSON {"issues":["..."],"lines":[{"id":"","vo":"","hi":[],"support":""}]}`, { temp: 0.1 });
  const lines = (r.lines || []).filter((l) => l.support && l.support !== 'none');
  const singles = lines.filter((l) => /^single/.test(l.support));
  for (const l of singles.slice(1)) lines.splice(lines.indexOf(l), 1); // سطر «بحسب» واحد بس
  for (const l of lines.filter((x) => x.support === 'analysis' && !/^analysis/.test(x.id || '')).concat(lines.filter((x) => x.support === 'analysis').slice(3))) if (lines.includes(l)) lines.splice(lines.indexOf(l), 1); // تحليل: على سطور analysis بس، و3 بالكتير
  return { issues: r.issues || [], lines, hookOk: /^F/.test(lines[0]?.support || '') && lines[0]?.id === sc?.lines?.[0]?.id, dropped: (r.lines || []).length - lines.length };
}

const SCENES = `مكتبة المشاهد (type: props) — كل مشهد بيغطي سطر واحد (from=to=id السطر):
- مكس احترافي: أول مشهد لازم يبقى photo لو فيه صورة لشخص مذكور في أول سطر. وأي مشهد موشن (stat/quote/list/headline/score...) لو سطره بيذكر شخص عنده صورة، الموشن بيتعمل فوق صورته تلقائي (bg). يعني نوّع: صورة كاملة ← موشن فوق صورة ← موشن ← صورة.
- photo: {src,label,credit,title,accent?,badge?,zoom:"in"|"out",focusX:0-100} ← صورة الشخص (person) تظهر بس على سطر بيذكر اسمه صراحة. ممنوع تحط صورة لاعب على كلام عن مدرب أو نتيجة أو ترتيب أو شخص تاني. لو مفيش سطر بيذكره، ما تستخدمش صورته خالص.
- headline: {kicker?:"عاجل|مفاجأة|رسميًا", title, accent?, sub?}
- card: {who:"الاسم", role:"وظيفته ≤ 26 حرف", value?:number, label?} ← كارت لاعب/مدرب احترافي — استخدمه مرة واحدة لكل شخص في «أشخاص من غير صورة»، على أول سطر بيذكر اسمه.
- score: {home,away,hs:number,as:number,sub:"البطولة\\nاليوم والتاريخ",note?}
- versus: {title, a:{name,value:number,tag}, b:{name,value:number,tag}, winner:"a"|"b"}
- claim: {who:"مين قال", value:"رقم كنص", unit, note?}
- stat: {value:number, prefix?, suffix?, label, note?}
- quote: {who, role?, text:"تصريح منقول بالحرف من الحقايق", src:"المصدر: <الجريدة>"}
- list: {title, items:[2-4 نقط قصيرة ≤ 28 حرف]}
- flashback: {from_year:number,to_year:number,title,detail}
- verdict: {title:"الخلاصة", yes:{n,cond,res}, no:{n,cond,res}} ← للجدل/الخلاف بس
- end: {next?:"الماتش الجاي" , when?:"امتى", cta:"سؤال قصير للكومنتات"} ← آخر مشهد دايمًا (from=to="outro")
تنويع (مهم): اخلط بين اللقطات الحقيقية (photo) والموشن جرافيك — لو فيه صور متاحة استخدم كل صورة مرة واحدة، وحطها متفرقة (صورة ← موشن ← صورة ← موشن)، وأول مشهد صورة لو متاحة. لكل صورة title قصير مختلف عن اللي قبله.\nقواعد: كل النصوص على الشاشة قصيرة (العنوان ≤ 26 حرف، السطر ≤ 30 حرف)، عامية مصرية، من الحقايق بس، والأرقام أرقام (70 مش سبعين). نوّع المشاهد (ما تكررش نفس النوع ورا بعض). trend: 2-4 كلمات. keep: أسماء من كلمتين أو أكتر لازم ما تتقسمش في الترجمة.`;

/** فريق المشاهد (موشن جرافيك) */
export async function scenes(story, lines, photo) {
  const noPhoto = (story.people || []).filter((p) => !(photo || []).some((x) => x.person === p.ar)).map((p) => ({ who: p.ar, role: p.role || '' }));
  const r = await json(`إنت فريق الموشن جرافيك في «كادر كورة». حوّل السيناريو لمشاهد من المكتبة.\n${SCENES}
الحقايق:\n${factsText(story)}\nالسيناريو:\n${JSON.stringify(lines)}\nالصور المتاحة (لقطات حقيقية مرخصة): ${photo?.length ? JSON.stringify(photo) : 'مفيش — ما تستخدمش photo'}\nأشخاص من غير صورة (استخدم card): ${noPhoto.length ? JSON.stringify(noPhoto) : 'مفيش'}
رجّع JSON {"trend":"","keep":[""],"scenes":[{"type":"","from":"id","to":"id", ...props}]}`, { temp: 0.4 });
  return r;
}

const REQ = { photo: ['src', 'label', 'credit'], headline: ['title'], card: ['who', 'role'], score: ['home', 'away', 'hs', 'as', 'sub'], versus: ['title', 'a', 'b'], claim: ['who', 'value', 'unit'], stat: ['value', 'label'], quote: ['who', 'text'], list: ['title', 'items'], flashback: ['from_year', 'to_year', 'title', 'detail'], verdict: ['title', 'yes', 'no'], end: ['cta'] };
/** فحص آلي للمشاهد: الأنواع والـprops وتغطية كل السطور */
// فريق مراجعة الصور: صورة الشخص لازم تكون على سطر بيذكر اسمه
const STOP = new Set(['محمد', 'أحمد', 'احمد', 'عبد', 'علي', 'بن', 'أبو', 'ابو', 'الله']);
export function nameIn(person, text) {
  const norm = (x) => String(x || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652]/g, '');
  const t = norm(text); const toks = norm(person).split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w));
  return (toks.length ? toks : [norm(person)]).some((w) => t.includes(w));
}
export function photoMismatches(sc, lines) {
  const ids = lines.map((l) => l.id); const bad = [];
  for (const s of sc.scenes || []) {
    if (s.type !== 'photo' || !s.person) continue;
    const a = ids.indexOf(s.from), b = ids.indexOf(s.to);
    const text = lines.slice(Math.max(0, a), Math.max(a, b) + 1).map((l) => l.vo).join(' ');
    if (!nameIn(s.person, text)) bad.push(s);
  }
  return bad;
}
/** المكس الاحترافي: أي مشهد موشن بيتكلم عن شخص عنده صورة مؤكدة → الموشن يتعمل فوق صورته (bg). وصورة على كلام مش عنه → تتشال */
export function mixPhotos(sc, lines, photos, log = () => {}, topic = '') {
  const ids = lines.map((l) => l.id); const used = new Map();
  const people = photos.filter((x) => !x.ctx); const ctx = photos.filter((x) => x.ctx);
  for (const s of sc.scenes || []) if (s.type === 'photo') used.set(s.src, (used.get(s.src) || 0) + 1);
  const textOf = (s) => { const a = ids.indexOf(s.from), b = ids.indexOf(s.to); return lines.slice(Math.max(0, a), Math.max(a, b) + 1).map((l) => l.vo).join(' '); };
  const least = (arr, not) => arr.filter((x) => x.src !== not).sort((x, y) => (used.get(x.src) || 0) - (used.get(y.src) || 0))[0] || arr[0];
  const put = (s, p) => { Object.assign(s, { bg: p.src, bgFocusX: p.focusX, bgCredit: p.credit, bgVideo: !!p.video }); if (p.person) s.bgPerson = p.person; else delete s.bgPerson; used.set(p.src, (used.get(p.src) || 0) + 1); };
  let prev = '';
  for (const s of sc.scenes || []) {
    if (s.type === 'photo' || s.type === 'end') { delete s.bg; prev = s.src || ''; continue; }
    const text = textOf(s);
    if (s.bg) { const p = photos.find((x) => x.src === s.bg); if (!p || (!p.ctx && !nameIn(p.person, text))) { for (const k of ['bg', 'bgFocusX', 'bgPerson', 'bgCredit', 'bgVideo']) delete s[k]; } }
    // 1) صورة الشخص اللي السطر بيذكره  2) صورة سياق (منتخب/نادي/استاد) لو السطر بيذكره  3) صورة كورة مصرية عامة
    if (!s.bg) { const p = least(people.filter((x) => nameIn(x.person, text)), prev); if (p) put(s, p); }
    if (!s.bg) { const p = least(ctx.filter((x) => x.re && new RegExp(x.re).test(text)), prev) || least(ctx.filter((x) => !x.re), prev) || least(ctx, prev); if (p) put(s, p); }
    else { const p = photos.find((x) => x.src === s.bg); s.bgFocusX = p.focusX; s.bgCredit = p.credit; s.bgVideo = !!p.video; if (p.person) s.bgPerson = p.person; }
    prev = s.bg || '';
  }
  // البداية دايمًا بصورة: صورة بطل القصة لو اسمه في العنوان
  const first = (sc.scenes || [])[0]; const hero = people.find((x) => nameIn(x.person, topic));
  if (first && first.type !== 'photo' && first.type !== 'end' && hero && (!first.bg || photos.find((x) => x.src === first.bg)?.ctx)) put(first, hero);
  const n = (sc.scenes || []).filter((s) => s.type === 'photo' || s.bg).length;
  log(`🖼️ المكس: ${n} من ${(sc.scenes || []).length} مشهد فيهم صور حقيقية (${people.length} لأشخاص + ${ctx.filter((x) => !x.video).length} سياق + ${ctx.filter((x) => x.video).length} لقطة فيديو)`);
  return sc;
}
/** كارت لكل شخص مهم مالوش صورة: لو المشاهد ما عملتلوش كارت، أول headline بيذكر اسمه يتحول كارت */
export function ensureCards(sc, lines, people = [], photos = [], log = () => {}) {
  const ids = lines.map((l) => l.id);
  for (const p of people.slice(0, 2)) {
    if (!p.role || photos.some((x) => x.person === p.ar)) continue;
    if ((sc.scenes || []).some((s) => s.type === 'card' && nameIn(p.ar, s.who || ''))) continue;
    const s = (sc.scenes || []).find((s) => s.type === 'headline' && nameIn(p.ar, lines.slice(Math.max(0, ids.indexOf(s.from)), ids.indexOf(s.to) + 1).map((l) => l.vo).join(' ')));
    if (!s) continue;
    for (const k of ['kicker', 'title', 'accent', 'sub']) delete s[k];
    Object.assign(s, { type: 'card', who: p.ar, role: p.role.slice(0, 30) }); log(`🪪 كارت ${p.ar} (مالوش صورة مرخصة)`);
  }
  for (const s of sc.scenes || []) if (s.type === 'card' && s.role && s.role.length > 30) s.role = s.role.slice(0, 30);
  return sc;
}
export function checkScenes(sc, lines) {
  const ids = lines.map((l) => l.id); const errs = [];
  for (const s of photoMismatches(sc, lines)) errs.push(`صورة ${s.person} محطوطة على كلام مش بيذكره (${s.from}) — حطها على سطر بيذكر اسمه أو شيلها`);
  for (const s of sc.scenes || []) {
    if (!REQ[s.type]) errs.push(`نوع مش معروف ${s.type}`);
    else for (const k of REQ[s.type]) if (s[k] == null || s[k] === '') errs.push(`${s.type} ناقصه ${k}`);
    if (s.type === 'stat') { const v = Number(String(s.value ?? '').replace(/[^0-9.]/g, '')); if (!Number.isFinite(v) || String(s.value ?? '').replace(/[^0-9.]/g, '') === '') errs.push('stat.value لازم رقم'); else s.value = v; }
    for (const k of ['title', 'label', 'text', 'sub', 'note', 'detail']) if (typeof s[k] === 'string') s[k] = s[k].replace(/(^|\s)بـ\s*(\d)/g, '$1$2').replace(/(\d)([\u0600-\u06FF])/g, '$1 $2').replace(/([\u0600-\u06FF])(\d)/g, '$1 $2');
    if (!ids.includes(s.from) || !ids.includes(s.to)) errs.push(`${s.type}: from/to مش موجودين`);
    for (const k of ['title', 'label', 'text']) if (typeof s[k] === 'string' && s[k].length > (k === 'text' ? 90 : 34)) errs.push(`${s.type}.${k} طويل`);
  }
  const covered = new Set(); for (const s of sc.scenes || []) { const a = ids.indexOf(s.from), b = ids.indexOf(s.to); for (let i = a; i <= b; i++) covered.add(ids[i]); }
  for (const id of ids) if (!covered.has(id)) errs.push(`السطر ${id} مالوش مشهد`);
  if (sc.scenes?.at(-1)?.type !== 'end') errs.push('آخر مشهد لازم end');
  return errs;
}

// فريق الإصلاح: بياخد مشاكل مراجعة الجودة (فريم N = مشهد N) ويصلّح المشاهد بدل ما الفيديو يتلغي.
export async function fixScenes(story, lines, sn, problems, photos) {
  const r = await json(`إنت فريق الإصلاح في «كادر كورة». مراجعة الجودة لقت مشاكل في الفيديو. صلّح المشاهد عشان المشاكل دي تختفي، من غير ما تغيّر السيناريو أو الحقايق.\n${SCENES}
قواعد الإصلاح:
- فريم رقم N = المشهد رقم N في القايمة.
- نص طويل/متداخل/مقطوع → قصّره أو قسّمه.
- رقم ملزوق في كلمة أو «بـ 7» → اكتب الرقم لوحده بمسافات («7 نقاط»)، أو حط الرقم في stat.value كرقم بس والكلمة في suffix.
- رقم ممكن يتفهم غلط (ترتيب، معكوس) → غيّر نوع المشهد لحاجة أوضح.
- صورة مش مناسبة أو مش محتشمة → شيل مشهد الصورة وحط مكانه موشن (headline/stat/list).
- خلي from/to زي ما هم بالظبط، وكل السطور متغطية.
الحقايق:\n${factsText(story)}\nالسيناريو:\n${JSON.stringify(lines)}\nالصور المتاحة: ${JSON.stringify(photos)}
المشاهد الحالية:\n${JSON.stringify(sn.scenes)}
المشاكل:\n${problems.map((p) => `فريم ${p.frame}: ${p.issue}`).join('\n')}
رجّع JSON {"trend":"","keep":[""],"scenes":[...]}`, { temp: 0.2 });
  return { trend: r.trend || sn.trend, keep: r.keep || sn.keep, scenes: r.scenes || sn.scenes };
}
