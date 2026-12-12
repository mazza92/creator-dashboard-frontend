import React, { useCallback, useEffect, useRef, useState } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { X } from 'lucide-react';
import api from '../../config/api';
import { creatorTokens as t } from '../../theme/creatorTokens';
import { startProCheckout } from '../../utils/startProCheckout';
import { openPolly } from './PollyDock';

const SIGNAL_EMOJI = { hot: '🔥', unsent: '✉️', active: '⚡', paid: '💸', creators: '👥', gifting: '🎁' };

export const STEPS = [
  { emoji: '🔎', title: 'Fresh brands daily', text: 'New brands hiring UGC creators' },
  { emoji: '🗓️', title: 'Smart pipeline', text: 'Best brands, scheduled across your week' },
  { emoji: '✉️', title: 'Custom pitches, sent on auto', text: 'Written for each brand, in your voice' },
  { emoji: '🔁', title: 'Follow-ups scheduled', text: 'Day 4 and day 10, sent for you' },
  { emoji: '📊', title: 'Daily report + UGC trends', text: 'What got done, hot hooks and new brands' },
];

/** What the assistant button does for this creator, from /api/polly/autopilot/status. */
export function assistantMode(status) {
  if (!status) return 'loading';
  if (!status.is_pro) return 'upgrade';
  const canSend = Boolean(status.gmail?.connected) || status.send_via === 'newcollab';
  if (!canSend) return 'connect';
  return status.enabled ? 'add' : 'enable';
}

function emitCredits(balance) {
  try { window.dispatchEvent(new CustomEvent('nc-credits-changed', { detail: balance })); } catch (_) { /* ignore */ }
}

/** Polly's messages can carry **bold**: show it as bold, never the asterisks. */
export function Md({ text }) {
  return String(text || '').split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));
}

const PRO_PERKS = [
  ['✉️', 'Pitch every brand you like', 'Up to 20 pitches a day, each written for that brand'],
  ['🔁', 'Follow-ups on autopilot', 'Day 4 and day 10, in the same thread, sent for you'],
  ['📊', 'A daily report', 'What Polly did, trending hooks and fresh brands every morning'],
];

/** Out of free pitches: one clear card, not a wall of chat text. */
export function Paywall({ brandName, source = 'matches' }) {
  return (
    <Pay>
      <span className="ic" aria-hidden="true">🔥</span>
      <h3>Pitch {brandName} with Pro</h3>
      <p>You've sent your free pitches this month. Pro keeps you pitching every day.</p>
      <ul>
        {PRO_PERKS.map(([e, b, x]) => <li key={b}><span aria-hidden="true">{e}</span><span><b>{b}</b><small>{x}</small></span></li>)}
      </ul>
      <Primary type="button" onClick={() => startProCheckout(`${source}_pitch`)}>Go Pro · $19/mo</Primary>
      <small className="fine">Cancel anytime. Your free pitches come back next month.</small>
    </Pay>
  );
}

