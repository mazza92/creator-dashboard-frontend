import React from 'react';
import styled from 'styled-components';
import {
  ArrowRight, CheckCircle2, ChevronDown, Clock, CornerUpRight, Eye, MessageCircle, Search, Send, ShieldCheck, Sparkles,
} from 'lucide-react';
import { creatorTokens as t } from '../../theme/creatorTokens';
import { POLLY_AVATAR_URL } from '../../config/pollyAvatar';

/**
 * Polly's home as a deal agent (Dec 2026): what Polly is doing, what needs the creator, what she did today,
 * who she pitches next and why. Same building blocks as the rest of the creator app (PollyActivityCard rows,
 * WaitingRoom cards, Tracker funnel): white cards, uppercase green kickers, black pill actions, line icons.
 */

const EVENT = {
  kit_view: { Icon: Eye, tone: 'win' },
  reply: { Icon: MessageCircle, tone: 'win' },
  sent: { Icon: Send, tone: 'done' },
  followup: { Icon: CornerUpRight, tone: 'done' },
  lined_up: { Icon: Search, tone: 'done' },
  checked: { Icon: ShieldCheck, tone: 'done' },
  next: { Icon: Clock, tone: 'next' },
};

const STAGE_ICON = { discover: Search, pitch: Send, reply: MessageCircle, negotiation: CornerUpRight, won: CheckCircle2 };

function Status({ a, onAction }) {
  const ready = a.state === 'ready';
  const paused = a.state === 'paused';
  return (
    <StatusCard data-testid="agent-status">
      <div className="who">
        <img src={POLLY_AVATAR_URL} alt="" />
        <div>
          <b>Polly</b>
          <span>Your brand deal agent{a.niches ? ` · ${a.niches}` : ''}</span>
        </div>
        <Live className={ready ? 'ready' : paused ? 'paused' : ''}><i />{ready ? 'Ready' : paused ? 'Paused' : 'Working'}</Live>
      </div>
      <h2>{a.headline}</h2>
      {a.matched ? <Matched><CheckCircle2 size={14} aria-hidden="true" /> {a.matched}</Matched> : null}
      {a.sub ? <p>{a.sub}</p> : null}
      {a.note ? <Note>{a.note}</Note> : null}
      {a.live && (a.live.last || a.live.next) ? (
        <LiveRows>
          {a.live.last ? <div><CheckCircle2 size={14} aria-hidden="true" /><span>{a.live.last}</span></div> : null}
          {a.live.next ? <div><Clock size={14} aria-hidden="true" /><span>{a.live.next}</span></div> : null}
        </LiveRows>
      ) : null}
      {(a.work || []).length ? <Work>{a.work.map((w) => <span key={w}>{w}</span>)}</Work> : null}
      <Funnel $n={(a.funnel || []).length}>
        {(a.funnel || []).map((f) => (
          <div key={f.label} className={f.hot ? 'hot' : ''}><b>{f.value}</b><span>{f.label}</span></div>
        ))}
      </Funnel>
      {a.cta ? (
        <>
          <Start type="button" onClick={() => onAction(a.cta)}>
            <Sparkles size={16} aria-hidden="true" /> {a.cta.label}
          </Start>
          {a.free_alt ? (
            <FreeAlt type="button" onClick={() => onAction(a.free_alt)}>{a.free_alt.label}</FreeAlt>
          ) : null}
        </>
      ) : null}
    </StatusCard>
  );
}

export function GoalPath({ goal }) {
  if (!goal) return null;
  return (
    <Card aria-label={goal.goal}>
      <Kicker>{goal.goal}</Kicker>
      <Path>
        {(goal.stages || []).map((st) => {
          const Icon = STAGE_ICON[st.key] || Search;
          return (
            <li key={st.key} className={st.current ? 'current' : st.count ? 'done' : ''}>
              <span className="dot"><Icon size={13} aria-hidden="true" /></span>
              <b>{st.count}</b>
              <span className="lbl">{st.label}</span>
            </li>
          );
        })}
      </Path>
      {goal.next_action ? <NextStep><ArrowRight size={14} aria-hidden="true" /><span>{goal.next_action}</span></NextStep> : null}
    </Card>
  );
}

