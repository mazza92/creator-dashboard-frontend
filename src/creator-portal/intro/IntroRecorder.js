import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styled, { css, keyframes } from 'styled-components';
import { apiClient } from '../../config/api';
import IntroReel from '../../components/intro/IntroReel';
import CameraHelp from './CameraHelp';
import { DEFAULT_TAKES, normalizeScript } from './introScript';
import {
  MAX_FILE_BYTES, MAX_TAKE_MS, TAKE_COUNT, cameraErrorKind, composeThumb, formatClock, frameCanvas,
  introApiError, pickRecorderMime, posterFromCanvas, uploadIntroFiles, uploadMime,
} from './introMedia';

/**
 * Creator intro recorder (v1): 3 live takes of max 10 s, each with a line Newcollab wrote, then a review of the
 * three, then Save (browser → storage via signed URLs, then PUT /api/creator/intro). Recording happens live in
 * the camera only: if the camera is unavailable the creator gets help to allow it or to open the page on a phone.
 *
 * Props: onClose(), onSaved(intro), script (optional { takes } to skip the GET), api (defaults to apiClient).
 */

const MIN_TAKE_MS = 1500;

function revoke(url) {
  try { if (url) URL.revokeObjectURL(url); } catch { /* ignore */ }
}

export default function IntroRecorder({ onClose, onSaved, script: scriptProp, api = apiClient }) {
  const [takesScript, setTakesScript] = useState(() => (scriptProp ? normalizeScript(scriptProp) : DEFAULT_TAKES));
  const [stage, setStage] = useState('record'); // record | review | saving | saved
  const [idx, setIdx] = useState(0);
  const [takes, setTakes] = useState([null, null, null]);
  const [cam, setCam] = useState({ status: 'starting', kind: '' });
  const [attempt, setAttempt] = useState(0);
  const [facing, setFacing] = useState('user');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(null);
  const [soundOn, setSoundOn] = useState(false);

  const previewRef = useRef(null);
  const streamRef = useRef(null);
  const recRef = useRef(null);
  const timerRef = useRef(null);
  const posterTimerRef = useRef(null);
  const posterCanvasRef = useRef(null);
  const uploadState = useRef({ batch: '', done: {} });
  const takesRef = useRef(takes);
  takesRef.current = takes;

  // Script: personal lines from the backend; the defaults keep the recorder usable if that call fails.
  useEffect(() => {
    if (scriptProp) return undefined;
    let live = true;
    api.get('/api/creator/intro')
      .then((res) => { if (live) setTakesScript(normalizeScript(res?.data?.script)); })
      .catch(() => {});
    return () => { live = false; };
  }, [api, scriptProp]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      takesRef.current.forEach((t) => { if (t) { revoke(t.url); revoke(t.poster.url); } });
    };
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // Camera on while recording takes; off in review / saving.
  useEffect(() => {
    if (stage !== 'record') { stopStream(); return undefined; }
    let live = true;
    const secure = typeof window === 'undefined' || window.isSecureContext !== false;
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
    const hasApi = !!(md && md.getUserMedia) && typeof MediaRecorder !== 'undefined';
    if (!secure || !hasApi) {
      setCam({ status: 'error', kind: cameraErrorKind(null, { secure, hasApi }) });
      return undefined;
    }
    setCam((c) => ({ status: c.status === 'live' ? 'live' : 'starting', kind: '' }));
    md.getUserMedia({
      video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: { echoCancellation: true, noiseSuppression: true },
    })
      .then((stream) => {
        if (!live) { stream.getTracks().forEach((t) => t.stop()); return; }
        stopStream();
        streamRef.current = stream;
        if (previewRef.current) {
          previewRef.current.srcObject = stream;
          const p = previewRef.current.play();
          if (p && p.catch) p.catch(() => {});
        }
        setCam({ status: 'live', kind: '' });
      })
      .catch((err) => { if (live) setCam({ status: 'error', kind: cameraErrorKind(err) }); });
    return () => { live = false; };
  }, [stage, facing, attempt, stopStream]);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    clearTimeout(posterTimerRef.current);
    if (recRef.current && recRef.current.state !== 'inactive') {
      recRef.current.onstop = null;
      try { recRef.current.stop(); } catch { /* ignore */ }
    }
    stopStream();
  }, [stopStream]);

  // Re-attach the stream when the preview element remounts (after reviewing a take).
  const attachPreview = useCallback((el) => {
    previewRef.current = el;
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
    }
  }, []);

  const current = takes[idx];

  const stopRecording = useCallback(() => {
    clearInterval(timerRef.current);
    const rec = recRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
  }, []);

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;
    setNote('');
    setError('');
    const mimeType = pickRecorderMime();
    let rec;
    try {
      rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 2500000 });
    } catch {
      setCam({ status: 'error', kind: 'unsupported' });
      return;
    }
    const chunks = [];
    const startedAt = Date.now();
    posterCanvasRef.current = null;
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      setRecording(false);
      clearTimeout(posterTimerRef.current);
      const durationMs = Math.min(MAX_TAKE_MS, Date.now() - startedAt);
      if (durationMs < MIN_TAKE_MS) {
        setNote('That was very short. Tap record and say the whole line.');
        setElapsed(0);
        return;
      }
      const mime = uploadMime(rec.mimeType || mimeType) || 'video/webm';
      const blob = new Blob(chunks, { type: mime });
      if (blob.size > MAX_FILE_BYTES) {
        setNote('That take is too large to upload. Record it again.');
        return;
      }
      let canvas = posterCanvasRef.current;
      if (!canvas && previewRef.current) canvas = frameCanvas(previewRef.current);
      let poster = { canvas, blob: null, url: '' };
      try { if (canvas) poster = await posterFromCanvas(canvas); } catch { /* keep a blank poster */ }
      const take = { blob, mime, url: URL.createObjectURL(blob), durationMs, poster };
      setTakes((prev) => {
        const next = prev.slice();
        if (next[idx]) { revoke(next[idx].url); revoke(next[idx].poster.url); }
        next[idx] = take;
        return next;
      });
      setSoundOn(false);
    };
    recRef.current = rec;
    rec.start(500);
    setRecording(true);
    setElapsed(0);
    posterTimerRef.current = setTimeout(() => {
      if (previewRef.current) posterCanvasRef.current = frameCanvas(previewRef.current);
    }, 1000);
    timerRef.current = setInterval(() => {
      const ms = Date.now() - startedAt;
      setElapsed(Math.min(ms, MAX_TAKE_MS));
      if (ms >= MAX_TAKE_MS) stopRecording();
    }, 100);
  };

  const retake = () => {
    setTakes((prev) => {
      const next = prev.slice();
      if (next[idx]) { revoke(next[idx].url); revoke(next[idx].poster.url); }
      next[idx] = null;
      return next;
    });
    setElapsed(0);
    setNote('');
  };

  const useTake = () => {
    const nextMissing = takes.findIndex((t, i) => !t && i !== idx);
    setElapsed(0);
    if (nextMissing >= 0) setIdx(nextMissing);
    else setStage('review');
  };

  const redo = (i) => {
    setIdx(i);
    setTakes((prev) => {
      const next = prev.slice();
      if (next[i]) { revoke(next[i].url); revoke(next[i].poster.url); }
      next[i] = null;
      return next;
    });
    setElapsed(0);
    setStage('record');
  };

  const close = () => {
    if (recording) stopRecording();
    if (stage !== 'saved' && takes.some(Boolean) && typeof window !== 'undefined'
      && !window.confirm('Discard your takes?')) return;
    stopStream();
    onClose && onClose();
  };

  const save = async () => {
    setError('');
    setStage('saving');
    try {
      const st = uploadState.current;
      let thumbBlob = st.thumbBlob;
      if (!thumbBlob) {
        thumbBlob = await composeThumb(takes.map((t) => t.poster.canvas));
        st.thumbBlob = thumbBlob;
      }
      const files = [];
      takes.forEach((t, i) => {
        files.push({ slot: `take${i + 1}`, blob: t.blob, mime: t.mime });
        files.push({ slot: `poster${i + 1}`, blob: t.poster.blob || thumbBlob, mime: 'image/jpeg' });
      });
      files.push({ slot: 'thumb', blob: thumbBlob, mime: 'image/jpeg' });
      const urls = await uploadIntroFiles(api, files, st, setProgress);
      const body = {
        takes: takes.map((t, i) => ({
          n: i + 1,
          video_url: urls[`take${i + 1}`],
          poster_url: urls[`poster${i + 1}`],
          mime: t.mime,
          duration_ms: Math.round(t.durationMs),
        })),
        thumb_url: urls.thumb,
      };
      let res;
      try {
        res = await api.put('/api/creator/intro', body);
      } catch (e) {
        throw new Error(introApiError(e, 'Could not save your intro. Try again.'));
      }
      if (res?.data && res.data.success === false) throw new Error(res.data.error || 'Could not save your intro. Try again.');
      const intro = res?.data?.intro || {
        ...body,
        takes: body.takes.map((t, i) => ({ ...t, caption: takesScript[i].caption })),
        updated_at: new Date().toISOString(),
      };
      setStage('saved');
      onSaved && onSaved(intro);
    } catch (e) {
      setError(e.message || 'Upload failed. Try again.');
      setStage('review');
    }
  };

  // When a take was redone, its old uploaded files and the thumb must go up again.
  useEffect(() => {
    if (stage !== 'record') return;
    uploadState.current = { batch: uploadState.current.batch, done: {} };
  }, [stage]);

  const line = takesScript[idx] || DEFAULT_TAKES[idx];
  const words = String(line.say || '').split(/\s+/).filter(Boolean);
  const lit = recording ? Math.ceil(words.length * Math.min(1, (elapsed + 600) / MAX_TAKE_MS)) : words.length;

  let body;
  if (stage === 'record' && cam.status === 'error') {
    body = (
      <CameraHelp
        kind={cam.kind}
        onRetry={() => { setCam({ status: 'starting', kind: '' }); setAttempt((a) => a + 1); }}
        onClose={close}
      />
    );
  } else if (stage === 'record') {
    body = (
      <Stage>
        {current ? (
          <Feed
            key={current.url}
            src={current.url}
            autoPlay
            loop
            playsInline
            muted={!soundOn}
            onClick={() => setSoundOn((s) => !s)}
          />
        ) : (
          <Feed ref={attachPreview} autoPlay muted playsInline $mirror={facing === 'user'} />
        )}
        <Shade />
        <Top>
          <Segments aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <i key={i} data-state={takes[i] ? 'done' : i === idx ? 'now' : undefined} />
            ))}
          </Segments>
          <TitleRow>
            <h2>Take {idx + 1} of {TAKE_COUNT} · {line.title}</h2>
            <Round type="button" aria-label="Close" onClick={close}>✕</Round>
          </TitleRow>
          <Script>
            <Kicker>Say this · about 10 sec</Kicker>
            <Say aria-live="off">
              “{words.map((w, i) => <span key={`${w}-${i}`} data-dim={i >= lit ? '1' : undefined}>{w}{i < words.length - 1 ? ' ' : ''}</span>)}”
            </Say>
            {line.tip ? <TipText>{line.tip}</TipText> : null}
          </Script>
        </Top>

        <Bottom>
          {note ? <Note role="status">{note}</Note> : null}
          {current ? (
            <Status><span>Take {idx + 1} · {formatClock(current.durationMs)}</span> {soundOn ? 'Tap video to mute' : 'Tap video for sound'}</Status>
          ) : (
            <Status>
              {recording ? <Rec>REC</Rec> : null}
              <span>{formatClock(elapsed)} / {formatClock(MAX_TAKE_MS)}</span>
            </Status>
          )}
          <Controls>
            <Side>
              <Round type="button" $big disabled={!current || recording} onClick={retake} aria-label="Retake">↺</Round>
              <small>Retake</small>
            </Side>
            {current ? (
              <Side>
                <UseBtn type="button" onClick={useTake} aria-label={takes.every((t, i) => t || i === idx) ? 'Review takes' : 'Use this take'}>✓</UseBtn>
                <small>{takes.every((t, i) => t || i === idx) ? 'Review' : 'Next take'}</small>
              </Side>
            ) : (
              <Side>
                <RecBtn
                  type="button"
                  $on={recording}
                  disabled={cam.status !== 'live'}
                  onClick={recording ? stopRecording : startRecording}
                  aria-label={recording ? 'Stop recording' : 'Start recording'}
                ><i /></RecBtn>
                <small>{cam.status !== 'live' ? 'Starting camera…' : (recording ? 'Stop' : 'Record')}</small>
              </Side>
            )}
            <Side>
              <Round
                type="button"
                $big
                disabled={recording || !!current}
                onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
                aria-label="Flip camera"
              >⇄</Round>
              <small>Flip</small>
            </Side>
          </Controls>
        </Bottom>
      </Stage>
    );
  } else {
    const reelIntro = {
      takes: takes.filter(Boolean).map((t, i) => ({
        n: i + 1, video_url: t.url, poster_url: t.poster.url, caption: takesScript[i].caption,
      })),
    };
    body = (
      <ReviewPane>
        <TitleRow $light>
          <h2>{stage === 'saved' ? 'Your intro is saved' : 'Review your intro'}</h2>
          {stage !== 'saving' ? <Round type="button" aria-label="Close" onClick={close}>✕</Round> : null}
        </TitleRow>
        <ReviewSub>
          {stage === 'saved'
            ? 'Brands see it first on your portfolio, and it goes with every pitch.'
            : 'Press play to watch all three in order. Redo any take you don’t like.'}
        </ReviewSub>
        <ReelBox><IntroReel intro={reelIntro} /></ReelBox>
        {stage === 'review' ? (
          <Redo>
            {takesScript.map((t, i) => (
              <button key={t.n} type="button" onClick={() => redo(i)}>↺ Redo take {i + 1}</button>
            ))}
          </Redo>
        ) : null}
        {error ? <ErrorBox role="alert">{error}</ErrorBox> : null}
        {stage === 'saving' ? (
          <Progress role="status" aria-live="polite">
            <div><span>Uploading {progress ? `${Math.min(progress.file + 1, progress.of)} of ${progress.of}` : '…'}</span><b>{progress ? progress.pct : 0}%</b></div>
            <Meter><i style={{ width: `${progress ? progress.pct : 2}%` }} /></Meter>
            <small>Keep this page open.</small>
          </Progress>
        ) : null}
        {stage === 'review' ? (
          <Primary type="button" onClick={save}>{error ? 'Try again' : 'Save my intro'}</Primary>
        ) : null}
        {stage === 'saved' ? <Primary type="button" onClick={() => onClose && onClose()}>Done</Primary> : null}
      </ReviewPane>
    );
  }

  const root = (
    <Root role="dialog" aria-modal="true" aria-label="Record your intro">
      <Column>{body}</Column>
    </Root>
  );
  return typeof document !== 'undefined' ? createPortal(root, document.body) : root;
}