function EmailTab({ card, onOpenBrand, onSent = () => {}, source = 'matches' }) {
  const brand = card.brand;
  const [draft, setDraft] = useState({ status: 'writing' });
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [style, setStyle] = useState(null);
  const [rewriting, setRewriting] = useState(false);
  const started = useRef(false);
  // Deal switch (gifted / paid UGC): the server swaps only the offer line and subject (POST /api/polly/pitch/offer,
  // no AI call, not a rewrite). The pick sticks across tone / opening rewrites.
  const [offer, setOffer] = useState(null);
  const wantOffer = useRef(null);

  const convert = useCallback(async (next, cur) => {
    try {
      const { data } = await api.post('/api/polly/pitch/offer', { offer: next, subject: cur.subject, body: cur.body });
      if (data?.pitch) {
        setSubject(data.pitch.subject || cur.subject);
        setBody(data.pitch.body || cur.body);
        setOffer(next);
        return true;
      }
    } catch (_) { /* fall through */ }
    setError('Could not switch the deal. Your pitch is unchanged.');
    return false;
  }, []);

  const applyPitch = useCallback((pitch) => {
    const cur = { subject: pitch.subject || '', body: pitch.body || '' };
    setSubject(cur.subject);
    setBody(cur.body);
    const kind = offerOf(cur.body);
    setOffer(kind);
    if (wantOffer.current && wantOffer.current !== kind) convert(wantOffer.current, cur);
  }, [convert]);

  const write = useCallback(async ({ confirmCold = false, tone, angle, swapOut } = {}) => {
    const restyle = Boolean(tone || angle);
    if (restyle) setRewriting(true); else setDraft({ status: 'writing' });
    setError('');
    try {
      const { data } = await api.post('/api/polly/pitch/draft', {
        brand_id: brand.id, sample_posts: [], confirm_cold: confirmCold, source,
        ...(tone ? { tone } : {}), ...(angle ? { angle } : {}), ...(swapOut ? { swap_out: swapOut } : {}),
      }, { timeout: 60000 });
      if (data.style) setStyle(data.style);
      if (data.balance) emitCredits(data.balance);
      if (data.verification_locked) return setDraft({ status: 'locked' });
      // Rewrites are capped per brand per day: keep the pitch on screen and say why nothing changed.
      if (data.status === 'rewrite_limit') {
        if (data.pitch && !restyle) {
          applyPitch(data.pitch);
          setDraft({ status: 'ready', pitch: data.pitch, gmail: Boolean(data.gmail_connected) });
        }
        setError(data.message || 'You have rewritten this pitch a few times today. Edit it directly instead.');
        return undefined;
      }
      // Written-but-unsent pitches hold the credits: show those first, even when the server also says paywall.
      if (data.waiting && (data.waiting.brands || []).length) return setDraft({ status: 'waiting', waiting: data.waiting });
      if (data.paywall) return setDraft({ status: 'paywall', message: data.message || '' });
      if (data.pitch) {
        applyPitch(data.pitch);
        return setDraft({ status: 'ready', pitch: data.pitch, gmail: Boolean(data.gmail_connected) });
      }
      return setDraft({ status: data.cold ? 'cold' : 'note', message: data.message || 'Polly could not write this pitch.' });
    } catch (err) {
      if (restyle) {
        setError('Polly could not rewrite it. Your pitch is unchanged.');
        return undefined;
      }
      return setDraft({ status: 'error', message: err.response?.data?.error || 'Could not write the pitch. Try again.' });
    } finally {
      setRewriting(false);
    }
  }, [brand.id, source, applyPitch]);

  const switchOffer = async (next) => {
    if (rewriting || next === offer) return;
    wantOffer.current = next;
    setError('');
    setRewriting(true);
    await convert(next, { subject, body });
    setRewriting(false);
  };

  const restyle = (patch) => {
    if (rewriting || !style) return;
    const next = { tone: style.tone, angle: style.angle, ...patch };
    setStyle((st) => ({ ...st, ...patch }));
    write(next);
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    write();
  }, [write]);

  const done = (method) => {
    setDraft((d) => ({ ...d, status: 'sent', method }));
    onSent();
    try { window.dispatchEvent(new Event('nc-tracker-changed')); } catch (_) { /* ignore */ }
  };

  const sendGmail = async () => {
    if (sending) return;
    setSending(true);
    setError('');
    try {
      const { data } = await api.post('/api/polly/pitch/send', { brand_id: brand.id, subject, body }, { timeout: 45000 });
      if (data && data.success === false) throw new Error(data.error || 'send failed');
      done('gmail');
    } catch (err) {
      setError(err.response?.data?.error || 'Gmail could not send it. Use your email app instead.');
    } finally {
      setSending(false);
    }
  };

  const mailto = `mailto:${draft.pitch?.email || ''}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const openEmailApp = () => {
    api.post('/api/polly/pitch/handoff', { method: 'open_email', brand_id: brand.id, brand_name: brand.name || '' }).catch(() => {});
    window.location.href = mailto;
    done('email_app');
  };

  if (draft.status === 'writing') {
    return <Note aria-live="polite"><Spinner aria-hidden="true" />Polly is writing your pitch to {brand.name}…</Note>;
  }
  if (draft.status === 'sent') {
    return (
      <Done>
        <span className="big" aria-hidden="true">🎉</span>
        <h3>Pitch sent to {brand.name}</h3>
        <p>It's in your Tracker. Polly follows up on day 4 and day 10 for you.</p>
      </Done>
    );
  }
  if (draft.status === 'waiting') {
    const list = draft.waiting.brands || [];
    const one = list.length === 1;
    return (
      <Hold>
        <span className="ic" aria-hidden="true">✉️</span>
        <h3>{one ? `Your pitch to ${list[0].name} is ready to go` : `${list.length} pitches are ready to go`}</h3>
        <p>
          {one ? 'Your last free pitch is already written for this brand. It only counts once you send it, so send it first.'
            : 'Your free pitches are already written for these brands. They only count once sent, so send them first.'}
        </p>
        <ul>
          {list.map((b) => (
            <li key={b.id}>
              <span className="name">{b.name}<small>Written · not sent</small></span>
              <Primary type="button" className="sm" onClick={() => onOpenBrand(b)}>Send it</Primary>
            </li>
          ))}
        </ul>
        {draft.waiting.can_swap && list.length ? (
          <Alt>
            <b>Rather pitch {brand.name}?</b>
            <span>Swap one written pitch for this brand. You can swap once a month.</span>
            <div className="row">
              {list.map((b) => (
                <Ghost key={b.id} type="button" onClick={() => write({ swapOut: b.id })}>
                  {list.length === 1 ? `Use it for ${brand.name} instead` : `Swap ${b.name} for ${brand.name}`}
                </Ghost>
              ))}
            </div>
          </Alt>
        ) : null}
        <ProNote>Want to pitch {brand.name} too? <button type="button" onClick={() => startProCheckout(`${source}_waiting`)}>Go Pro · $19/mo</button></ProNote>
      </Hold>
    );
  }
  if (draft.status === 'paywall') {
    return <Paywall brandName={brand.name} source={source} />;
  }
  if (draft.status === 'locked') {
    return (
      <Hold>
        <span className="ic" aria-hidden="true">🛡️</span>
        <h3>We're checking your profile</h3>
        <p>You can pitch {brand.name} as soon as it's approved, usually within a day. Or skip the wait and start today.</p>
        <Primary type="button" onClick={() => startProCheckout('drawer_skip_wait')}>Skip the wait · $19/mo</Primary>
        <small className="fine">Pro starts sending today. Cancel anytime.</small>
      </Hold>
    );
  }
  if (draft.status === 'cold' || draft.status === 'note' || draft.status === 'error') {
    return (
      <Box>
        <p><Md text={draft.message} /></p>
        <Row>
          {draft.status === 'cold' ? <Primary type="button" onClick={() => write({ confirmCold: true })}>Write it anyway</Primary> : null}
          {draft.status === 'error' ? <Primary type="button" onClick={() => write()}>Try again</Primary> : null}
        </Row>
      </Box>
    );
  }
  return (
    <Form>
      {style ? (
        <Style aria-busy={rewriting}>
          <div className="head"><b>Make it yours</b>{rewriting ? <span><Spinner aria-hidden="true" />Rewriting…</span> : <span>Same styles as your assistant</span>}</div>
          <span className="k" id="pd-deal">Deal</span>
          <div className="chips" role="group" aria-labelledby="pd-deal">
            {[['gifted', '🎁', 'Gifted collab'], ['paid', '💵', 'Paid UGC']].map(([id, emoji, label]) => (
              <button key={id} type="button" aria-pressed={offer === id} disabled={rewriting}
                onClick={() => switchOffer(id)}>{emoji} {label}</button>
            ))}
          </div>
          <span className="k" id="pd-tone">Tone</span>
          <div className="chips" role="group" aria-labelledby="pd-tone">
            {(style.tones || []).map((o) => (
              <button key={o.id} type="button" aria-pressed={style.tone === o.id} disabled={rewriting}
                onClick={() => style.tone !== o.id && restyle({ tone: o.id })}>{o.emoji} {o.label}</button>
            ))}
          </div>
          <span className="k" id="pd-angle">Opening</span>
          <div className="chips" role="group" aria-labelledby="pd-angle">
            {(style.angles || []).map((o) => (
              <button key={o.id} type="button" aria-pressed={style.angle === o.id} disabled={rewriting}
                onClick={() => style.angle !== o.id && restyle({ angle: o.id })}>{o.emoji} {o.label}</button>
            ))}
          </div>
        </Style>
      ) : null}
      <label htmlFor="pd-subject">Subject</label>
      <input id="pd-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
      <div className="lbl"><label htmlFor="pd-body">Email</label><span>Written by Polly</span></div>
      <textarea id="pd-body" rows={9} value={body} onChange={(e) => setBody(e.target.value)} />
      {error ? <Err role="alert">{error}</Err> : null}
      <Foot>
        {draft.gmail ? (
          <>
            <Primary type="button" onClick={sendGmail} disabled={sending || !body.trim()}>{sending ? 'Sending…' : 'Send email'}</Primary>
            <Ghost type="button" onClick={openEmailApp}>Open in my email app instead</Ghost>
          </>
        ) : (
          <Primary type="button" onClick={openEmailApp} disabled={!body.trim()}>Send email</Primary>
        )}
        <small>Sends from {draft.gmail ? 'your Gmail' : 'your email app'}. You'll see it in your Tracker.</small>
      </Foot>
    </Form>
  );
}

function AssistantTab({ card, onTargeted, onClose, source = 'matches' }) {
  const brand = card.brand;
  const [status, setStatus] = useState(null);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');

  useEffect(() => {
    let live = true;
    api.get('/api/polly/autopilot/status').then((r) => { if (live) setStatus(r.data || {}); })
      .catch(() => { if (live) setStatus({ is_pro: false }); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const id = setInterval(() => setActive((a) => (a + 1) % STEPS.length), 2200);
    return () => clearInterval(id);
  }, []);

  const mode = assistantMode(status);
  const target = () => api.post(`/api/pr-crm/targets/${brand.id}`, { source: `${source}_assistant` })
    .then(() => onTargeted(brand.id)).catch(() => {});

  const start = async () => {
    if (busy || mode === 'loading') return;
    setBusy(true);
    try {
      await target();
      if (mode === 'upgrade') return startProCheckout(`${source}_assistant`);
      if (mode === 'connect') {
        onClose();
        return openPolly({ autopilot: true });
      }
      if (mode === 'enable') await api.post('/api/polly/autopilot/settings', { enabled: true });
      setDoneMsg(`${brand.name} is first in line. Your assistant runs every morning.`);
    } catch (_) {
      setDoneMsg('');
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  const perDay = Number(status?.per_day || status?.sending_per_day) || 5;
  const followups = Number(status?.followups ?? 1);
  const cta = mode === 'add' ? `🔥 Add ${brand.name} to my assistant` : '🔥 Start my assistant';

  return (
    <Auto>
      <Badge><i className="pulse" aria-hidden="true" />Runs every morning</Badge>
      <h3>Your outreach,<br />on autopilot.</h3>
      <p className="sub">You create. It finds, pitches and follows up. You step in when it's time to talk.</p>
      <Foot className="top">
        {doneMsg ? <Success role="status">✅ {doneMsg}</Success> : (
          <AutoBtn type="button" onClick={start} disabled={busy || mode === 'loading'}>{busy ? 'Starting…' : cta}</AutoBtn>
        )}
        <small>{mode === 'upgrade' ? 'Part of Pro. Cancel any time.' : `Starts with ${brand.name}, then brands like it.`}</small>
      </Foot>

      <Progress aria-label={`Today's run, step ${active + 1} of ${STEPS.length}`}>
        <div className="row"><span>Today's run</span><span>Step {active + 1} of {STEPS.length}</span></div>
        <div className="bars">{STEPS.map((s, i) => <i key={s.title} className={i <= active ? 'on' : ''} />)}</div>
      </Progress>

      <Flow>
        {STEPS.map((s, i) => {
          const state = i < active ? 'done' : i === active ? 'now' : 'next';
          return (
            <li key={s.title} className={state}>
              <span className="rail">
                <span className="dot" aria-hidden="true">{s.emoji}</span>
                {i < STEPS.length - 1 ? <span className="line" /> : null}
              </span>
              <span className="txt">
                <small>STEP {i + 1}</small>
                <b>{s.title}</b>
                <span>{s.text}</span>
              </span>
            </li>
          );
        })}
      </Flow>
      <Loop><span className="spin" aria-hidden="true">↻</span>Tomorrow it loops back to step 1 with fresh brands</Loop>

      <p className="settings">
        {perDay} pitches a day · {followups ? `${followups} follow-up` : 'no follow-ups'} ·{' '}
        <Link type="button" onClick={() => { onClose(); openPolly({ autopilot: true }); }}>Adjust</Link>
      </p>

    </Auto>
  );
}

