// 🏭 المصنع: دورة واحدة = فيديو واحد كامل (تريند → تحقيق → هوك → سيناريو → مراجعة → صورة → مشاهد → صوت → رندر → مراجعة → عناوين → طابور).
// بيشتغل على GitHub Actions كل ساعة ونص (من غير الماك). كل مرحلة ليها مراجعة، وأي فشل بيوقف الفيديو ده بس.
// node scripts/auto/factory.mjs [--dry]   (--dry: لحد السيناريو بس من غير صوت/رندر)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { ROOT, readJson, writeJson, cairoHour, DATA_REPO, dataEnv } from '../lib.mjs';
import { pickStory } from './pick.mjs';
import { hooks, script, reviewScript, scenes, checkScenes, fixScenes, photoMismatches, mixPhotos, ensureCards, factsText } from './write.mjs';
import { findPhotos, findContext, findClips } from './photo.mjs';
import { voice, QuotaError } from './voice.mjs';
import { reviewFrames } from './qa.mjs';
import { makeTitles } from './titles.mjs';
import { tell, sendVideo, live } from './notify.mjs';
import { denialCheck } from './watch.mjs';
import { sameNews } from '../guard.mjs';
import { learn } from './learn.mjs';
const DRY = process.argv.includes('--dry');
const FF = fs.existsSync('/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg') ? '/opt/homebrew/opt/ffmpeg-full/bin/' : '';
const LOGF = path.join(ROOT, 'data/factory.json'); const flog = readJson(LOGF, { runs: [] });
const cfg = readJson(path.join(ROOT, 'data/config.json'), { autoApprove: false, dailyTarget: 12, platforms: ['youtube', 'facebook', 'instagram'] });
const T0 = Date.now(); const lines = []; const cur = { topic: '', id: '' };
const log = (s) => { const m = `[${((Date.now() - T0) / 60000).toFixed(1)}د] ${s}`; console.log(m); lines.push(s); live({ ...cur, stage: s.slice(0, 200) }); };
const QUIET_STATUS = ['disabled', 'daily-target-reached', 'no-story', 'dry', 'dup-news', 'denied-before', 'spacing'];
const done = async (status, extra = {}) => { if (!QUIET_STATUS.includes(status) && status !== 'queued') await tell(`⚠️ فيديو ما كملش (${status})${extra.topic ? `\n«${extra.topic}»` : ''}\n${lines.slice(-2).join('\n')}`); flog.runs.push({ at: new Date().toISOString(), status, ...extra, log: lines.slice(-40) });
  if (!['queued', 'dry'].includes(status) && extra.id) fs.rmSync(path.join(ROOT, 'videos', extra.id), { recursive: true, force: true }); // فيديو ما كملش ما يفضلش في الريبو
  flog.runs = flog.runs.slice(-200); await live({ ...cur, stage: `خلصت الدورة: ${status}` }); writeJson(LOGF, flog); console.log(`\n== ${status}`); process.exit(0); };

