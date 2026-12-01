import React from 'react';
import fs from 'fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { Activity, Bell, CalendarDays, Clapperboard, LayoutGrid, Sparkles, Store, User, ArrowUp } from 'lucide-react';
import AgentHome, { AgentBar, AgentSheet } from './AgentHome';

// Mockup preview of Polly as a deal agent. Writes HTML snapshots when WF_OUT is set (screenshotted at 390px).

const PRO = {
  state: 'working', niches: 'skincare, beauty',
  headline: '3 brands opened your kit this week. Glow Lab looked more than once.',
  live: { last: 'Pitched Naked Sundays · 42 min ago', next: 'Next pitch: Beauty Bay · Today 14:20', progressing: 2 },
  work: ['37 brands lined up', '3 pitches waiting for you'],
  funnel: [{ value: 38, label: 'sent this week' }, { value: 5, label: 'opened kit', hot: true },
    { value: 1, label: 'replied' }, { value: 2, label: 'progressing' }],
  goal: { goal: 'Your goal: first paid brand collaboration', current: 'negotiation',
    next_action: 'Agree what you’ll make and your rate. I can draft the rate reply.',
    stages: [{ key: 'discover', label: 'Discover', count: 37 }, { key: 'pitch', label: 'Pitch', count: 89 },
      { key: 'reply', label: 'Reply', count: 2 }, { key: 'negotiation', label: 'Negotiation', count: 1, current: true },
      { key: 'won', label: 'Won', count: 0 }] },
  needs: [
    { kind: 'reply', title: 'Lumi Skin: Answer with your rate', text: 'They wrote back. Tell me what they said and I’ll draft your answer.',
      actions: [{ label: 'Help me answer', chip: { id: 'checkin_replied' } }] },
    { kind: 'kit_view', title: 'Glow Lab opened your kit twice', text: 'A strong sign they’re deciding. Opening isn’t replying: check your inbox.',
      actions: [{ label: 'They contacted me', chip: { id: 'checkin_replied' } }, { label: 'Follow-up opens Thu', disabled: true }] },
  ],
  today: {
    highlights: [{ type: 'kit_view', brand: 'Glow Lab', text: 'opened your media kit 2 times, 5 hours after my pitch', meta: '11 min ago' }],
    routine_summary: 'I sent 9 pitches and 4 follow-ups from your Gmail',
    routine: [{ type: 'sent', brand: '9 pitches sent', text: 'Naked Sundays, Rhode, Pixi +6', meta: '42 min ago' }],
  },
  next_title: 'Up next',
  next: [
    { brand_id: 1, initials: 'BB', name: 'Beauty Bay', why: 'Replied to 4 creators with a similar audience in the last 30 days', evidence: true, who: 'Creator team inbox · verified', when: 'Today 14:20' },
    { brand_id: 2, initials: 'FA', name: 'Farmacy', why: 'Confirmed gifting to skincare creators in the last 60 days', evidence: true, who: 'Creator team inbox', when: 'Today 18:34' },
    { brand_id: 3, initials: 'HE', name: 'HEIRÉE', why: 'Fits your niche, and their inbox checks out', evidence: false, who: 'Named contact · verified', when: 'Tomorrow' },
  ],
  next_more: 34,
  proof: ['2 of your 3 brands: a direct line to their creator, marketing or PR team (2 verified)',
    '2 of them replied to, gifted or looked at creators like you recently',
    '1 in 6 brands Polly pitched in the last 60 days opened the creator’s kit'],
};

const FREE = {
  state: 'ready', niches: 'travel, home, tech',
  headline: 'Let Polly find your next brand deal',
  matched: '40 brands lined up for your first week, matched to your travel niche and your audience size.',
  sub: 'Your $1,000 goal needs about 87 pitches a week. Once activated, I send up to 8 a day from your Gmail, follow up for you and tell you when brands show interest.',
  note: '8 a day covers 40 a week. Switch to 20 a day in Autopilot settings for your full goal.',
  funnel: [{ value: 40, label: 'lined up', hot: true }, { value: 87, label: 'a week for your goal' }, { value: 8, label: 'a day' }, { value: 0, label: 'for you to do' }],
  cta: { label: 'Activate my agent · $19/month', chip: { id: 'unlock_pro', action: 'unlock_pro' } },
  free_alt: { label: 'or send 3 pitches yourself, free', chip: { id: 'first_matches' } },
  next_title: 'Who I’d pitch first',
  next: [
    { brand_id: 1, initials: 'GY', name: 'Gymshark', why: 'Replied to 3 creators with a similar audience in the last 30 days', evidence: true, who: 'Creator team inbox · verified', when: '' },
    { brand_id: 2, initials: 'MP', name: 'Myprotein', why: 'Confirmed gifting to fitness creators in the last 60 days', evidence: true, who: 'Partnerships inbox · verified', when: '' },
    { brand_id: 3, initials: 'TA', name: 'TALA', why: 'Opened the kits of 6 creators in the last 30 days', evidence: true, who: 'Marketing inbox · verified', when: '' },
  ],
  next_more: 37,
  proof: ['31 of your 40 brands: a direct line to their creator, marketing or PR team (24 verified)',
    '12 of them replied to, gifted or looked at creators like you recently',
    '1 in 6 brands Polly pitched in the last 60 days opened the creator’s kit'],
};