/** Right-hand drawer from a brand card: write one email now, or hand the brand to the assistant. */
// `source` labels where the drawer was opened (matches, directory): checkouts read `${source}_pitch` etc.
/** Which deal a pitch asks for: a 'Rate:' line is paid UGC, anything else a gifted collab. */
export function offerOf(text) {
  return /^rate:/im.test(String(text || '')) ? 'paid' : 'gifted';
}

export default function PitchDrawer({ card, tab = 'email', onTab, onClose, onTargeted = () => {}, onOpenBrand = () => {}, onSent = () => {}, source = 'matches' }) {
  const brand = card.brand;
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  const why = card.why || '';
  return (
    <Backdrop onClick={onClose}>
      <Panel role="dialog" aria-modal="true" aria-label={`Pitch ${brand.name}`} onClick={(e) => e.stopPropagation()}>
        <Header>
          <div>
            <h2>Pitch {brand.name}</h2>
            <span>{brand.has_email ? 'Verified contact' : 'Contact found by Polly'}{brand.category ? ` · ${brand.category}` : ''}</span>
          </div>
          <CloseBtn type="button" aria-label="Close" onClick={onClose}><X size={18} /></CloseBtn>
        </Header>
        <Tabs role="tablist" aria-label="How to reach out">
          <button type="button" role="tab" aria-selected={tab === 'email'} onClick={() => onTab('email')}>Send email</button>
          <button type="button" role="tab" aria-selected={tab === 'assistant'} onClick={() => onTab('assistant')}>🔥 Activate assistant</button>
        </Tabs>
        <Scroll>
          {why || card.signals.length ? (
            <WhyNow aria-label="Why this brand">
              <span className="k"><span aria-hidden="true">✨</span> Why this brand</span>
              {why ? <b>{why}</b> : null}
              {card.signals.length ? (
                <ul>{card.signals.map((sg) => <li key={sg.id}><span aria-hidden="true">{SIGNAL_EMOJI[sg.id] || '•'}</span>{sg.label}</li>)}</ul>
              ) : null}
            </WhyNow>
          ) : null}
          {tab === 'assistant'
            ? <AssistantTab card={card} onTargeted={onTargeted} onClose={onClose} source={source} />
            : <EmailTab key={brand.id} card={card} onOpenBrand={onOpenBrand} onSent={onSent} source={source} />}
        </Scroll>
      </Panel>
    </Backdrop>
  );
}