if (!cfg.enabled) await done('disabled');
// حد يومي (الكوتة): ما نعملش أكتر من dailyTarget في اليوم
// اليوم بتوقيت مصر (مش UTC): الحد بيتصفّر 12 بالليل في القاهرة مش 2 الفجر
const cairoDay = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const today = cairoDay(Date.now());
const madeToday = flog.runs.filter((r) => r.status === 'queued' && cairoDay(r.at) === today).length;
const requests = readJson(path.join(ROOT, 'data/requests.json'), []);
// فيديو النفي (من فريق متابعة النفي) ليه الأولوية على أي حاجة، وما بيقفش عند الحد اليومي
// 🧯 قاطع الدايرة: أي طلب اتجرّب 3 مرات ووقع يتركن ويتبلّغ صاحب القناة — المصنع عمره ما يقف على حاجة واحدة (درس فيديو النفي 68: 28 ساعة واقفين)
for (const r of requests.filter((x) => x.status === 'pending' && (x.tries || 0) >= 3)) { r.status = 'parked'; r.parkedAt = new Date().toISOString(); await tell(`🧯 ركنت طلب وقع 3 مرات عشان المصنع ما يقفش:\n«${r.story?.topic || r.text || r.corrects}»\nفريق الإصلاح هيدوّر على السبب.`).catch(() => {}); }
const req = requests.find((r) => r.status === 'pending' && r.kind === 'denial') || requests.find((r) => r.status === 'pending');
if (req) { req.tries = (req.tries || 0) + 1; writeJson(path.join(ROOT, 'data/requests.json'), requests); } // بيتحفظ حتى لو الدورة وقعت بعد كده
const DENIAL = req?.kind === 'denial' ? req : null;
if (madeToday >= cfg.dailyTarget && !DENIAL) await done('daily-target-reached', { madeToday });
// ساعة بين كل فيديو والتاني (طلب صاحب القناة) — فيديو النفي/التصحيح بس مستعجل ومن غير انتظار
{ const lq = [...flog.runs].reverse().find((r) => r.status === 'queued'); const since = lq ? (Date.now() - new Date(lq.at)) / 60000 : 999;
  const gap = cfg.gapMin ?? 60; if (!DENIAL && since < gap) await done('spacing', { waitMin: Math.ceil(gap - since) }); }

// 1) التريند + التحقيق
const topics = readJson(path.join(ROOT, 'data/topics.json'), []);
const recent = topics.filter((t) => Date.now() - new Date(t.at) < 5 * 86400e3).map((t) => t.topic);
for (const x of readJson(path.join(ROOT, 'data/posts.json'), [])) if (x.title && Date.now() - new Date(x.recordedAt || x.publishAt) < 5 * 86400e3 && !recent.includes(x.title)) recent.push(x.title); // المنشور فعلًا كمان (مش بس سجل المصنع)
const onErr = async (e) => { if (globalThis.__vid) fs.rmSync(path.join(ROOT, 'videos', globalThis.__vid), { recursive: true, force: true }); if (/429|quota/i.test(String(e?.message))) await done('llm-quota', { error: String(e.message).slice(0, 200) }); console.error(e); await tell(`✗ المصنع وقع: ${String(e?.message || e).slice(0, 300)}`); process.exit(1); };
process.on('unhandledRejection', onErr); process.on('uncaughtException', onErr);
log('🔎 بدوّر على أقوى تريند في الجرايد الكبيرة');
const lastQ = [...flog.runs].reverse().find((r) => r.status === 'queued');
const idleMin = lastQ ? Math.round((Date.now() - new Date(lastQ.at)) / 60000) : 999;
const denied = readJson(path.join(ROOT, 'data/watch.json'), { items: {} }); // الأخبار اللي اتنفت ما تتعملش تاني
for (const [vid, w] of Object.entries(denied.items || {})) if (w.state === 'denied') { const tp = topics.find((x) => x.id === vid); if (tp) recent.push(tp.topic, w.summary || ''); }
if (DENIAL) log(`🚨 فيديو نفي/تصحيح لخبر ${DENIAL.corrects}: ${DENIAL.story.denial.summary}`);
const learned = DENIAL ? null : await learn({ log }).catch((e) => (log(`⚠️ التعلّم من الأرقام: ${e.message}`), null)); // 📈 الجمهور بيتفرج على إيه
const story = DENIAL ? DENIAL.story : await pickStory({ recent, log, request: req?.text, idleMin, learned });
if (req && !DENIAL) { req.status = story ? 'done' : 'not-found'; req.at2 = new Date().toISOString(); writeJson(path.join(ROOT, 'data/requests.json'), requests); if (!story) await tell(`🔎 الموضوع اللي طلبته «${req.text}» ما لقيتهوش في جريدتين كبار — مش هعمله عشان المصداقية.`); }
if (!story) await done('no-story');
// 🛡️ فريق متابعة النفي قبل ما نبدأ: الحقيقة دي اتصححت/اتنفت رسميًا؟ (درس صلاح 70/68: فيفا كان صحح قبلها بيوم)
// 🔒 حارس النشر قبل ما نصرف دورة: الخبر ده اتنشر فعلًا في فيديو تاني؟ (المنشورات الحقيقية مش سجل المصنع بس)
if (!DENIAL) { const d = await sameNews({ id: 'new', topic: story.topic }, { youtube: { title: (story.facts || []).map((f) => f.fact || f).join(' ').slice(0, 200) } }, readJson(path.join(ROOT, 'data/posts.json'), [])).catch(() => '');
  if (d) { log(`🔒 نفس خبر اتنشر قبل كده: ${d}`); topics.push({ at: new Date().toISOString(), topic: story.topic, id: 'dup' }); writeJson(path.join(ROOT, 'data/topics.json'), topics.slice(-300)); await done('dup-news', { topic: story.topic, why: d }); } }
