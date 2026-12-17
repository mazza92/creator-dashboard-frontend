import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { Check, Mail, PenLine, Search, ShieldCheck, Send } from 'lucide-react';
import { apiClient } from '../../config/api';
import { creatorTokens as t } from '../../theme/creatorTokens';
import { POLLY_AVATAR_URL } from '../../config/pollyAvatar';
import { openPolly } from '../matches/PollyDock';

/**
 * My assistant (Dec 2026): the top of the old Tracker. Newcollab sells the work Polly reliably does, not replies
 * it can't control, so this shows what she did this week, the four jobs she runs and their real state, and only
 * the things that need the creator. GET /api/tracker/assistant counts what happened, never estimates.
 */
export function useAssistant() {
  const [state, setState] = useState({ data: null, loading: true });
  const load = useCallback(() => {
    let live = true;
    apiClient.get('/api/tracker/assistant')
      .then(({ data }) => { if (live) setState({ data: data?.success ? data : null, loading: false }); })
      .catch(() => { if (live) setState((s) => ({ ...s, loading: false })); });
    return () => { live = false; };
  }, []);
  useEffect(() => load(), [load]);
  return { ...state, reload: load };
}

// Each to-do does its job right here (Dec 2026: "Resume" used to send the creator to Matches and do nothing).
function useAttentionActions(onDone) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const run = async (item) => {
    setError('');
    if (item.id === 'held') { openPolly({ autopilot: true }); return; }
    setBusy(item.id);
    try {
      if (item.id === 'paused') {
        await apiClient.post('/api/polly/autopilot/toggle', { enabled: true });
        onDone();
      } else if (item.id === 'relay') {
        // Dec 2026: no Gmail? Polly sends as "you via Newcollab" and brands reply to the creator's own inbox.
        await apiClient.post('/api/polly/autopilot/settings', { send_via: 'newcollab', enabled: true });
        onDone();
      } else if (item.id === 'gmail') {
        const res = await apiClient.get('/api/polly/autopilot/gmail/connect');
        if (res.data?.url) { window.location.href = res.data.url; return; }
        throw new Error('no url');
      } else if (item.href) {
        window.location.href = item.href;
        return;
      }
    } catch (_) {
      setError(item.id === 'gmail' ? "Gmail didn't open. Try again in a moment." : "That didn't work. Try again in a moment.");
    }
    setBusy('');
  };
  return { run, busy, error };
}

const STEP_ICON = { find: Search, contacts: ShieldCheck, write: PenLine, send: Send };

function status(data) {
  if (!data.is_pro) return { label: 'Not running', tone: 'idle' };
  if (data.running) return { label: 'Running', tone: 'on' };
  if (data.manual) return { label: 'You send manually', tone: 'idle' };
  if ((data.attention || []).some((a) => a.id === 'gmail')) return { label: 'Needs Gmail', tone: 'warn' };
  return { label: 'Paused', tone: 'warn' };
}