function Frame({ children }) {
  const nav = [[Sparkles, 'Polly', true], [CalendarDays, 'Tracker'], [Activity, 'Pulse'], [Store, 'Brands'], [Clapperboard, 'UGC gigs'], [LayoutGrid, 'Portfolio']];
  return (
    <div style={{ background: '#fafafa', minHeight: '100vh', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', background: '#fff', borderBottom: '1px solid #e4e2dc' }}>
        <span style={{ width: 26, height: 26, borderRadius: 6, background: '#5ee0cf', color: '#fff', fontWeight: 900, display: 'grid', placeItems: 'center', fontStyle: 'italic' }}>N</span>
        <b style={{ fontSize: 20, letterSpacing: '-0.02em' }}>newcollab</b>
        <span style={{ marginLeft: 'auto', border: '1px solid #b8d5cb', background: '#eef6f3', color: '#095a46', borderRadius: 999, padding: '5px 12px', fontWeight: 700, fontSize: 13 }}>Credits</span>
        <span style={{ width: 32, height: 32, borderRadius: '50%', background: '#f1efe9', display: 'grid', placeItems: 'center' }}><Bell size={16} /></span>
        <span style={{ width: 32, height: 32, borderRadius: '50%', background: '#12141a', color: '#fff', display: 'grid', placeItems: 'center' }}><User size={16} /></span>
      </header>
      <main style={{ padding: '14px 14px 12px' }}>{children}</main>
      <div style={{ margin: '0 14px 12px', background: '#fff', border: '1px solid #e4e2dc', borderRadius: 999, padding: '10px 10px 10px 18px', display: 'flex', alignItems: 'center', color: '#5c6470', fontSize: 15 }}>
        Ask anything<span style={{ marginLeft: 'auto', width: 34, height: 34, borderRadius: '50%', background: '#a3a3a3', color: '#fff', display: 'grid', placeItems: 'center' }}><ArrowUp size={17} /></span>
      </div>
      <nav style={{ display: 'flex', justifyContent: 'space-around', background: '#fff', borderTop: '1px solid #e4e2dc', padding: '8px 0 10px' }}>
        {nav.map(([Icon, label, on]) => (
          <span key={label} style={{ display: 'grid', justifyItems: 'center', gap: 3, fontSize: 11, fontWeight: on ? 700 : 500, color: on ? '#12141a' : '#8a8f98' }}>
            <Icon size={20} strokeWidth={on ? 2.4 : 1.8} />{label}
          </span>
        ))}
      </nav>
    </div>
  );
}

const snap = (name) => {
  const out = process.env.WF_OUT;
  if (!out) return;
  const css = Array.from(document.querySelectorAll('style')).map((s) => s.outerHTML).join('');
  fs.writeFileSync(`${out}/${name}.html`, `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">${css}<style>body{margin:0}</style></head><body>${document.body.innerHTML}</body></html>`);
};

test('agent home: Pro creator mid-week', () => {
  render(<Frame><AgentHome agent={PRO} /></Frame>);
  expect(screen.getByText(/Glow Lab looked more than once/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'They contacted me' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Follow-up opens Thu' })).toBeDisabled();
  expect(screen.getByText('Negotiation')).toBeInTheDocument();
  snap('agent-pro');
});

test('agent home: free creator, agent ready', () => {
  render(<Frame><AgentHome agent={FREE} /></Frame>);
  const onAction = jest.fn();
  render(<AgentHome agent={FREE} onAction={onAction} />);
  screen.getAllByRole('button', { name: /Activate my agent/ })[1].click();
  expect(onAction).toHaveBeenCalledWith(FREE.cta);
  snap('agent-free');
});


test('pinned bar opens the agent home as a sheet over the chat; the chat never moves', () => {
  const chat = Array.from({ length: 8 }, (_, i) => (
    <p key={i} style={{ background: '#fff', border: '1px solid #e4e2dc', borderRadius: 14, padding: 12, margin: '8px 0', fontSize: 14 }}>
      {i % 2 ? 'Polly: here are 3 brands that fit you…' : 'You: show me skincare brands'}
    </p>
  ));
  function Chat() {
    const [open, setOpen] = React.useState(false);
    return (
      <Frame>
        <AgentBar agent={PRO} onOpen={() => setOpen(true)} />
        {chat}
        {open ? <AgentSheet agent={PRO} onClose={() => setOpen(false)} onAction={() => {}} /> : null}
      </Frame>
    );
  }
  render(<Chat />);
  fireEvent.click(screen.getByRole('button', { name: /Open Polly's agent home/ }));
  expect(screen.getByRole('dialog', { name: /brand deal agent/ })).toBeInTheDocument();
  snap('agent-sheet');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('a button in the sheet closes it first, then runs; disabled ones do nothing', () => {
  const order = [];
  render(<AgentSheet agent={PRO} onClose={() => order.push('close')} onAction={(a) => order.push(a.label)} />);
  fireEvent.click(screen.getByRole('button', { name: 'Follow-up opens Thu' }));
  expect(order).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'They contacted me' }));
  expect(order).toEqual(['close', 'They contacted me']);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(order).toEqual(['close', 'They contacted me', 'close']);
});