if (!DENIAL) { const dc = await denialCheck(story, Date.now(), log).catch((e) => (log(`⊘ فحص النفي: ${e.message}`), { denied: false }));
  if (dc.denied) { log(`🚨 فريق النفي وقف القصة: ${dc.summary} (${(dc.papers || []).join('، ')})`); topics.push({ at: new Date().toISOString(), topic: story.topic, id: 'denied' }); writeJson(path.join(ROOT, 'data/topics.json'), topics.slice(-300)); await done('denied-before', { topic: story.topic, why: dc.summary }); } }
if (!DRY) await tell(`🎬 بدأت في فيديو جديد:\n«${story.topic}»\n📰 ${new Set(story.sources.map((x) => x.paper)).size} جرايد · ${new Date().toLocaleTimeString('ar-EG', { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit' })}\n\nالفيديو عن إيه:\n${(story.facts || []).slice(0, 3).map((f) => `• ${f.fact || f}`).join('\n')}\n\nهبعتلك الفيديو أول ما يجهز.`);

// فيديو النفي: قواعد كتاب خبرة فريق النفي (DENIAL_PLAYBOOK.md)
const DENIAL_NOTES = DENIAL ? [`ده فيديو نفي/تصحيح: أول جملة هي النفي الرسمي نفسه بوضوح واسم اللي نفى (${story.denial.denier})`, story.denial.wasLive ? `إحنا كنا نشرنا قبل كده «${story.denial.original}» — قولها بصراحة واحترام: الخبر ده طلع غير صحيح والرد الرسمي بيقول كذا` : `الخبر اللي اتداول: «${story.denial.original}» — وضّح إنه اتنفى`, 'ممنوع «كذب/فضيحة/فبركة» وممنوع مهاجمة أي جريدة'] : [];
// 2) هوك → سيناريو → مراجعة مستقلة
const hk = await hooks(DENIAL ? { ...story, topic: `${story.topic} — الهوك لازم يبدأ بالنفي الرسمي` } : story); if (!hk.best) await done('no-hook', { topic: story.topic });
log(`🪝 الهوك: ${hk.best}`);
let sc; let rv; let notes = [];
for (let a = 0; a < 3; a++) { // سيناريو → مراجعة مستقلة → إعادة كتابة بملاحظات المراجع لحد ما يعدّي
  const draft = await script(story, hk.best, [...DENIAL_NOTES, ...notes]);
  rv = await reviewScript(story, draft);
  if (rv.issues?.length) log(`🔎 مراجعة السيناريو (${a + 1}): ${rv.issues.join(' | ')}`);
  if (rv.dropped) log(`✂️ المراجع شال ${rv.dropped} سطر مالوش سند`);
  sc = { lines: rv.lines.map(({ support, ...l }) => l) };
  const w = sc.lines.map((l) => l.vo).join(' ').split(/\s+/).length;
  if (rv.hookOk && sc.lines.length >= 9 && w >= 150 && sc.lines.at(-1)?.id === 'outro') break; // فوق الدقيقة (شرط ربح تيك توك)
  notes = [...(rv.issues || []), `بعد شيل السطور اللي مالهاش سند فضل ${sc.lines.length} سطر و${w} كلمة — محتاجين 155 لـ 200 كلمة: زوّد السياق من الحقايق المؤكدة F، وسطور «تحليل كادر كورة» (analysis) من غير معلومات جديدة`];
}
if (!rv.hookOk) await done('hook-unsupported', { topic: story.topic, issues: rv.issues });
const nWords = sc.lines.map((l) => l.vo).join(' ').split(/\s+/).length;
if (sc.lines.length < 5 || nWords < 60 || nWords > 230 || sc.lines.at(-1).id !== 'outro') await done('script-shape', { topic: story.topic, nWords });
for (const l of sc.lines) l.hi = (l.hi || []).filter((h) => h && l.vo.includes(h));