export default function AssistantPanel({ data, onUpgrade, onReload = () => {} }) {
  const actions = useAttentionActions(onReload);
  if (!data) return null;
  const w = data.work || {};
  const st = status(data);
  const attention = data.attention || [];
  const stats = [
    { k: 'Brands lined up', v: w.lined_up, hint: 'Matched to your niche, ready to pitch' },
    { k: 'Pitches written', v: w.written, hint: 'Personalised for each brand this week' },
    { k: 'Inboxes checked', v: w.contacts_checked, hint: 'Verified before sending, so nothing bounces' },
    { k: 'Pitches sent', v: w.sent, hint: 'From your email this week' },
  ];
  return (
    <Panel aria-label="Polly, your creator assistant">
      <Head>
        <img src={POLLY_AVATAR_URL} alt="" />
        <div className="who"><b>Polly</b><span>Your creator assistant</span></div>
        <Pill $tone={st.tone}><i aria-hidden="true" />{st.label}</Pill>
      </Head>
      <H1>Your creator business, on autopilot.</H1>
      <Sub>
        {data.is_pro
          ? "I'm finding relevant brands, checking their contacts and managing your outreach, every weekday."
          : 'On Pro, I find brands, write and send your pitches from your email, and follow up, every weekday.'}
      </Sub>

      <Label>Your assistant this week</Label>
      <Stats>
        {stats.map((s) => (
          <div key={s.k} title={s.hint}><b>{Number(s.v) || 0}</b><span>{s.k}</span></div>
        ))}
      </Stats>
      <Mini>
        <span><b>{Number(w.followups_sent) || 0}</b> follow-ups sent</span>
        <span><b>{Number(w.followups_scheduled) || 0}</b> follow-ups scheduled</span>
        <span><b>{Number(w.kit_views) || 0}</b> portfolio opens</span>
        {Number(w.hours_saved_month) >= 1 ? <span><b>~{w.hours_saved_month}h</b> of outreach done for you this month</span> : null}
      </Mini>

      <Label>What Polly is handling</Label>
      <Steps>
        {(data.workflow || []).map((s, i) => {
          const Icon = STEP_ICON[s.id] || Check;
          return (
            <li key={s.id}>
              <span className="n" aria-hidden="true"><Icon size={16} /></span>
              <span className="t"><b>{i + 1}. {s.title}</b><span>{s.detail}</span></span>
              <Chip $state={s.state}>{s.state}</Chip>
            </li>
          );
        })}
      </Steps>

      {!data.is_pro ? (
        <Cta>
          <span><b>Let Polly handle it.</b> She runs all four jobs for you{Number(w.lined_up) ? `, starting with the ${w.lined_up} brands already lined up` : ''}.</span>
          <button type="button" onClick={onUpgrade}>Let Polly handle it · $19/mo</button>
        </Cta>
      ) : attention.length ? (
        <Attention role="status">
          <b>Needs you</b>
          {attention.map((a) => (
            <div key={a.id} className="row">
              <span>{a.text}</span>
              <span className="btns">
                <button type="button" disabled={!!actions.busy} onClick={() => actions.run(a)}>
                  {actions.busy === a.id ? (a.id === 'paused' ? 'Resuming…' : 'Opening…') : a.action}
                </button>
                {a.alt ? (
                  <button type="button" className="alt" disabled={!!actions.busy}
                    onClick={() => actions.run({ ...a.alt, id: a.alt.id })}>
                    {actions.busy === a.alt.id ? 'Switching…' : a.alt.action}
                  </button>
                ) : null}
              </span>
            </div>
          ))}
          {actions.error ? <span className="err" role="alert">{actions.error}</span> : null}
        </Attention>
      ) : (
        <AllSet role="status">
          <Check size={18} aria-hidden="true" />
          <span><b>You're all set.</b> No action needed right now. Polly is working in the background.</span>
        </AllSet>
      )}
      <Fine><Mail size={13} aria-hidden="true" /> Brands decide on their own whether to reply or collaborate, and replies land straight in your inbox.</Fine>
    </Panel>
  );
}