const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
const pulse = keyframes`0%,100%{opacity:1}50%{opacity:.35}`;

const Root = styled.div`
  position: fixed; inset: 0; z-index: 1400; background: #0b0f17; color: #fff; font-family: ${FONT};
  display: flex; justify-content: center;
`;
const Column = styled.div`
  position: relative; width: 100%; max-width: 480px; height: 100%; overflow: hidden;
  @media (min-width: 700px) { max-width: 440px; margin: 16px 0; height: calc(100% - 32px); border-radius: 28px; }
`;
const Stage = styled.div` position: absolute; inset: 0; background: #111; `;
const Feed = styled.video`
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; background: #111;
  ${(p) => (p.$mirror ? 'transform: scaleX(-1);' : '')}
`;
const Shade = styled.div`
  position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,0) 38%, rgba(0,0,0,0) 62%, rgba(0,0,0,.55) 100%);
`;
const Top = styled.div` position: absolute; left: 0; right: 0; top: 0; padding: calc(14px + env(safe-area-inset-top, 0px)) 16px 0; `;
const Segments = styled.div`
  display: flex; gap: 6px; margin-bottom: 14px;
  i { flex: 1; height: 4px; border-radius: 4px; background: rgba(255,255,255,.35); }
  i[data-state='done'] { background: #6EE7B7; }
  i[data-state='now'] { background: #fff; }
`;
const TitleRow = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  h2 { margin: 0; font: 700 16px/1.25 ${FONT}; color: ${(p) => (p.$light ? '#fff' : '#fff')}; text-shadow: 0 1px 4px rgba(0,0,0,.35); }
`;
const Round = styled.button`
  flex-shrink: 0; width: ${(p) => (p.$big ? '52px' : '36px')}; height: ${(p) => (p.$big ? '52px' : '36px')};
  border-radius: ${(p) => (p.$big ? '16px' : '999px')}; border: 0; cursor: pointer;
  background: rgba(17,24,39,.55); color: #fff; font: 700 ${(p) => (p.$big ? '20px' : '14px')}/1 ${FONT};
  display: grid; place-items: center; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
  &:disabled { opacity: .4; cursor: default; }
  &:focus-visible { outline: 3px solid #6EE7B7; outline-offset: 2px; }
`;
const Script = styled.div`
  margin-top: 16px; padding: 16px 18px; border-radius: 20px;
  background: rgba(60, 45, 45, .55); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
`;
const Kicker = styled.div` font: 800 11.5px/1 ${FONT}; letter-spacing: .1em; text-transform: uppercase; color: #6EE7B7; margin-bottom: 8px; `;
const Say = styled.p`
  margin: 0; font: 800 21px/1.25 ${FONT}; letter-spacing: -.01em; color: #fff;
  span[data-dim] { color: rgba(255,255,255,.5); }
`;
const TipText = styled.p` margin: 10px 0 0; font-size: 13.5px; line-height: 1.4; color: rgba(255,255,255,.85); `;
const Bottom = styled.div`
  position: absolute; left: 0; right: 0; bottom: 0; padding: 0 20px calc(22px + env(safe-area-inset-bottom, 0px));
  display: flex; flex-direction: column; align-items: center; gap: 12px;
`;
const Note = styled.div` background: rgba(17,24,39,.8); border-radius: 12px; padding: 8px 12px; font-size: 13px; `;
const Status = styled.div`
  display: flex; align-items: center; gap: 8px; font: 700 15px/1 ${FONT}; font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 4px rgba(0,0,0,.4);
`;
const Rec = styled.b`
  display: inline-flex; align-items: center; gap: 5px; background: #EF4444; color: #fff; border-radius: 999px; padding: 5px 9px;
  font-size: 12.5px;
  &:before { content: ''; width: 8px; height: 8px; border-radius: 99px; background: #fff; animation: ${pulse} 1.2s ease-in-out infinite; }
  @media (prefers-reduced-motion: reduce) { &:before { animation: none; } }
`;
const Controls = styled.div` width: 100%; display: flex; align-items: flex-end; justify-content: space-between; `;
const Side = styled.div`
  display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 72px;
  small { font: 700 13px/1 ${FONT}; text-shadow: 0 1px 4px rgba(0,0,0,.4); }
`;
const RecBtn = styled.button`
  width: 84px; height: 84px; border-radius: 999px; border: 4px solid #fff; background: transparent; cursor: pointer; padding: 0;
  display: grid; place-items: center;
  i {
    display: block; background: #EF4444; transition: all .2s ease;
    ${(p) => (p.$on ? css`width: 32px; height: 32px; border-radius: 8px;` : css`width: 66px; height: 66px; border-radius: 999px;`)}
  }
  &:disabled { opacity: .5; cursor: default; }
  &:focus-visible { outline: 3px solid #6EE7B7; outline-offset: 3px; }
  @media (prefers-reduced-motion: reduce) { i { transition: none; } }
`;
const UseBtn = styled.button`
  width: 84px; height: 84px; border-radius: 999px; border: 4px solid #fff; background: #0D7A5F; color: #fff; cursor: pointer;
  font: 800 34px/1 ${FONT};
  &:focus-visible { outline: 3px solid #6EE7B7; outline-offset: 3px; }
`;
const ReviewPane = styled.div`
  position: absolute; inset: 0; overflow-y: auto; padding: calc(18px + env(safe-area-inset-top, 0px)) 20px calc(24px + env(safe-area-inset-bottom, 0px));
  background: #0b0f17;
`;
const ReviewSub = styled.p` margin: 6px 0 16px; color: rgba(255,255,255,.75); font-size: 14px; line-height: 1.4; `;
const ReelBox = styled.div` width: min(300px, 31vh, 100%); margin: 0 auto; `;
const Redo = styled.div`
  display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 16px 0 4px;
  button {
    border: 1px solid rgba(255,255,255,.25); background: rgba(255,255,255,.06); color: #fff; border-radius: 999px;
    padding: 9px 13px; font: 600 13px/1 ${FONT}; cursor: pointer;
  }
`;
const ErrorBox = styled.div`
  margin: 14px 0 0; background: #451a1a; border: 1px solid #b91c1c; color: #fecaca; border-radius: 12px; padding: 10px 12px;
  font-size: 13.5px; line-height: 1.4;
`;
const Progress = styled.div`
  margin-top: 18px; font-size: 13.5px;
  div:first-child { display: flex; justify-content: space-between; margin-bottom: 8px; }
  small { display: block; margin-top: 8px; color: rgba(255,255,255,.6); }
`;
const Meter = styled.div`
  height: 8px; border-radius: 8px; background: rgba(255,255,255,.15); overflow: hidden;
  i { display: block; height: 100%; background: #6EE7B7; border-radius: 8px; transition: width .3s ease; }
  @media (prefers-reduced-motion: reduce) { i { transition: none; } }
`;
const Primary = styled.button`
  display: block; width: 100%; margin-top: 18px; border: 0; border-radius: 999px; padding: 16px; cursor: pointer;
  background: #fff; color: #0b0f17; font: 800 15.5px/1 ${FONT};
  &:focus-visible { outline: 3px solid #6EE7B7; outline-offset: 2px; }
`;