const fade = keyframes`from { opacity: 0; } to { opacity: 1; }`;
const slide = keyframes`from { transform: translateX(32px); } to { transform: none; }`;
const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(18,184,134,.55); } 70% { box-shadow: 0 0 0 12px rgba(18,184,134,0); }
  100% { box-shadow: 0 0 0 0 rgba(18,184,134,0); }
`;
const spin = keyframes`to { transform: rotate(360deg); }`;
const fill = keyframes`from { background-size: 100% 0; } to { background-size: 100% 100%; }`;
const motion = (rule) => css`@media (prefers-reduced-motion: no-preference) { ${rule} }`;

const Backdrop = styled.div`
  position: fixed; inset: 0; z-index: 1100; background: rgba(18, 20, 26, 0.42);
  display: flex; justify-content: flex-end; animation: ${fade} 0.15s ease-out;
`;
const Panel = styled.div`
  width: min(520px, 100vw); height: 100%; background: ${t.white}; display: flex; flex-direction: column;
  font-family: ${t.fontSans}; color: ${t.ink}; animation: ${slide} 0.2s ease-out;
`;
const Header = styled.div`
  flex: none; display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 18px 22px; border-bottom: 1px solid ${t.line};
  h2 { margin: 0; font-size: 20px; }
  span { font-size: 13px; color: ${t.muted}; }