const Panel = styled.section`
  background: #fff; border: 1px solid ${t.line}; border-radius: 20px; padding: 22px 22px 18px; display: grid; gap: 10px;
  @media (max-width: 640px) { padding: 18px 14px 14px; border-radius: 16px; }
`;
const Head = styled.div`
  display: flex; align-items: center; gap: 10px;
  img { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; }
  .who { display: grid; line-height: 1.2; } .who b { font-size: 15px; } .who span { font-size: 12.5px; color: ${t.muted}; }
`;
const Pill = styled.span`
  margin-left: auto; display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px;
  font-size: 12.5px; font-weight: 700;
  background: ${(p) => (p.$tone === 'on' ? t.accentSoft : p.$tone === 'warn' ? '#fff4e5' : t.subtle || '#f1f0ec')};
  color: ${(p) => (p.$tone === 'on' ? t.accentDeep : p.$tone === 'warn' ? '#a15c00' : t.muted)};
  i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
`;
const H1 = styled.h1`
  margin: 6px 0 0; font-family: ${t.fontDisplay}; font-size: 30px; line-height: 1.15; font-weight: 800; color: ${t.ink};
  @media (max-width: 640px) { font-size: 25px; }
`;
const Sub = styled.p`margin: 0; font-size: 15px; line-height: 1.5; color: ${t.muted};`;
const Label = styled.div`margin-top: 8px; font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: ${t.accentDeep};`;
const Stats = styled.div`
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
  div { background: ${t.subtle || '#f6f5f2'}; border-radius: 14px; padding: 12px 12px; display: grid; gap: 2px; }
  b { font-size: 26px; font-weight: 800; color: ${t.ink}; }
  span { font-size: 12.5px; color: ${t.muted}; line-height: 1.3; }
  @media (max-width: 640px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
`;
const Mini = styled.div`
  display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 13px; color: ${t.muted};
  b { color: ${t.ink}; }
`;
const Steps = styled.ol`
  list-style: none; margin: 0; padding: 0; display: grid; gap: 8px;
  li { display: flex; align-items: flex-start; gap: 12px; padding: 12px; border: 1px solid ${t.line}; border-radius: 14px; }
  .n { width: 30px; height: 30px; flex: none; border-radius: 10px; display: grid; place-items: center; background: ${t.accentSoft}; color: ${t.accentDeep}; }
  .t { flex: 1; min-width: 0; display: grid; gap: 2px; font-size: 14px; line-height: 1.4; }
  .t span { color: ${t.muted}; font-size: 13.5px; }
`;
const Chip = styled.span`
  flex: none; font-size: 12px; font-weight: 700; padding: 4px 9px; border-radius: 999px; white-space: nowrap;
  background: ${(p) => (['Needs Gmail', 'Paused'].includes(p.$state) ? '#fff4e5' : p.$state === 'On Pro' ? (t.subtle || '#f1f0ec') : t.accentSoft)};
  color: ${(p) => (['Needs Gmail', 'Paused'].includes(p.$state) ? '#a15c00' : p.$state === 'On Pro' ? t.muted : t.accentDeep)};
`;
const AllSet = styled.div`
  display: flex; gap: 10px; align-items: center; padding: 12px 14px; border-radius: 14px; background: ${t.accentSoft}; color: ${t.accentDeep};
  font-size: 14px; span { color: ${t.ink}; }
`;
const Attention = styled.div`
  display: grid; gap: 8px; padding: 12px 14px; border-radius: 14px; background: #fff8ec; border: 1px solid #f6d9a8; font-size: 14px;
  .row { display: flex; gap: 10px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
  button {
    border: 0; border-radius: 10px; padding: 8px 14px; background: ${t.ink}; color: #fff; font-family: inherit;
    font-size: 13.5px; font-weight: 700; cursor: pointer; white-space: nowrap;
  }
  button:disabled { opacity: .6; cursor: default; }
  .btns { display: flex; gap: 8px; flex-wrap: wrap; }
  button.alt { background: #fff; color: ${t.ink}; border: 1px solid #e3d3b6; }
  .err { color: #b42318; font-size: 13px; }
`;
const Cta = styled.div`
  display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap;
  padding: 14px; border-radius: 14px; background: ${t.accentSoft}; font-size: 14px; line-height: 1.45;
  button { border: 0; border-radius: 12px; padding: 11px 16px; font-family: inherit; font-weight: 700; font-size: 14px; background: ${t.ink}; color: #fff; cursor: pointer; }
`;
const Fine = styled.p`display: flex; gap: 6px; align-items: center; margin: 2px 0 0; font-size: 12.5px; color: ${t.muted};`;
