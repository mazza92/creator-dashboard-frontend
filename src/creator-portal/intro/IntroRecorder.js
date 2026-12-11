import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styled, { css, keyframes } from 'styled-components';
import { apiClient } from '../../config/api';
import IntroReel from '../../components/intro/IntroReel';
import CameraHelp from './CameraHelp';
import { DEFAULT_TAKES, INTRO_NAME, canRedo, normalizeScript } from './introScript';
import {
  MAX_FILE_BYTES, MAX_TAKE_MS, TAKE_COUNT, cameraErrorKind, composeThumb, formatClock, frameCanvas,
  introApiError, pickRecorderMime, posterFromCanvas, uploadMime,
} from './introMedia';
import { createUploadQueue } from './introUpload';
import { clearIntroDraft, loadIntroDraft, saveIntroDraft } from './introDraft';

/**
 * 30-second creator introduction recorder (v1b): three live sections of max 10 s (Meet me / Product example /
 * Let's create together), each with one prompt, an example line and a tip. One redo per section. Each accepted
 * take uploads in the background (with retries) while the next one is recorded, and takes are kept on the
 * device (IndexedDB) until the intro is saved. The preview plays the three back to back as one clip; "Looks good"
 * saves (PUT /api/creator/intro) as soon as the uploads finish. Live camera only, no file uploads.
 *
 * Props: onClose(), onSaved(intro), script (optional { takes } to skip the GET), api (defaults to apiClient).
 */

const MIN_TAKE_MS = 1500;
const ALL_SLOTS = ['take1', 'poster1', 'take2', 'poster2', 'take3', 'poster3', 'thumb'];

function revoke(url) {
  try { if (url) URL.revokeObjectURL(url); } catch { /* ignore */ }
}

function dropTake(t) {
  if (t) { revoke(t.url); revoke(t.poster.url); }
}

async function restoreTake(saved) {
  if (!saved || !saved.blob) return null;
  let canvas = null;
  try { if (saved.posterBlob && typeof createImageBitmap === 'function') canvas = await createImageBitmap(saved.posterBlob); } catch { /* no poster */ }
  return {
    blob: saved.blob,
    mime: saved.mime,
    durationMs: saved.durationMs,
    url: URL.createObjectURL(saved.blob),
    poster: { canvas, blob: saved.posterBlob || null, url: saved.posterBlob ? URL.createObjectURL(saved.posterBlob) : '' },
  };
}


// Camera failures are reported to our logs (backend /api/track-event) with the browser and permission state,
// so we can debug phones we can't hold. Never blocks or throws.
function reportCameraError(api, err, where) {
  try {
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const base = {
      where,
      name: err && err.name, message: err && String(err.message || '').slice(0, 200),
      ua: nav.userAgent, secure: typeof window !== 'undefined' ? window.isSecureContext : null,
      inFrame: typeof window !== 'undefined' ? window.top !== window.self : null,
      hasMediaDevices: !!(nav.mediaDevices && nav.mediaDevices.getUserMedia),
      hasRecorder: typeof MediaRecorder !== 'undefined',
    };
    const send = (extra) => api.post('/api/track-event', {
      event: 'intro_camera_error', location: JSON.stringify({ ...base, ...extra }).slice(0, 1500),
    }).catch(() => {});
    const perms = nav.permissions && nav.permissions.query;
    if (!perms) { send({}); return; }
    Promise.all(['camera', 'microphone'].map((n) => nav.permissions.query({ name: n })
      .then((r) => r.state).catch(() => 'n/a')))
      .then(([camera, microphone]) => send({ camera, microphone }))
      .catch(() => send({}));
  } catch { /* ignore */ }
}


// A refusal for camera+mic may really be just the microphone (iPhone: Settings → Chrome → Microphone off).
// Probe video alone; if that works, say so. Never throws.
function refinedKind(err) {
  const kind = cameraErrorKind(err);
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
  if (kind !== 'denied' || !md || !md.getUserMedia) return Promise.resolve(kind);
  return md.getUserMedia({ video: true, audio: false })
    .then((s) => { s.getTracks().forEach((t) => t.stop()); return 'mic'; })
    .catch(() => kind);
}