`;
const CloseBtn = styled.button`
  width: 40px; height: 40px; border-radius: 10px; border: 0; background: ${t.subtle}; cursor: pointer;
  display: flex; align-items: center; justify-content: center; color: ${t.ink};
`;
const Tabs = styled.div`
  flex: none; margin: 14px 22px 0; padding: 4px; border-radius: 12px; background: ${t.subtle};
  display: grid; grid-template-columns: 1fr 1fr; gap: 4px;
  button { min-height: 44px; border: 0; border-radius: 10px; background: transparent; font: inherit; font-size: 14px; font-weight: 600; color: ${t.muted}; cursor: pointer; }
  button[aria-selected='true'] { background: ${t.white}; color: ${t.ink}; box-shadow: 0 1px 3px rgba(0,0,0,0.12); }
`;
const Scroll = styled.div`flex: 1; min-height: 0; overflow-y: auto; padding: 16px 22px 22px; display: flex; flex-direction: column; gap: 16px;`;
// The drawer's signal block is dark on purpose: it must read as the reason to act, not as another card.
const WhyNow = styled.section`
  background: ${t.ink}; color: #fff; border-radius: 16px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px;
  .k { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #7ee2c4; }
  b { font-size: 16px; line-height: 1.35; font-weight: 700; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  li {
    display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; color: #fff;
    background: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.16); padding: 4px 9px; border-radius: 999px;
  }
`;
const Note = styled.div`display: flex; align-items: center; gap: 10px; color: ${t.muted}; font-size: 14px; padding: 24px 0;`;
const Spinner = styled.span`
  width: 18px; height: 18px; border-radius: 50%; border: 2px solid ${t.line}; border-top-color: #12b886; animation: ${spin} 0.8s linear infinite;
`;
const Style = styled.div`
  display: flex; flex-direction: column; gap: 6px; padding: 12px; margin-bottom: 8px;
  border: 1px solid ${t.line}; border-radius: 14px; background: ${t.paper};
  .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .head b { font-size: 14px; }
  .head span { display: flex; align-items: center; gap: 6px; font-size: 12px; color: ${t.muted}; }
  .head span > span { width: 12px; height: 12px; }
  .k { font-size: 12px; font-weight: 600; color: ${t.muted}; margin-top: 4px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chips button {
    min-height: 36px; padding: 0 12px; border-radius: 999px; border: 1px solid ${t.line}; background: ${t.white};
    font: inherit; font-size: 13px; color: ${t.ink}; cursor: pointer;
  }
  .chips button[aria-pressed='true'] { border: 2px solid #12b886; background: #eaf7f2; font-weight: 600; }
  .chips button:disabled { cursor: default; opacity: 0.7; }
  &[aria-busy='true'] ~ textarea { opacity: 0.5; }
`;
const Hold = styled.div`
  display: flex; flex-direction: column; gap: 12px;
  .ic { font-size: 32px; }
  h3 { margin: 0; font-size: 20px; }
  p { margin: 0; font-size: 14px; line-height: 1.5; color: ${t.inkSoft}; }
  ul { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border: 1px solid #f2ddb0; background: #fff8e8; border-radius: 14px; }
  .name { display: flex; flex-direction: column; font-weight: 700; font-size: 15px; }
  .name small { font-weight: 500; font-size: 12px; color: #7a4b00; }
  .sm { width: auto; min-height: 44px; padding: 0 18px; font-size: 14px; }
  .fine { text-align: center; font-size: 12px; color: ${t.muted}; }
`;
const Alt = styled.div`
  display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border: 1px solid ${t.line}; border-radius: 14px;
  b { font-size: 14px; } span { font-size: 13px; color: ${t.muted}; }
  .row { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
`;
const ProNote = styled.p`
  margin: 4px 0 0 !important; font-size: 13px !important;
  button { border: 0; background: none; padding: 0; font: inherit; font-weight: 700; color: ${t.accentDeep}; text-decoration: underline; cursor: pointer; }
`;
const Pay = styled.div`
  display: flex; flex-direction: column; gap: 12px;
  .ic { font-size: 32px; }
  h3 { margin: 0; font-size: 22px; letter-spacing: -0.01em; }
  p { margin: 0; font-size: 14px; color: ${t.inkSoft}; }
  ul { list-style: none; margin: 4px 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  li { display: flex; gap: 12px; align-items: flex-start; font-size: 14px; }
  li > span:first-child { font-size: 20px; line-height: 1.2; }
  li b { display: block; } li small { color: ${t.muted}; font-size: 13px; }
  .fine { text-align: center; font-size: 12px; color: ${t.muted}; }
`;
const Box = styled.div`display: flex; flex-direction: column; gap: 12px; font-size: 14px; p { margin: 0; line-height: 1.5; } .hint { font-size: 12px; color: ${t.muted}; }`;
const Row = styled.div`display: flex; gap: 8px;`;
const Form = styled.div`
  display: flex; flex-direction: column; gap: 6px;
  label { font-size: 13px; font-weight: 600; }
  .lbl { display: flex; justify-content: space-between; align-items: baseline; margin-top: 8px; }
  .lbl span { font-size: 12px; color: ${t.accentDeep}; }
  input, textarea { font: inherit; font-size: 14px; border: 1px solid ${t.line}; border-radius: 12px; padding: 10px 12px; color: ${t.ink}; }
  input { min-height: 44px; box-sizing: border-box; }
  textarea { line-height: 1.55; resize: vertical; }
`;
const Link = styled.button`
  align-self: flex-start; border: 0; background: none; padding: 4px 0; font: inherit; font-size: 13px; font-weight: 600;
  color: ${t.accentDeep}; cursor: pointer; text-decoration: underline;
`;
const Err = styled.p`margin: 4px 0 0; color: #b42318; font-size: 13px;`;
const Foot = styled.div`
  display: flex; flex-direction: column; gap: 8px; margin-top: 12px;
  &.top { margin-top: 0; }
  small { text-align: center; font-size: 12px; color: ${t.muted}; }
`;
const Primary = styled.button`
  width: 100%; min-height: 52px; border-radius: 14px; border: 0; background: ${t.ink}; color: #fff;
  font: inherit; font-size: 16px; font-weight: 700; cursor: pointer;
  &:disabled { opacity: 0.55; cursor: default; }
`;
const Ghost = styled.button`
  width: 100%; min-height: 44px; border-radius: 12px; border: 1px solid ${t.line}; background: ${t.white};
  font: inherit; font-size: 14px; font-weight: 600; color: ${t.ink}; cursor: pointer;
`;
const AutoBtn = styled(Primary)`background: #12b886;`;
const Success = styled.p`margin: 0; padding: 14px; border-radius: 14px; background: #eaf7f2; color: #0b5a47; font-weight: 600; font-size: 14px;`;
const Done = styled.div`
  text-align: center; padding: 32px 8px; .big { font-size: 40px; }
  h3 { margin: 8px 0 4px; font-size: 20px; } p { margin: 0; color: ${t.muted}; font-size: 14px; }
`;
const Auto = styled.div`
  display: flex; flex-direction: column; gap: 16px;
  h3 { margin: 0; font-size: 30px; line-height: 1.1; letter-spacing: -0.02em; }
  .sub { margin: 0; font-size: 15px; color: ${t.muted}; }
  .settings { margin: 0; font-size: 13px; color: ${t.muted}; }
`;
const Badge = styled.span`
  align-self: flex-start; display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 700;
  color: #0b5a47; background: #e6f7f0; padding: 6px 12px; border-radius: 999px;
  .pulse { width: 8px; height: 8px; border-radius: 50%; background: #12b886; ${motion(css`animation: ${pulse} 1.6s ease-out infinite;`)} }
`;
const Progress = styled.div`
  display: flex; flex-direction: column; gap: 8px;
  .row { display: flex; justify-content: space-between; font-size: 12px; font-weight: 600; color: ${t.muted}; }
  .row span:first-child { color: #0b5a47; }
  .bars { display: flex; gap: 4px; }
  .bars i { flex: 1; height: 6px; border-radius: 999px; background: ${t.line}; transition: background 0.4s; }
  .bars i.on { background: #12b886; }
`;
const Flow = styled.ol`
  list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column;
  li { display: flex; gap: 14px; }
  .rail { display: flex; flex-direction: column; align-items: center; flex: 0 0 44px; }
  .dot {
    width: 44px; height: 44px; border-radius: 50%; box-sizing: border-box; border: 2px solid ${t.line}; background: ${t.paper};
    display: flex; align-items: center; justify-content: center; font-size: 20px; transition: all 0.4s;
  }
  .line { width: 2px; flex: 1; min-height: 22px; margin: 4px 0; border-radius: 2px; background-color: ${t.line}; background-repeat: no-repeat; }
  .txt { display: flex; flex-direction: column; gap: 1px; padding: 2px 0 14px; transition: opacity 0.4s; }
  .txt small { font-size: 11px; font-weight: 700; letter-spacing: 0.06em; color: #0b5a47; }
  .txt b { font-size: 15px; }
  .txt span { font-size: 13px; color: ${t.muted}; }
  li.next .txt { opacity: 0.45; }
  li.done .dot { border-color: #12b886; background: #e6f7f0; }
  li.done .line { background-color: #12b886; }
  li.now .dot { border-color: #12b886; background: #cff2e3; ${motion(css`animation: ${pulse} 1.6s ease-out infinite;`)} }
  li.now .line { background-image: linear-gradient(#12b886, #12b886); ${motion(css`animation: ${fill} 2.2s linear forwards;`)} }
`;
const Loop = styled.div`
  display: flex; align-items: center; gap: 10px; padding-left: 10px; font-size: 13px; font-weight: 600; color: #0b5a47;
  .spin { font-size: 18px; display: inline-block; ${motion(css`animation: ${spin} 6s linear infinite;`)} }
`;
