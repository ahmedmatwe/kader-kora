// تركيب الفيديو: مشاهد من المكتبة حسب plan.json + صوت + ترجمة + الهوية
import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig, interpolate, useCurrentFrame } from 'remotion';
import { FontFace, FPS, BgPhoto } from './templates/brand';
import { Instant } from './templates/brand';
import { TrendBar, Watermark, Captions, SourceStrip, type Caption } from './templates/parts';
import * as S from './templates/scenes';

export interface Scene { type: string; start: number; end: number; [k: string]: unknown }
export interface Plan { date?: string; duration: number; audio: string; music?: string; trend: string; sources: string; scenes: Scene[]; captions: Caption[] }

const MAP: Record<string, React.FC<any>> = {
  photo: S.PhotoScene, score: S.ScoreScene, versus: S.VersusScene, claim: S.ClaimScene,
  flashback: S.FlashbackScene, subs: S.SubsScene, verdict: S.VerdictScene, end: S.EndScene,
  quote: S.QuoteScene, stat: S.StatScene, list: S.ListScene, headline: S.HeadlineScene, card: S.CardScene,
};

const Fade: React.FC<{ frames: number; first?: boolean; children: React.ReactNode }> = ({ frames, first, children }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 5, frames - 4, frames], [first ? 1 : 0, 1, 1, 0.6], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};

// المحتوى بينزل لتحت عشان يملا الطول 9:16 (كان محشور في النص اللي فوق) — الخلفيات بتعوّض بالطلوع لفوق
const SHIFT = 100;
export const NewsShort: React.FC<Plan> = (plan) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: '#0A1430' }}>
      <FontFace />
      {plan.scenes.map((sc, i) => {
        const Comp = MAP[sc.type];
        const from = Math.round(sc.start * fps);
        const frames = Math.max(1, Math.round(sc.end * fps) - from);
        return (
          <Sequence key={i} from={from} durationInFrames={frames}><AbsoluteFill style={{ transform: `translateY(${SHIFT}px)` }}>
            <BgPhoto.Provider value={sc.type !== 'photo' && typeof sc.bg === 'string' ? { src: sc.bg as string, focusX: sc.bgFocusX as number | undefined, credit: sc.bgCredit as string | undefined, video: !!sc.bgVideo } : null}><Fade frames={frames} first={i === 0}><Instant.Provider value={i === 0}><Comp {...sc} frames={frames} /></Instant.Provider></Fade></BgPhoto.Provider>
          </AbsoluteFill></Sequence>
        );
      })}
      <TrendBar text={plan.trend} />
      <Watermark date={plan.date} />
      <SourceStrip text={plan.sources} />
      <Captions items={plan.captions} fps={fps} />
      {plan.audio && <Audio src={staticFile(plan.audio)} />}
      {plan.music && <Audio src={staticFile(plan.music)} volume={(f) => 0.07 * Math.min(1, f / 15, (plan.duration * fps - f) / 36)} />}
    </AbsoluteFill>
  );
};
export { FPS };