// 3) رقم الفيديو + الفولدر
const used = [...fs.readdirSync(path.join(ROOT, 'videos')), ...fs.readdirSync(path.join(ROOT, 'queue'))].map((x) => parseInt(x, 10)).filter(Number.isFinite);
const num = String(Math.max(1, ...used) + 1).padStart(2, '0');
const slug = (story.slug || 'news').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-/g, '').slice(0, 30).replace(/-+$/, '') || 'news';
const id = `${num}-${slug}`; const dir = path.join(ROOT, 'videos', id); fs.mkdirSync(path.join(dir, 'final'), { recursive: true });
Object.assign(cur, { topic: story.topic, id }); log(`🎬 ${id}: ${story.topic}`); globalThis.__vid = id;
writeJson(path.join(dir, 'story.json'), { ...story, hooks: hk.all, scriptReview: rv.issues || [] });
fs.writeFileSync(path.join(dir, 'sources.md'), `# ${story.topic}\n\n## الحقايق المؤكدة\n${factsText(story)}\n\n## المصادر\n${story.sources.map((s) => `- ${s.paper}: ${s.title} — ${s.url} (${s.date || ''})`).join('\n')}\n`);
writeJson(path.join(dir, 'script.json'), { version: 2, lines: sc.lines });
if (DRY) await done('dry', { id, topic: story.topic });

// 4) صورة مرخصة (اختياري) + المشاهد
const media = path.join(ROOT, 'motion/public/media'); fs.mkdirSync(media, { recursive: true });
const photos = await findPhotos(story.people, id, media, log).catch((e) => (log(`⊘ صور: ${e.message}`), []));
const photo = photos[0] || null;
// صور السياق (منتخب/نادي/استاد/جمهور) عشان مفيش مشهد يطلع كتابة على خلفية فاضية
const ctxPhotos = [...await findContext(story, id, media, log).catch((e) => (log(`⊘ صور السياق: ${e.message}`), [])),
  ...await findClips(id, media, log).catch((e) => (log(`⊘ اللقطات: ${e.message}`), []))];
let sn; let errs = [];
for (let a = 0; a < 3; a++) {
  sn = await scenes(story, sc.lines, photos.map((p) => ({ src: p.src, label: p.label, credit: p.credit, focusX: p.focusX, person: p.person })));
  sn.scenes = (sn.scenes || []).filter((s) => s.type !== 'photo' || photos.some((p) => p.src === s.src));
  for (const s of sn.scenes) if (s.type === 'photo') { const p = photos.find((x) => x.src === s.src); Object.assign(s, { label: p.label, credit: p.credit, person: p.person, focusX: s.focusX ?? p.focusX }); }
  errs = checkScenes(sn, sc.lines); if (!errs.length) break; log(`⟳ المشاهد: ${errs.join(' | ')}`);
}
// آخر حماية: أي صورة لسه على كلام مش عن صاحبها → تتحول لعنوان موشن (ما فيش صورة غلط تطلع أبدًا)
const swapBad = (x) => { for (const s of photoMismatches(x, sc.lines)) { log(`🖼️ فريق الصور: شلت صورة ${s.person} من «${s.from}» (الكلام مش عنه)`); for (const k of ['src', 'label', 'credit', 'badge', 'zoom', 'focusX', 'person']) delete s[k]; s.type = 'headline'; s.title = s.title || story.topic.slice(0, 26); } errs = checkScenes(x, sc.lines); };
if (errs.length && errs.every((e) => e.startsWith('صورة '))) swapBad(sn);
if (errs.length) await done('scenes-failed', { id, errs });
ensureCards(sn, sc.lines, story.people, photos, log);
mixPhotos(sn, sc.lines, [...photos, ...ctxPhotos], log, story.topic);
const papers = [...new Set(story.sources.map((s) => s.paper))];
const photoList = photos.map((p) => ({ src: p.src, label: p.label, credit: p.credit, focusX: p.focusX, person: p.person }));
const saveScenes = () => writeJson(path.join(dir, 'scenes.json'), { trend: sn.trend, keep: sn.keep || [], sources: `المصادر: ${papers.join(' · ')}`, scenes: sn.scenes });
saveScenes();