export default function IntroRecorder({ onClose, onSaved, script: scriptProp, api = apiClient }) {
  const [sections, setSections] = useState(() => (scriptProp ? normalizeScript(scriptProp) : DEFAULT_TAKES));
  const [stage, setStage] = useState('record'); // record | review | saving | saved
  const [idx, setIdx] = useState(0);
  const [takes, setTakes] = useState([null, null, null]);
  const [redoUsed, setRedoUsed] = useState([false, false, false]);
  const [cam, setCam] = useState({ status: 'starting', kind: '' });
  const [attempt, setAttempt] = useState(0);
  const [facing, setFacing] = useState('user');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [upload, setUpload] = useState({ total: 0, done: 0, retrying: false, error: '' });
  const [soundOn, setSoundOn] = useState(false);
  const [draftKept, setDraftKept] = useState(false);

  const previewRef = useRef(null);
  const streamRef = useRef(null);
  const recRef = useRef(null);
  const timerRef = useRef(null);
  const posterTimerRef = useRef(null);
  const posterCanvasRef = useRef(null);
  const queueRef = useRef(null);
  const takesRef = useRef(takes);
  takesRef.current = takes;
  if (!queueRef.current) queueRef.current = createUploadQueue(api, { onChange: setUpload });

  // Script: personal lines from the backend; the defaults keep the recorder usable if that call fails.
  // The same call says whose recorder this is, so device drafts stay with their own account.
  const [owner, setOwner] = useState(null);
  useEffect(() => {
    let live = true;
    api.get('/api/creator/intro')
      .then((res) => {
        if (!live) return;
        if (res?.data?.creator_id != null) setOwner(res.data.creator_id);
        if (!scriptProp) setSections(normalizeScript(res?.data?.script));
      })
      .catch(() => {});
    return () => { live = false; };
  }, [api, scriptProp]);

  const persist = useCallback(async (list, used) => {
    const ok = await saveIntroDraft({
      takes: list.map((t) => (t ? { blob: t.blob, mime: t.mime, durationMs: t.durationMs, posterBlob: t.poster.blob } : null)),
      redoUsed: used,
    }, owner);
    setDraftKept(ok);
  }, [owner]);

  const enqueueTake = useCallback((i, t) => {
    const q = queueRef.current;
    q.enqueue(`take${i + 1}`, t.blob, t.mime);
    if (t.poster.blob) q.enqueue(`poster${i + 1}`, t.poster.blob, 'image/jpeg');
  }, []);

  const enqueueThumb = useCallback(async (list) => {
    if (!list.every(Boolean)) return;
    try {
      const blob = await composeThumb(list.map((t) => t.poster.canvas));
      queueRef.current.enqueue('thumb', blob, 'image/jpeg');
    } catch { /* the save reports the missing thumb */ }
  }, []);

  // Takes kept on this device from an earlier visit: restore them and resume where the creator stopped.
  useEffect(() => {
    let live = true;
    if (owner == null) return undefined;
    loadIntroDraft(owner).then(async (draft) => {
      if (!live || !draft) return;
      const restored = await Promise.all(draft.takes.slice(0, 3).map(restoreTake));
      if (!live || !restored.some(Boolean)) return;
      const used = Array.isArray(draft.redoUsed) ? draft.redoUsed.slice(0, 3) : [false, false, false];
      setTakes(restored);
      setRedoUsed(used);
      setDraftKept(true);
      restored.forEach((t, i) => { if (t) enqueueTake(i, t); });
      enqueueThumb(restored);
      const missing = restored.findIndex((t) => !t);
      if (missing >= 0) setIdx(missing); else setStage('review');
    });
    return () => { live = false; };
  }, [owner, enqueueTake, enqueueThumb]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const queue = queueRef.current;
    return () => {
      document.body.style.overflow = prev;
      queue.close();
      takesRef.current.forEach(dropTake);
    };
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // Each section starts on its default camera (selfie); section 2 offers the back camera.
  useEffect(() => { setFacing('user'); }, [idx]);

  // Camera on while recording; off in the preview.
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
    // Ideal constraints first; on anything but a refusal, retry with plainer ones (some phones reject the extras).
    const attempts = [
      { video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: true } },
      { video: { facingMode: facing }, audio: true },
      { video: true, audio: true },
    ];
    const open = (i) => md.getUserMedia(attempts[i]).catch((err) => {
      const refused = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
      if (refused || i >= attempts.length - 1) throw err;
      return open(i + 1);
    });
    open(0)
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
      .catch((err) => {
        if (!live) return;
        const detail = [err && err.name, err && err.message].filter(Boolean).join(': ').slice(0, 160);
        setCam({ status: 'error', kind: cameraErrorKind(err), detail });
        refinedKind(err).then((k) => { if (live && k !== cameraErrorKind(err)) setCam({ status: 'error', kind: k, detail }); });
        reportCameraError(api, err, 'open');
      });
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

  const attachPreview = useCallback((el) => {
    previewRef.current = el;
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
    }
  }, []);

  const current = takes[idx];
  const section = sections[idx] || DEFAULT_TAKES[idx];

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
      rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 1200000, audioBitsPerSecond: 96000 }); // ~4.5 MB per 30 s intro (was ~9.5 MB at 2.5 Mbit/s)
    } catch {
      setCam({ status: 'error', kind: 'unsupported' });
      return;
    }
    const chunks = [];
    const startedAt = Date.now();
    const at = idx;
    posterCanvasRef.current = null;
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      setRecording(false);
      clearTimeout(posterTimerRef.current);
      const durationMs = Math.min(MAX_TAKE_MS, Date.now() - startedAt);
      if (durationMs < MIN_TAKE_MS) {
        setNote('That was very short. Tap record and talk for a few seconds.');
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
        dropTake(next[at]);
        next[at] = take;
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

  // Accept the take: it starts uploading now, while the creator records the next section.
  const acceptTake = () => {
    const take = takes[idx];
    if (!take) return;
    enqueueTake(idx, take);
    persist(takes, redoUsed);
    setElapsed(0);
    const nextMissing = takes.findIndex((t) => !t);
    if (nextMissing >= 0) setIdx(nextMissing);
    else {
      enqueueThumb(takes);
      setStage('review');
    }
  };

  const redo = (i) => {
    if (!canRedo(redoUsed, i)) return;
    const used = redoUsed.map((u, j) => (j === i ? true : u));
    setRedoUsed(used);
    const list = takes.slice();
    dropTake(list[i]);
    list[i] = null;
    setTakes(list);
    persist(list, used);
    setIdx(i);
    setElapsed(0);
    setNote('');
    setStage('record');
  };

  const close = () => {
    if (recording) stopRecording();
    if (stage !== 'saved' && takes.some(Boolean) && typeof window !== 'undefined'
      && !window.confirm(draftKept
        ? 'Leave for now? Your takes stay on this device so you can finish later.'
        : 'Leave and discard your takes?')) return;
    stopStream();
    if (onClose) onClose();
  };

  const save = async () => {
    setError('');
    setStage('saving');
    const q = queueRef.current;
    try {
      if (upload.error) q.retryFailed();
      if (!q.state.jobs.thumb) await enqueueThumb(takes);
      const slots = ALL_SLOTS.filter((s) => q.state.jobs[s]);
      const urls = await q.settled(slots);
      const body = {
        takes: takes.map((t, i) => ({
          n: i + 1,
          video_url: urls[`take${i + 1}`],
          ...(urls[`poster${i + 1}`] ? { poster_url: urls[`poster${i + 1}`] } : {}),
          mime: t.mime,
          duration_ms: Math.round(t.durationMs),
        })),
        ...(urls.thumb ? { thumb_url: urls.thumb } : {}),
      };
      let res;
      try {
        res = await api.put('/api/creator/intro', body);
      } catch (e) {
        throw new Error(introApiError(e, 'Could not save your introduction. Try again.'));
      }
      if (res?.data && res.data.success === false) throw new Error(res.data.error || 'Could not save your introduction.');
      const intro = res?.data?.intro || {
        ...body,
        status: 'pending_review',
        takes: body.takes.map((t, i) => ({ ...t, caption: sections[i].caption })),
        updated_at: new Date().toISOString(),
      };
      await clearIntroDraft();
      setStage('saved');
      if (onSaved) onSaved(intro);
    } catch (e) {
      setError(e.message || 'Upload failed. Try again.');
      setStage('review');
    }
  };

  let body;
  if (stage === 'record' && cam.status === 'error') {
    body = (
      <CameraHelp
        kind={cam.kind}
        detail={cam.detail}
        onRetry={() => {
          // Ask for the camera inside the tap itself (iPhone browsers prompt most reliably on a user gesture),
          // then let the recorder open its stream as usual.
          const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
          const reopen = () => { setCam({ status: 'starting', kind: '' }); setAttempt((a) => a + 1); };
          if (!md || !md.getUserMedia) { reopen(); return; }
          md.getUserMedia({ video: true, audio: true })
            .then((stream) => { stream.getTracks().forEach((t) => t.stop()); reopen(); })
            .catch((err) => {
              const detail = [err && err.name, err && err.message].filter(Boolean).join(': ').slice(0, 160);
              setCam({ status: 'error', kind: cameraErrorKind(err), detail });
              refinedKind(err).then((k) => setCam({ status: 'error', kind: k, detail }));
              reportCameraError(api, err, 'retry_tap');
            });
        }}
        onClose={close}
      />
    );
  } else if (stage === 'record') {
    const last = takes.every((t, i) => t || i === idx);
    const backOk = section.camera === 'environment_ok';
    body = (
      <Stage>
        {current ? (
          <Feed key={current.url} src={current.url} autoPlay loop playsInline muted={!soundOn} onClick={() => setSoundOn((s) => !s)} />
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
            <h2>{idx + 1} of {TAKE_COUNT} · {section.title}</h2>
            <Round type="button" aria-label="Close" onClick={close}>✕</Round>
          </TitleRow>
          <Script>
            <Prompt>{section.prompt}</Prompt>
            <Example><span>For example:</span> “{section.say}”</Example>
            {section.tip ? <TipText>{section.tip}</TipText> : null}
          </Script>
          {backOk && !current && !recording ? (
            <SwitchCam type="button" onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}>
              ⇄ {facing === 'user' ? 'Switch to back camera' : 'Switch to selfie camera'}
            </SwitchCam>
          ) : null}
        </Top>

        <Bottom>
          {note ? <Note role="status">{note}</Note> : null}
          {current ? (
            <Status><span>{formatClock(current.durationMs)}</span> {soundOn ? 'Tap video to mute' : 'Tap video for sound'}</Status>
          ) : (
            <Status>
              {recording ? <Rec>REC</Rec> : null}
              <span>{formatClock(elapsed)} / {formatClock(MAX_TAKE_MS)}</span>
            </Status>
          )}
          <Controls>
            <Side>
              <Round
                type="button"
                $big
                disabled={!current || recording || !canRedo(redoUsed, idx)}
                onClick={() => redo(idx)}
                aria-label={canRedo(redoUsed, idx) ? 'Redo this section' : 'Redo used'}
              >↺</Round>
              <small>{canRedo(redoUsed, idx) ? 'Redo' : 'Redo used'}</small>
            </Side>
            {current ? (
              <Side>
                <UseBtn type="button" onClick={acceptTake} aria-label={last ? 'Preview' : 'Next section'}>✓</UseBtn>
                <small>{last ? 'Preview' : 'Next'}</small>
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
          {upload.total > 0 && upload.done < upload.total ? (
            <BgUpload role="status">
              {upload.retrying ? 'Connection hiccup, retrying the upload…' : `Uploading in the background · ${upload.done} of ${upload.total}`}
            </BgUpload>
          ) : null}
        </Bottom>
      </Stage>
    );
  } else {
    const reelIntro = {
      takes: takes.filter(Boolean).map((t, i) => ({
        n: i + 1, video_url: t.url, poster_url: t.poster.url, caption: sections[i].caption, duration_ms: t.durationMs,
      })),
    };
    const allUp = upload.total > 0 && upload.done === upload.total;
    body = (
      <ReviewPane>
        <TitleRow>
          <h2>{stage === 'saved' ? 'Your introduction is saved' : 'Preview your introduction'}</h2>
          {stage !== 'saving' ? <Round type="button" aria-label="Close" onClick={close}>✕</Round> : null}
        </TitleRow>
        <ReviewSub>
          {stage === 'saved'
            ? 'We’ll check it shortly. Brands see it first on your portfolio once it’s live.'
            : 'This is how brands will see it: 30 seconds, back to back. Captions are added automatically after you save.'}
        </ReviewSub>
        <ReelBox><IntroReel intro={reelIntro} /></ReelBox>
        {stage === 'review' ? (
          <Redo>
            {sections.map((s, i) => (
              <button key={s.n} type="button" disabled={!canRedo(redoUsed, i)} onClick={() => redo(i)}>
                {canRedo(redoUsed, i) ? `↺ Redo “${s.title}”` : `${s.title} · redo used`}
              </button>
            ))}
          </Redo>
        ) : null}
        {error ? <ErrorBox role="alert">{error}</ErrorBox> : null}
        {stage === 'review' ? (
          <UpLine>{allUp ? '✓ Uploaded' : upload.retrying ? 'Connection hiccup, retrying…' : `Uploading in the background · ${upload.done} of ${upload.total || 7}`}</UpLine>
        ) : null}
        {stage === 'saving' ? (
          <Progress role="status" aria-live="polite">
            <div><span>{allUp ? 'Saving…' : 'Finishing upload…'}</span><b>{upload.done} of {upload.total || 7}</b></div>
            <Meter><i style={{ width: `${Math.max(4, Math.round((upload.done / (upload.total || 7)) * 100))}%` }} /></Meter>
            <small>{upload.retrying ? 'Connection hiccup, retrying. Your takes are safe.' : 'Keep this page open.'}</small>
          </Progress>
        ) : null}
        {stage === 'review' ? (
          <Primary type="button" onClick={save}>{error ? 'Try again' : 'Looks good'}</Primary>
        ) : null}
        {stage === 'saved' ? <Primary type="button" onClick={() => onClose && onClose()}>Done</Primary> : null}
      </ReviewPane>
    );
  }

  const root = (
    <Root role="dialog" aria-modal="true" aria-label={INTRO_NAME}>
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
  h2 { margin: 0; font: 700 16px/1.25 ${FONT}; color: #fff; text-shadow: 0 1px 4px rgba(0,0,0,.35); }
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
  background: rgba(40, 32, 32, .58); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
`;
const Prompt = styled.p` margin: 0; font: 800 21px/1.25 ${FONT}; letter-spacing: -.01em; color: #fff; `;
const Example = styled.p`
  margin: 10px 0 0; font-size: 14px; line-height: 1.4; color: rgba(255,255,255,.82); font-style: italic;
  span { font-style: normal; font-weight: 700; color: #6EE7B7; }
`;
const TipText = styled.p` margin: 8px 0 0; font-size: 12.5px; line-height: 1.4; color: rgba(255,255,255,.7); `;
const SwitchCam = styled.button`
  margin-top: 10px; border: 1px solid rgba(255,255,255,.4); background: rgba(17,24,39,.55); color: #fff; cursor: pointer;
  border-radius: 999px; padding: 9px 14px; font: 700 13px/1 ${FONT}; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
`;
const Bottom = styled.div`
  position: absolute; left: 0; right: 0; bottom: 0; padding: 0 20px calc(16px + env(safe-area-inset-bottom, 0px));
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
const BgUpload = styled.div` font-size: 12px; color: rgba(255,255,255,.8); text-shadow: 0 1px 3px rgba(0,0,0,.5); `;
const ReviewPane = styled.div`
  position: absolute; inset: 0; overflow-y: auto; padding: calc(18px + env(safe-area-inset-top, 0px)) 20px calc(24px + env(safe-area-inset-bottom, 0px));
  background: #0b0f17;
`;
const ReviewSub = styled.p` margin: 6px 0 16px; color: rgba(255,255,255,.75); font-size: 14px; line-height: 1.4; `;
const ReelBox = styled.div`
  width: min(280px, 31vh, 100%); margin: 0 auto;
  --intro-chip-ink: #fff; --intro-chip-bg: rgba(255,255,255,.08); --intro-chip-line: rgba(255,255,255,.25);
  --intro-chip-active-bg: #fff; --intro-chip-active-ink: #111827;
`;
const Redo = styled.div`
  display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 16px 0 4px;
  button {
    border: 1px solid rgba(255,255,255,.25); background: rgba(255,255,255,.06); color: #fff; border-radius: 999px;
    padding: 9px 13px; font: 600 13px/1 ${FONT}; cursor: pointer;
  }
  button:disabled { opacity: .45; cursor: default; }
`;
const UpLine = styled.div` margin-top: 12px; text-align: center; font-size: 12.5px; color: rgba(255,255,255,.65); `;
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
  display: block; width: 100%; margin-top: 16px; border: 0; border-radius: 999px; padding: 16px; cursor: pointer;
  background: #fff; color: #0b0f17; font: 800 15.5px/1 ${FONT};
  &:focus-visible { outline: 3px solid #6EE7B7; outline-offset: 2px; }
`;