export default function AgentHome({ agent, onAction = () => {} }) {
  const a = agent || {};
  const [routineOpen, setRoutineOpen] = React.useState(false);
  const today = a.today || {};
  return (
    <Wrap data-testid="agent-home">
      <Status a={a} onAction={onAction} />

      {(a.needs || []).length ? (
        <Card>
          <Kicker>Needs you <Count>{a.needs.length}</Count></Kicker>
          {a.needs.map((n) => (
            <Need key={n.title}>
              <Dot className={n.kind === 'reply' ? 'win' : 'todo'}>
                {n.kind === 'reply' ? <MessageCircle size={15} /> : n.kind === 'drafts' ? <Send size={15} /> : <Eye size={15} />}
              </Dot>
              <div>
                <b>{n.title}</b>
                <p>{n.text}</p>
                <Btns>
                  {(n.actions || []).map((act, i) => (
                    <Pill key={act.label} type="button" className={i === 0 ? 'primary' : ''} disabled={act.disabled}
                      onClick={() => onAction(act)}>{act.label}</Pill>
                  ))}
                </Btns>
              </div>
            </Need>
          ))}
        </Card>
      ) : null}

      {(today.highlights || []).length || today.routine_summary ? (
        <Card>
          <Head><Kicker>Today</Kicker><Link type="button" onClick={() => onAction({ href: '/creator/dashboard/tracker' })}>Tracker <ArrowRight size={13} /></Link></Head>
          <List>
            {(today.highlights || []).map((e) => {
              const { Icon, tone } = EVENT[e.type] || EVENT.sent;
              return (
                <Row key={`${e.type}-${e.brand}`}>
                  <Dot className={tone}><Icon size={15} aria-hidden="true" /></Dot>
                  <div><span><b>{e.brand}</b> {e.text}</span><Meta>{e.meta}</Meta></div>
                </Row>
              );
            })}
            {today.routine_summary ? (
              <Row as="li">
                <Dot className="done"><Send size={15} aria-hidden="true" /></Dot>
                <div>
                  <Routine type="button" aria-expanded={routineOpen} onClick={() => setRoutineOpen((v) => !v)}>
                    {today.routine_summary} <span>{routineOpen ? 'Hide' : 'Show'}</span>
                  </Routine>
                  {routineOpen ? (
                    <Sub>
                      {(today.routine || []).map((e) => (
                        <li key={`${e.type}-${e.brand}`}><b>{e.brand}</b> {e.text}{e.meta ? <Meta as="span"> · {e.meta}</Meta> : null}</li>
                      ))}
                    </Sub>
                  ) : null}
                </div>
              </Row>
            ) : null}
          </List>
        </Card>
      ) : null}

      <GoalPath goal={a.goal} />

      {(a.next || []).length ? (
        <Card>
          <Head><Kicker>{a.next_title || 'Up next'}</Kicker>{a.next_more ? <Link as="span">+ {a.next_more} more</Link> : null}</Head>
          {a.next.map((b) => (
            <Brand key={b.brand_id || b.name}>
              <div className="av">{b.initials}</div>
              <div className="tx">
                <b>{b.name}</b>
                <span className={b.evidence ? 'why' : 'why plain'}>{b.evidence ? <CheckCircle2 size={13} aria-hidden="true" /> : null} {b.why}</span>
                {b.who ? <span className="who">{b.who}</span> : null}
              </div>
              {b.when ? <span className="when">{b.when}</span> : null}
            </Brand>
          ))}
        </Card>
      ) : null}

      {(a.proof || []).length ? (
        <Learned aria-label="Why these brands">
          <b className="t"><Sparkles size={15} aria-hidden="true" /> Why these brands</b>
          <ul>{a.proof.map((line) => <li key={line}><CheckCircle2 size={14} aria-hidden="true" />{line}</li>)}</ul>
        </Learned>
      ) : null}
    </Wrap>
  );
}

/** Pinned while chatting: Polly's state in one line; tap to open the agent home in a sheet (the chat stays put). */
export function AgentBar({ agent, onOpen }) {
  const a = agent || {};
  const f = a.funnel || [];
  const ready = a.state === 'ready';
  return (
    <Bar type="button" onClick={onOpen} aria-label="Open Polly's agent home" aria-haspopup="dialog">
      <img src={POLLY_AVATAR_URL} alt="" />
      <b>Polly</b>
      <Live className={ready ? 'ready' : a.state === 'paused' ? 'paused' : ''}><i />{ready ? 'Ready' : a.state === 'paused' ? 'Paused' : 'Working'}</Live>
      <span className="nums">{f.slice(0, 2).map((x) => `${x.value} ${x.label}`).join(' · ')}</span>
      <ChevronDown size={16} aria-hidden="true" className="chev" />
    </Bar>
  );
}