// 5) الصوت (طلب واحد) + مراجعة الصوت
log('🎙️ بسجّل الصوت');
try { await voice(dir, sc.lines, log); } catch (e) { if (e instanceof QuotaError) await done('tts-quota', { id, error: e.message }); throw e; }

// 6) الخطة + الرندر + 7) مراجعة الجودة — ولو فيه مشاكل: فريق الإصلاح يصلّح ونرندر تاني (لحد 3 مرات) بدل ما الفيديو يتلغي
const social = path.join(dir, 'final', `${id}-social.mp4`); const yt = path.join(dir, 'final', `${id}-youtube.mp4`);
const HARD = /احتشام|محتشم|عري|غير لائق|modest/i;
let plan; let qa; let fixes = 0;
for (let round = 0; ; round++) {
  execFileSync('python3', [path.join(ROOT, 'scripts/build_plan.py'), dir], { stdio: 'ignore' });
  plan = readJson(path.join(dir, 'build/plan.json'));
  fs.copyFileSync(path.join(dir, 'build/voice.wav'), path.join(media, 'voice.wav'));
  log(round ? `🎞️ برندر تاني بعد الإصلاح (${round})` : '🎞️ بعمل الرندر (موشن + صور)');
  execFileSync('npx', ['remotion', 'render', 'src/index.ts', 'NewsShort', social, `--props=${path.join(dir, 'build/plan.json')}`, '--codec=h264', '--crf=19', '--audio-bitrate=192k', '--log=error', `--concurrency=${process.env.RENDER_CONCURRENCY || '100%'}`], { cwd: path.join(ROOT, 'motion'), stdio: 'inherit' });
  log(`🎞️ اترندر: ${plan.duration}ث${plan.duration < 61 ? ' ⚠️ أقل من دقيقة (تيك توك مش هيحاسب عليه)' : ''}`);
  log('🧐 مراجعة الجودة النهائية');
  qa = await reviewFrames(social, plan, dir);
  if (qa.pass) break;
  const probs = qa.problems || [];
  log(`⚠️ مراجعة الجودة لقت: ${probs.map((p) => `فريم ${p.frame}: ${p.issue}`).join(' | ')}`);
  if (round >= 3) {
    if (probs.some((p) => HARD.test(p.issue))) await done('qa-failed', { id, problems: probs });
    log('↪️ مشاكل بسيطة فاضلة — الفيديو هيوصلك بملاحظات المراجعة وإنت تقرر'); break;
  }
  log('🛠️ فريق الإصلاح شغال');
  let fixed = null;
  for (let a = 0; a < 2 && !fixed; a++) {
    const cand = await fixScenes(story, sc.lines, sn, probs, photoList).catch((e) => (log(`⊘ الإصلاح: ${e.message}`), null));
    if (!cand) continue;
    cand.scenes = (cand.scenes || []).filter((s) => s.type !== 'photo' || photos.some((p) => p.src === s.src));
    for (const s of cand.scenes) if (s.type === 'photo') { const p = photos.find((x) => x.src === s.src); Object.assign(s, { label: p.label, credit: p.credit, person: p.person, focusX: s.focusX ?? p.focusX }); }
    const e2 = checkScenes(cand, sc.lines); if (e2.length) { log(`⟳ الإصلاح: ${e2.join(' | ')}`); continue; }
    fixed = cand;
  }
  if (!fixed) { if (probs.some((p) => HARD.test(p.issue))) await done('qa-failed', { id, problems: probs }); log('↪️ ما قدرناش نصلّح أكتر — الفيديو هيوصلك بملاحظات المراجعة'); break; }
  if (photoMismatches(fixed, sc.lines).length) swapBad(fixed);
  mixPhotos(fixed, sc.lines, [...photos, ...ctxPhotos], () => {}, story.topic);
  sn = fixed; saveScenes(); fixes++;
}
const music = path.join(ROOT, 'assets/music/music.mp3');
execFileSync(`${FF}ffmpeg`, ['-loglevel', 'error', '-y', '-i', social, '-stream_loop', '-1', '-i', music, '-filter_complex', `[1:a]volume=0.07,afade=t=in:d=0.5,afade=t=out:st=${Math.max(0, plan.duration - 1.2)}:d=1.2[m];[0:a][m]amix=inputs=2:duration=first:normalize=0[a]`, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', yt]);
execFileSync(`${FF}ffmpeg`, ['-loglevel', 'error', '-y', '-ss', '1.2', '-i', social, '-frames:v', '1', '-q:v', '2', path.join(dir, 'final', `${id}-cover.jpg`)]);
const srt = (t) => { const ms = Math.round(t * 1000); const h = String(Math.floor(ms / 3600000)).padStart(2, '0'), m = String(Math.floor(ms / 60000) % 60).padStart(2, '0'), s = String(Math.floor(ms / 1000) % 60).padStart(2, '0'); return `${h}:${m}:${s},${String(ms % 1000).padStart(3, '0')}`; };
fs.writeFileSync(path.join(dir, 'final', `${id}.ar.srt`), plan.captions.map((c, i) => `${i + 1}\n${srt(c.start)} --> ${srt(c.end)}\n${c.text.replace(/\*/g, '')}\n`).join('\n'));
const qaNotes = qa.pass ? [] : (qa.problems || []);
log(qa.pass ? `✓ مراجعة الجودة عدّت${fixes ? ` بعد ${fixes} إصلاح` : ''}` : '⚠️ مراجعة الجودة: فيه ملاحظات بسيطة');

// 8) فريق العناوين
const t = await makeTitles({ topic: story.topic, script: sc.lines.map((l) => l.vo).join('\n'), facts: factsText(story) });
writeJson(path.join(dir, 'titles.json'), t);
const f = (x) => `final/${id}-${x}`;
writeJson(path.join(dir, 'publish.json'), {
  id, approved: false, approvedBy: null,
  youtube: { file: f('youtube.mp4'), srt: `final/${id}.ar.srt`, title: t.youtube.title, description: t.youtube.description, tags: ['كادر كورة', 'كورة', ...(story.people || []).map((p) => p.ar)] },
  facebook: { file: f('social.mp4'), srt: `final/${id}.ar.srt`, caption: t.facebook.caption },
  instagram: { file: f('social.mp4'), caption: t.instagram.caption, cover: f('cover.jpg') },
  tiktok: { file: f('social.mp4'), caption: t.tiktok.caption, cover: f('cover.jpg') },
});

// 9) رفع الملفات (ريليس خاص) + تذكرة الطابور بمواعيد فريق المواعيد
const rel = `v-${id}`;
{ const files = [social, yt, path.join(dir, 'final', `${id}-cover.jpg`), path.join(dir, 'final', `${id}.ar.srt`)];
  // ريليس بنفس الاسم من محاولة قبل كده وقعت بعد الرفع → نرفع فوقه (كان بيلف 28 ساعة على فيديو النفي 68 والمصنع واقف)
  try { execFileSync('gh', ['release', 'create', '-R', DATA_REPO, rel, ...files, '--title', id, '--notes', story.topic], { cwd: ROOT, stdio: 'inherit', env: dataEnv() }); } catch { execFileSync('gh', ['release', 'upload', '-R', DATA_REPO, rel, ...files, '--clobber'], { cwd: ROOT, stdio: 'inherit', env: dataEnv() }); } }
const sched = JSON.parse(execFileSync('node', [path.join(ROOT, 'scripts/schedule.mjs'), '--type', story.type || 'news'], { encoding: 'utf8' }).trim().split('\n').pop());
const queued = fs.readdirSync(path.join(ROOT, 'queue')).filter((x) => x.endsWith('.json')).map((x) => readJson(path.join(ROOT, 'queue', x)));
const slot = (p) => { // نشر مباشر (cfg.publishNow): دلوقتي على طول — بس مش فيديوهين على نفس المنصة في أقل من 20 دقيقة
  const now = !!cfg.publishNow; if (now) return new Date().toISOString(); // الأخبار تنزل على طول — من غير فاصل ولا تأخير (طلب صاحب القناة)
  let at = new Date(sched[p]).getTime();
  for (let i = 0; i < 80; i++) {
    const h = cairoHour(new Date(at).toISOString());
    const live = queued.filter((q) => q.platforms?.[p]?.status !== 'cancelled');
    const clash = live.some((q) => q.platforms?.[p]?.at && Math.abs(new Date(q.platforms[p].at) - at) < (now ? 20 : 50) * 60e3);
    if (!clash && (now || !(h >= 1 && h < 10))) break; at += (now ? 10 : 30) * 60e3;
  }
  return new Date(at).toISOString();
};
// كوتة يوتيوب (~6 رفعات في اليوم): الزيادة تتنشر على فيس وإنستا بس
const ytToday = queued.filter((q) => q.platforms?.youtube && (q.createdAt || '').startsWith(today)).length;
const plats = cfg.platforms.filter((p) => p !== 'youtube' || ytToday < (cfg.youtubeDaily ?? 6));
const ticket = { id, release: rel, topic: story.topic, ...(DENIAL ? { kind: 'denial', corrects: DENIAL.corrects } : {}), approved: !!cfg.autoApprove && !qaNotes.length, approvedBy: cfg.autoApprove && !qaNotes.length ? cfg.approvedBy : null, createdAt: new Date().toISOString(), qa: { script: rv.issues || [], frames: qaNotes.length ? qaNotes : 'pass', fixes }, platforms: Object.fromEntries(plats.map((p) => [p, { at: slot(p), status: 'pending' }])) };
writeJson(path.join(ROOT, 'queue', `${id}.json`), ticket);
topics.push({ at: new Date().toISOString(), topic: story.topic, id }); writeJson(path.join(ROOT, 'data/topics.json'), topics.slice(-300));
for (const p of [...photos, ...ctxPhotos]) fs.rmSync(path.join(media, p.file), { force: true });
log(`📬 في الطابور${ticket.approved ? ' (موافقة دائمة من صاحب القناة)' : ' — مستني موافقتك'}: ${Object.entries(ticket.platforms).map(([p, v]) => `${p} ${v.at}`).join(' · ')}`);
await sendVideo(social, `✅ فيديو جاهز: ${t.youtube.title}\n${plan.duration} ثانية · مواعيد النشر: ${Object.entries(ticket.platforms).map(([p, v]) => `${p} ${new Date(v.at).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit', weekday: 'short' })}`).join(' · ')}${qaNotes.length ? `\n⚠️ ملاحظات المراجعة:\n${qaNotes.map((p) => `• ${p.issue}`).join('\n')}` : ''}${ticket.approved ? '\n(موافقة دائمة — هيتنشر لوحده)' : '\nتنشره؟'}`, id);
if (DENIAL) { DENIAL.status = 'done'; DENIAL.video = id; DENIAL.at2 = new Date().toISOString(); writeJson(path.join(ROOT, 'data/requests.json'), requests); } // طلب النفي بيتقفل بس لما الفيديو يدخل الطابور
await done('queued', { id, topic: story.topic });