/**
 * The agent home over the chat (Dec 2026): opening it from the pinned bar never moves the conversation, so a
 * long chat isn't scrolled to the top and back. Bottom sheet on phones (close always reachable), centred panel on
 * desktop; × / Escape / tap outside closes. A button inside closes the sheet first, then runs the action, so its
 * chat turn lands at the bottom of the conversation where the creator already is.
 */
export function AgentSheet({ agent, onClose, onAction = () => {} }) {
  React.useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [onClose]);
  if (!agent) return null;
  return (
    <Backdrop onClick={onClose}>
      <SheetBox role="dialog" aria-modal="true" aria-label="Polly, your brand deal agent" onClick={(e) => e.stopPropagation()}>
        <div className="top">
          <span className="grab" aria-hidden="true" />
          <b>Your agent</b>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <AgentHome agent={agent} onAction={(act) => { if (act?.disabled) return; onClose(); onAction(act); }} />
      </SheetBox>
    </Backdrop>
  );
}

const Wrap = styled.div`
  display: grid; gap: 12px; font-family: ${t.fontSans || 'Inter, system-ui, sans-serif'}; color: ${t.ink};
`;
const Card = styled.section`
  background: ${t.white}; border: 1px solid ${t.line}; border-radius: 16px; padding: 14px; min-width: 0;
`;
const StatusCard = styled(Card)`
  border-radius: 18px; padding: 16px;
  .who { display: flex; align-items: center; gap: 10px; }
  .who img { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; }
  .who b { display: block; font-size: 15px; font-weight: 800; }
  .who span { font-size: 12.5px; color: ${t.muted}; }
  h2 { margin: 14px 0 6px; font-size: 20px; line-height: 1.25; font-weight: 800; letter-spacing: -0.01em; }
  p { margin: 0; font-size: 14.5px; line-height: 1.5; color: ${t.inkSoft}; }
`;
const Matched = styled.div`
  display: flex; gap: 6px; align-items: flex-start; margin: 0 0 8px; font-size: 13px; font-weight: 600;
  color: #165c3f; line-height: 1.4;
  svg { flex: none; margin-top: 2px; }
`;
const Work = styled.div`
  display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px;
  span { font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 999px; background: #f1efe9; color: ${t.ink}; }
`;
const Live = styled.span`
  margin-left: auto; display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700;
  padding: 4px 10px; border-radius: 999px; background: ${t.accentSoft}; color: ${t.accentDeep};
  border: 1px solid ${t.accentBorder};
  i { width: 7px; height: 7px; border-radius: 50%; background: ${t.accent}; box-shadow: 0 0 0 3px rgba(13,122,95,.18); }
  &.ready { background: #faf6ea; color: #7a5a12; border-color: #ecdcb0; }
  &.ready i { background: #d4a72c; box-shadow: 0 0 0 3px rgba(212,167,44,.2); }
  &.paused { background: #f1efe9; color: ${t.inkSoft}; border-color: ${t.line}; }
  &.paused i { background: #9aa0a8; box-shadow: none; }
`;
const Funnel = styled.div`
  display: grid; grid-template-columns: repeat(${(p) => p.$n || 4}, minmax(0, 1fr)); gap: 6px; margin-top: 14px;
  div { background: ${t.paper}; border: 1px solid ${t.line}; border-radius: 12px; padding: 9px 6px; display: grid; gap: 2px; text-align: center; }
  b { font-size: 20px; line-height: 1; font-weight: 800; }
  span { font-size: 11px; color: ${t.muted}; line-height: 1.25; }
  .hot { background: #e7f3ee; border-color: ${t.accentBorder}; }
  .hot b, .hot span { color: #165c3f; }
`;
const Start = styled.button`
  width: 100%; margin-top: 14px; border: 0; border-radius: 999px; padding: 14px 16px; background: #0d7a5f; color: #fff;
  font: inherit; font-size: 15.5px; font-weight: 800; display: inline-flex; gap: 8px; justify-content: center; align-items: center;
  box-shadow: 0 6px 18px rgba(13, 122, 95, 0.28); cursor: pointer;
`;
const FreeAlt = styled.button`
  display: block; width: 100%; margin-top: 8px; border: 0; background: none; font: inherit; font-size: 13px;
  color: ${t.muted}; text-decoration: underline; text-underline-offset: 3px; cursor: pointer;
`;
const Note = styled.p`
  && { margin: 8px 0 0; font-size: 12.5px; line-height: 1.4; color: ${t.muted}; }
`;
const LiveRows = styled.div`
  margin-top: 10px; display: grid; gap: 5px; font-size: 13px; color: ${t.inkSoft};
  div { display: flex; gap: 7px; align-items: flex-start; }
  svg { flex: none; margin-top: 2px; color: ${t.accent}; }
`;
const Path = styled.ol`
  list-style: none; margin: 12px 0 0; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px;
  li { display: grid; justify-items: center; gap: 3px; text-align: center; position: relative; color: ${t.muted}; }
  li + li::before { content: ''; position: absolute; top: 13px; right: 50%; width: 100%; height: 2px; background: #eceae4; z-index: 0; }
  li.done + li::before, li.current::before { background: ${t.accentBorder}; }
  .dot { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; background: #eef0f3; color: #3a3f4a; z-index: 1; }
  .done .dot { background: #e7f3ee; color: #165c3f; }
  .current .dot { background: ${t.ink}; color: #fff; }
  b { font-size: 15px; color: ${t.ink}; }
  .lbl { font-size: 11px; }
  .current .lbl { color: ${t.ink}; font-weight: 700; }
`;
const NextStep = styled.div`
  margin-top: 12px; display: flex; gap: 7px; align-items: flex-start; font-size: 13.5px; line-height: 1.45; color: ${t.ink};
  background: ${t.paper}; border: 1px solid ${t.line}; border-radius: 12px; padding: 9px 11px;
  svg { flex: none; margin-top: 3px; color: ${t.accent}; }
`;
const Routine = styled.button`
  border: 0; background: none; padding: 0; font: inherit; font-size: 14px; color: ${t.ink}; text-align: left; cursor: pointer;
  span { margin-left: 6px; font-size: 12.5px; font-weight: 700; color: ${t.accentDeep}; }
`;
const Sub = styled.ul`
  list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 4px; font-size: 13px; color: ${t.inkSoft};
  b { font-weight: 700; color: ${t.ink}; }
`;
const Bar = styled.button`
  position: sticky; top: 0; z-index: 5; width: 100%; display: flex; align-items: center; gap: 8px; margin: 0 0 8px;
  padding: 8px 12px; border: 1px solid ${t.line}; border-radius: 999px; background: rgba(255,255,255,0.96);
  font: inherit; font-size: 13px; color: ${t.ink}; cursor: pointer; box-shadow: 0 4px 14px rgba(18,20,26,0.06);
  img { width: 24px; height: 24px; border-radius: 50%; object-fit: cover; }
  .nums { margin-left: auto; color: ${t.muted}; font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chev { flex: none; color: ${t.muted}; }
`;
const Backdrop = styled.div`
  position: fixed; inset: 0; z-index: 1200; background: rgba(18, 20, 26, 0.45);
  display: flex; align-items: flex-start; justify-content: center; overflow-y: auto; padding: 40px 16px;
  @media (max-width: 600px) { padding: 0; align-items: flex-end; overflow: hidden; }
`;
const SheetBox = styled.div`
  width: 100%; max-width: 560px; background: ${t.bg}; border-radius: 22px; padding: 0 14px 16px; box-sizing: border-box;
  .top {
    position: sticky; top: 0; z-index: 2; background: ${t.bg}; padding: 14px 0 10px;
    display: flex; align-items: center; gap: 12px; font-size: 16px;
  }
  .top b { font-weight: 800; }
  .grab { display: none; }
  .x {
    margin-left: auto; flex: none; width: 40px; height: 40px; border: 0; border-radius: 999px; background: #efece6;
    color: #374151; font-size: 24px; line-height: 1; cursor: pointer; display: grid; place-items: center;
  }
  @media (max-width: 600px) {
    border-radius: 22px 22px 0 0; max-height: 92vh; max-height: 92dvh; overflow-y: auto;
    overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
    padding-bottom: calc(16px + env(safe-area-inset-bottom));
    .top { padding-top: 18px; }
    .grab { display: block; position: absolute; top: 7px; left: 50%; transform: translateX(-50%);
      width: 38px; height: 4px; border-radius: 99px; background: #d9d5cc; }
  }
`;
const Kicker = styled.div`
  display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; letter-spacing: 0.06em;
  text-transform: uppercase; color: ${t.accent};
`;
const Count = styled.span`
  font-size: 11px; letter-spacing: 0; padding: 1px 7px; border-radius: 999px; background: #fdf0e7; color: #9a3f0e;
`;
const Head = styled.div`display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;`;
const Link = styled.button`
  border: 0; background: none; padding: 0; font: inherit; font-size: 12.5px; font-weight: 700; color: ${t.accentDeep};
  display: inline-flex; align-items: center; gap: 3px; cursor: pointer;
`;
const Need = styled.div`
  display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 10px; padding: 12px 0 2px;
  & + & { border-top: 1px solid ${t.line}; margin-top: 10px; }
  b { font-size: 14.5px; font-weight: 700; }
  p { margin: 3px 0 0; font-size: 13.5px; line-height: 1.45; color: ${t.inkSoft}; }
`;
const Btns = styled.div`display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px;`;
const Pill = styled.button`
  min-height: 36px; padding: 7px 14px; border-radius: 999px; border: 1px solid ${t.line}; background: ${t.white};
  color: ${t.ink}; font: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer;
  &.primary { background: ${t.ink}; border-color: ${t.ink}; color: #fff; }
  &:disabled { background: ${t.paper}; color: ${t.muted}; border-color: ${t.line}; cursor: default; }
`;
const List = styled.ul`list-style: none; margin: 0; padding: 0;`;
const Row = styled.li`
  display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 10px; padding: 9px 0; font-size: 14px; line-height: 1.4;
  & + & { border-top: 1px solid ${t.line}; }
  b { font-weight: 700; }
`;
const Dot = styled.span`
  width: 28px; height: 28px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  background: #eef0f3; color: #3a3f4a;
  &.win { background: #e7f3ee; color: #165c3f; }
  &.next { background: #faf6ea; color: #7a5a12; }
  &.todo { background: #fdf0e7; color: #9a3f0e; }
`;
const Tag = styled.span`
  display: inline-block; margin-left: 6px; font-size: 11px; font-weight: 700; padding: 1px 8px; border-radius: 999px;
  background: #f1efe9; color: ${t.ink}; vertical-align: 1px;
  &.win { background: #e7f3ee; color: #165c3f; }
`;
const Meta = styled.div`font-size: 12px; color: ${t.muted}; margin-top: 2px;`;
const Brand = styled.div`
  display: grid; grid-template-columns: 38px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 10px 0;
  & + & { border-top: 1px solid ${t.line}; }
  .av { width: 38px; height: 38px; border-radius: 10px; background: ${t.subtle}; display: grid; place-items: center;
    font-size: 12px; font-weight: 800; color: ${t.inkSoft}; }
  .tx { display: grid; gap: 2px; min-width: 0; }
  .tx b { font-size: 14.5px; }
  .why { display: inline-flex; gap: 5px; align-items: flex-start; font-size: 12.5px; font-weight: 600; color: #165c3f; line-height: 1.35; }
  .why.plain { color: ${t.inkSoft}; font-weight: 500; }
  .why svg { flex: none; margin-top: 1px; }
  .who { font-size: 12px; color: ${t.muted}; }
  .when { font-size: 12px; color: ${t.muted}; white-space: nowrap; }
`;
const Learned = styled.div`
  padding: 12px 14px; border-radius: 14px; font-size: 13.5px; line-height: 1.45;
  background: ${t.accentSoft}; border: 1px solid ${t.accentBorder}; color: ${t.inkSoft};
  .t { display: flex; gap: 7px; align-items: center; color: ${t.accentDeep}; font-size: 13.5px; margin-bottom: 6px; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; }
  li { display: flex; gap: 7px; align-items: flex-start; }
  li svg { flex: none; margin-top: 3px; color: ${t.accent}; }
`;
