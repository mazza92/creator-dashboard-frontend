import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { Bookmark, ChevronRight, MapPin, Play } from 'lucide-react';
import api from '../../config/api';
import { creatorTokens as t } from '../../theme/creatorTokens';
import PitchDrawer from './PitchDrawer';
import BrandSheet from '../BrandSheet';
import WelcomeFlow from '../WelcomeFlow';
import { GigSheet, gigTitles, payText } from '../PaidGigs';
import { startProCheckout } from '../../utils/startProCheckout';
import { snooze as snoozeGoalPrompt } from '../tracker/GoalModal';
import LocalCard from '../local/LocalCard';
import LocalTour from '../local/LocalTour';
import PortfolioStrengthCard from '../../kit-builder/PortfolioStrengthCard';
import { portfolioStrength } from '../../kit-builder/portfolioStrength';

const KIT_CARD_SNOOZE = 'nc_portfolio_card_snooze';
const KIT_CARD_DAYS = 7;

function kitCardSnoozed() {
  try { return Date.now() - Number(window.localStorage.getItem(KIT_CARD_SNOOZE) || 0) < KIT_CARD_DAYS * 864e5; } catch { return false; }
}

function openPortfolioCoach() {
  const url = '/creator/dashboard/my-kit?coach=1';
  try {
    window.history.pushState({}, '', url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } catch { window.location.assign(url); }
}

const LocalDrawer = React.lazy(() => import('../local/LocalDrawer'));
export const LOCAL_SLOT = 3; // the local card is the first card of row 2: it never pushes the top brands down

const PAGE = 12;

export const FILTERS = [
  { id: 'all', label: 'All picks', test: () => true },
  { id: 'paid', label: 'Pays for UGC', test: (c) => hasSignal(c, 'paid') },
  { id: 'fresh', label: 'Active this week', test: (c) => hasSignal(c, 'active') },
  { id: 'gifting', label: 'Gifting now', test: (c) => hasSignal(c, 'creators') || hasSignal(c, 'gifting') },
  { id: 'saved', label: 'Saved', test: (c) => Boolean(c.brand.targeted) },
];

// Each badge kind has its own look, so a card reads at a glance (Dec 2026: they were all the same beige).
export const SIGNAL_STYLE = {
  hot: { emoji: '🔥', bg: '#fdecea', fg: '#a1221a' },
  unsent: { emoji: '✉️', bg: '#fff4d6', fg: '#7a4b00' },
  active: { emoji: '⚡', bg: '#fff1e6', fg: '#9a3412' },
  paid: { emoji: '💸', bg: '#e7f6ee', fg: '#0b5a47' },
  creators: { emoji: '👥', bg: '#eaf1fb', fg: '#1e4e8c' },
  gifting: { emoji: '🎁', bg: '#fcebf2', fg: '#9d174d' },
};

const LEGACY_SIGNALS = [
  [/this week/i, 'active', 'Active this week'], [/pays/i, 'paid', 'Pays for UGC'],
  [/creators this month/i, 'creators', null], [/gifting/i, 'gifting', 'Gifting now'],
];

/** Signals arrive as {id, label}; plain strings (older API) are mapped, and "Verified contact" is dropped. */
export function normalizeSignals(list) {
  return (list || []).map((s) => {
    if (s && typeof s === 'object') return s.id && s.label ? s : null;
    const hit = LEGACY_SIGNALS.find(([re]) => re.test(String(s)));
    return hit ? { id: hit[1], label: hit[2] || String(s) } : null;
  }).filter(Boolean);
}

function hasSignal(card, id) {
  return card.signals.some((s) => s.id === id);
}

const TRACKER_PATH = '/creator/dashboard/tracker';

/** In-app navigation without a router hook (react-router listens to popstate), like startProCheckout. */
function goTo(path) {
  try {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  } catch (_) { /* ignore */ }
}

/** "Mon 9:00" for a scheduled send; '' when unknown. */
export function sendDay(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

export function normalizeCards(list) {
  return (list || []).filter((c) => c && c.brand && c.brand.id).map((c) => ({
    brand: c.brand,
    posts: (c.posts || []).slice(0, 3),
    signals: normalizeSignals(c.signals),
    description: c.description || '',
    why: c.why || '',
  }));
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  return ((parts[0] || '?')[0] + ((parts[1] || '')[0] || '')).toUpperCase();
}

function cap(text) {
  const s = String(text || '');
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function whyLine(card) {
  const b = card.brand;
  if (card.why) return card.why;
  if (b.hero_product) return `Known for ${b.hero_product}.`;
  return b.category ? `${cap(b.category)} brand that works with creators.` : 'Works with creators like you.';
}

const TONES = ['#e9e1d6', '#dfe6e1', '#e6dfe8', '#e2e6ee', '#efe3dc'];

function PostTile({ post, brand, index }) {
  const [ok, setOk] = useState(Boolean(post.cover_url));
  const label = post.signal === 'paid' ? 'Paid UGC' : 'Gifted';
  const body = (
    <>
      {ok ? <img src={post.cover_url} alt="" loading="lazy" onError={() => setOk(false)} /> : null}
      <span className="play" aria-hidden="true"><Play size={12} fill="#fff" /></span>
      <span className="tag">{label}</span>
    </>
  );
  return post.url ? (
    <Tile as="a" href={post.url} target="_blank" rel="noopener noreferrer" $tone={TONES[index % TONES.length]}
      aria-label={`Watch @${post.creator_handle || 'creator'}'s ${label.toLowerCase()} post for ${brand.name}`}>
      {body}
    </Tile>
  ) : <Tile $tone={TONES[index % TONES.length]}>{body}</Tile>;
}

function Logo({ brand }) {
  const [broken, setBroken] = useState(false);
  return (
    <LogoBox>
      {brand.logo_url && !broken ? <img src={brand.logo_url} alt="" onError={() => setBroken(true)} /> : initials(brand.name)}
    </LogoBox>
  );
}

function GigCard({ gig, onOpen }) {
  const { title, subtitle } = gigTitles(gig);
  return (
    <Card>
      <GigTop>
        <span className="kicker">💸 Paid UGC gig</span>
        <span className="pay">{payText(gig)}</span>
      </GigTop>
      <CardBody>
        <Head>
          <div className="txt">
            <h2>{gig.locked ? 'A brand is hiring creators' : title}</h2>
            {!gig.locked && subtitle ? <span>{subtitle}</span> : null}
          </div>
        </Head>
        <Signals>
          {gig.deliverable ? <li style={{ background: '#e7f6ee', color: '#0b5a47' }}>{gig.deliverable}</li> : null}
          {gig.location ? <li>{gig.location}</li> : null}
          {gig.is_match ? <li style={{ background: '#eaf1fb', color: '#1e4e8c' }}>Your niche</li> : null}
        </Signals>
        <Actions>
          <button type="button" className="send" onClick={() => onOpen(gig)}>
            {gig.locked ? 'Unlock this gig' : gig.already_applied ? 'Applied · view' : 'See the gig'}
          </button>
        </Actions>
      </CardBody>
    </Card>
  );
}

function MatchCard({ card, onPitch, onSave, onView, saving, unsent, auto }) {
  const { brand, posts } = card;
  const signals = unsent ? [{ id: 'unsent', label: 'Written, not sent' }, ...card.signals].slice(0, 3) : card.signals;
  return (
    <Card>
      <Strip $n={Math.max(posts.length, 1)}>
        {posts.length ? posts.map((p, i) => <PostTile key={p.url || i} post={p} brand={brand} index={i} />) : (
          <Hero><Logo brand={brand} /><span>{cap(brand.category) || 'Brand'}</span></Hero>
        )}
        {auto ? (
          <AutoFlag type="button" onClick={() => goTo(`${TRACKER_PATH}/${brand.id}`)}
            aria-label={`${brand.name} is in your autopilot. Open it in your Tracker`}>
            <span aria-hidden="true">✅</span>
            {auto.status === 'sent' ? 'Pitched by your autopilot' : `In your autopilot${sendDay(auto.at) ? ` · sends ${sendDay(auto.at)}` : ''}`}
          </AutoFlag>
        ) : null}
        <SaveBtn type="button" aria-pressed={Boolean(brand.targeted)} disabled={saving}
          aria-label={brand.targeted ? `Saved ${brand.name}` : `Save ${brand.name}`} onClick={() => onSave(card)}>
          <Bookmark size={16} fill={brand.targeted ? t.ink : 'none'} aria-hidden="true" />
        </SaveBtn>
      </Strip>
      <CardBody>
        {/* Dec 2026: tap the brand to see its details first, like the Directory (no AI cost). */}
        <Head>
          <Logo brand={brand} />
          <div className="txt">
            <h2><button type="button" className="name" onClick={() => onView(card)}>{brand.name}</button></h2>
            <span>
              {[cap(brand.category), brand.regions].filter(Boolean).join(' · ')}
              {brand.has_email ? <em className="ok"> · ✓ Verified contact</em> : null}
            </span>
          </div>
          <button type="button" className="chev" onClick={() => onView(card)} aria-label={`See ${brand.name} details`}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </Head>
        {card.description ? <Desc>{card.description}</Desc> : null}
        {signals.length ? (
          <Signals>
            {signals.map((s) => {
              const st = SIGNAL_STYLE[s.id] || {};
              return <li key={s.id} style={{ background: st.bg, color: st.fg }}><span aria-hidden="true">{st.emoji}</span>{s.label}</li>;
            })}
          </Signals>
        ) : null}
        {card.why ? <Why><span aria-hidden="true">✨</span>{card.why}</Why> : (!card.description ? <Why className="plain">{whyLine(card)}</Why> : null)}
        {auto ? (
          <Actions>
            <button type="button" className="inauto" onClick={() => goTo(`${TRACKER_PATH}/${brand.id}`)}>
              {auto.status === 'sent' ? 'See it in my Tracker' : 'Scheduled · see it in my Tracker'}
            </button>
          </Actions>
        ) : (
          <Actions>
            <button type="button" className="send" onClick={() => onPitch(card, 'email')}>{unsent ? 'Send my pitch' : 'Send email'}</button>
            <button type="button" className="auto" onClick={() => onPitch(card, 'assistant')}>Activate assistant</button>
          </Actions>
        )}
      </CardBody>
    </Card>
  );
}

/**
 * Creator home (Dec 2026): the brands we picked for them, as a clean grid. Each card shows real posts of creators
 * the brand gifted or paid, the signals we flagged and two ways to reach out: one email now, or the assistant.
 */
export default function Matches() {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filter, setFilter] = useState('all');
  const [saving, setSaving] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [welcome, setWelcome] = useState(null);
  const [unsent, setUnsent] = useState([]);
  const [autoMarks, setAutoMarks] = useState({});
  const [gigs, setGigs] = useState([]);
  const [openGig, setOpenGig] = useState(null);
  const [local, setLocal] = useState(null);
  const [tour, setTour] = useState(0); // 0 closed, else the step it opens on
  const [localOpen, setLocalOpen] = useState(false);
  const [kitScore, setKitScore] = useState(null); // portfolio strength, shown below 70% (not during the welcome)
  const askedUnsent = useRef(/[?&]unsent=1/.test(typeof window !== 'undefined' ? window.location.search : ''));
  const req = useRef(0);

  // New creators: the welcome (matches, first pitch, goal, how to start) runs here, on the home it leads to.
  useEffect(() => {
    let live = true;
    const ready = (isWelcome) => {
      try { window.__ncHomeReady = isWelcome ? 'welcome' : 'ready'; } catch (_) { /* ignore */ }
      try { window.dispatchEvent(new CustomEvent('nc-home-ready', { detail: { welcome: isWelcome } })); } catch (_) { /* ignore */ }
    };
    api.get('/api/polly/first-run', { timeout: 30000 })
      .then(({ data }) => {
        if (!live) return;
        const fr = data?.first_run || null;
        if (fr) { snoozeGoalPrompt(); setWelcome(fr); }
        ready(Boolean(fr));
        loadLocal(!fr);
        if (!fr && !kitCardSnoozed()) {
          api.get('/api/portfolio/settings')
            .then((res) => {
              if (!live || !res?.data || typeof res.data !== 'object') return;
              const { score } = portfolioStrength(res.data, { avatarUrl: res.data.avatar_url });
              if (score < 70) setKitScore(score);
            })
            .catch(() => {});
        }
      })
      .catch(() => { if (live) { ready(false); loadLocal(true); } });
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Local pitching: the one-time feature tour (never on top of the welcome) and the local card's data.
  const loadLocal = useCallback((mayTour = false) => {
    api.get('/api/local/summary', { timeout: 30000 })
      .then(({ data }) => {
        if (!data?.success) return;
        setLocal(data);
        if (mayTour && data.tour) setTour(1);
      })
      .catch(() => {});
  }, []);

  const closeTour = () => { setTour(0); setLocal((l) => (l ? { ...l, tour: false } : l)); loadLocal(false); };
  const hideLocal = () => {
    setLocal((l) => (l ? { ...l, card: false } : l));
    api.post('/api/local/card/hide').catch(() => {});
  };

  const closeWelcome = (choice) => {
    setWelcome(null);
    api.post('/api/polly/first-run', { choice: choice || 'manual' }).catch(() => {});
    load();
  };

  const load = useCallback(async () => {
    const id = ++req.current;
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/api/pr-crm/matches', { params: { size: PAGE }, timeout: 30000 });
      if (id !== req.current) return;
      if (!data?.success) throw new Error('matches');
      setCards(normalizeCards(data.brands));
      setUnsent(Array.isArray(data.waiting) ? data.waiting : []);
      setAutoMarks(data.autopilot && typeof data.autopilot === 'object' ? data.autopilot : {});
      setHasMore(Boolean(data.has_more));
    } catch (_) {
      if (id === req.current) setError('Your matches did not load. Try again in a moment.');
    } finally {
      if (id === req.current) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Paid UGC gigs (same list as the UGC gigs tab) fill "Pays for UGC" next to the brands that pay.
  useEffect(() => {
    let live = true;
    api.get('/api/opportunities/paid-gigs', { params: { view: 'for_you', limit: 12 }, timeout: 30000 })
      .then(({ data }) => { if (live) setGigs(Array.isArray(data?.gigs) ? data.gigs : []); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  const openBrand = useCallback((b, tab = 'email') => {
    setDrawer({ tab, card: cards.find((c) => c.brand.id === b.id)
      || { brand: { id: b.id, name: b.name, logo_url: b.logo_url }, posts: [], signals: [], why: '', description: '' } });
  }, [cards]);

  // From the credits pill ("1 pitch ready to send"): open the written pitch straight away.
  useEffect(() => {
    if (!askedUnsent.current || !unsent.length) return;
    askedUnsent.current = false;
    openBrand(unsent[0]);
  }, [unsent, openBrand]);

  const afterSend = () => {
    load();
    try { window.dispatchEvent(new Event('nc-credits-changed')); } catch (_) { /* ignore */ }
  };

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const exclude = cards.map((c) => c.brand.id).join(',');
      const { data } = await api.get('/api/pr-crm/matches', { params: { size: PAGE, exclude }, timeout: 30000 });
      const known = new Set(cards.map((c) => c.brand.id));
      const fresh = normalizeCards(data?.brands).filter((c) => !known.has(c.brand.id));
      setCards((prev) => [...prev, ...fresh]);
      setHasMore(Boolean(data?.has_more) && fresh.length > 0);
    } catch (_) {
      // keep what's on screen
    } finally {
      setLoadingMore(false);
    }
  };

  const setTargeted = (brandId, on) => setCards((prev) => prev.map((c) => (
    c.brand.id === brandId ? { ...c, brand: { ...c.brand, targeted: on } } : c)));

  const onSave = async (card) => {
    const on = !card.brand.targeted;
    setSaving(card.brand.id);
    setTargeted(card.brand.id, on);
    try {
      if (on) await api.post(`/api/pr-crm/targets/${card.brand.id}`, { source: 'matches' });
      else await api.delete(`/api/pr-crm/targets/${card.brand.id}`);
    } catch (_) {
      setTargeted(card.brand.id, !on);
    } finally {
      setSaving(null);
    }
  };

  const shown = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter) || FILTERS[0];
    return cards.filter(f.test);
  }, [cards, filter]);

  const showLocalCard = Boolean(local?.card) && filter === 'all';
  const localCard = showLocalCard ? (
    <LocalCard summary={local} onOpen={() => setLocalOpen(true)} onSetCity={() => setTour(2)} onHide={hideLocal} />
  ) : null;

  return (
    <Page>
      <Top>
        <div>
          <h1>Brands picked for you</h1>
          <p>Brands working with UGC creators in your niche right now. New picks every morning.</p>
        </div>
      </Top>

      {unsent.length ? (
        <Unsent role="status">
          <span className="ic" aria-hidden="true">✉️</span>
          <div className="txt">
            <b>{unsent.length === 1 ? `Your pitch to ${unsent[0].name} is written but not sent` : `${unsent.length} pitches are written but not sent`}</b>
            <span>{unsent.length === 1 ? 'It holds one of your free pitches until it goes out. Send it, then pick your next brand.'
              : 'They hold your free pitches until they go out. Send them, then pick your next brands.'}</span>
          </div>
          <div className="acts">
            {unsent.slice(0, 3).map((b) => (
              <button key={b.id} type="button" onClick={() => openBrand(b)}>{unsent.length === 1 ? 'Send it now' : `Send to ${b.name}`}</button>
            ))}
          </div>
        </Unsent>
      ) : null}

      {/* Stays with the unsent-pitch banner: every pitch links the portfolio, so finishing it first helps that pitch too. */}
      {kitScore != null ? (
        <PortfolioStrengthCard compact score={kitScore} onStart={openPortfolioCoach}
          onDismiss={() => { try { window.localStorage.setItem(KIT_CARD_SNOOZE, String(Date.now())); } catch { /* ignore */ } setKitScore(null); }} />
      ) : null}

      <Filters role="toolbar" aria-label="Filter matches">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
        {local ? (
          <>
            <span className="sep" aria-hidden="true" />
            <button type="button" className="near" onClick={() => (local.city ? setLocalOpen(true) : setTour(2))}>
              <MapPin size={14} aria-hidden="true" />{local.city ? `Near you · ${local.city.split(',')[0]}` : 'Near you'}
            </button>
          </>
        ) : null}
      </Filters>

      {loading ? (
        <Grid aria-busy="true">{Array.from({ length: 6 }).map((_, i) => <Ghost key={i} />)}</Grid>
      ) : error ? (
        <Empty><p>{error}</p><button type="button" onClick={load}>Try again</button></Empty>
      ) : shown.length || (filter === 'paid' && gigs.length) ? (
        <Grid>
          {shown.map((c, i) => (
            <React.Fragment key={c.brand.id}>
              {showLocalCard && i === Math.min(LOCAL_SLOT, shown.length - 1) ? localCard : null}
              <MatchCard card={c} saving={saving === c.brand.id} onSave={onSave}
                unsent={unsent.some((u) => u.id === c.brand.id)}
                auto={autoMarks[String(c.brand.id)]}
                onPitch={(card, tab) => setDrawer({ card, tab })}
                onView={(card) => setSheet(card)} />
            </React.Fragment>
          ))}
          {filter === 'paid' ? gigs.map((g) => (
            <GigCard key={`gig-${g.id}`} gig={g}
              onOpen={(gig) => (gig.locked ? startProCheckout('matches_gig') : setOpenGig(gig))} />
          )) : null}
        </Grid>
      ) : (
        <Empty>
          <p>{filter === 'saved' ? 'Save brands with the bookmark to keep them here.' : 'Nothing here today. New picks land every morning.'}</p>
          {filter !== 'all' ? <button type="button" onClick={() => setFilter('all')}>See all picks</button> : null}
        </Empty>
      )}

      {openGig ? (
        <GigSheet
          gig={openGig}
          onClose={() => setOpenGig(null)}
          onApplied={(id) => setGigs((prev) => prev.map((g) => (g.id === id ? { ...g, already_applied: true } : g)))}
          onUpgrade={() => { setOpenGig(null); startProCheckout('matches_gig'); }}
        />
      ) : null}

      {!loading && !error && hasMore && filter === 'all' ? (
        <More type="button" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Show more brands'}</More>
      ) : null}

      {welcome ? (
        <WelcomeFlow data={welcome} onTrial={(source) => startProCheckout(source)} onClose={closeWelcome} />
      ) : null}

      {tour && local && !welcome ? (
        <LocalTour summary={local} startStep={tour} onClose={closeTour} onOpenSpots={() => setLocalOpen(true)} />
      ) : null}

      {localOpen ? (
        <React.Suspense fallback={null}>
          <LocalDrawer city={local?.city || ''} onClose={() => { setLocalOpen(false); loadLocal(false); }}
            onSent={afterSend} onSetCity={() => { setLocalOpen(false); setTour(2); }} />
        </React.Suspense>
      ) : null}

      {sheet ? (() => {
        // Live card, so Save toggles show at once in the sheet.
        const c = cards.find((x) => x.brand.id === sheet.brand.id) || sheet;
        const b = c.brand;
        return (
          <BrandSheet
            brand={{
              id: b.id, slug: b.slug, name: b.name, logo: b.logo_url, category: b.category,
              regions: Array.isArray(b.regions) ? b.regions : (b.regions ? String(b.regions).split(/,\s*/) : []),
              minFollowers: b.min_followers, heroProduct: b.hero_product, description: c.description,
              hasEmail: b.has_email,
            }}
            saved={Boolean(b.targeted)}
            onClose={() => setSheet(null)}
            onToggleSave={() => onSave(c)}
            onPitch={() => { setSheet(null); setDrawer({ card: c, tab: 'email' }); }}
          />
        );
      })() : null}

      {drawer ? (
        <PitchDrawer card={drawer.card} tab={drawer.tab} onTab={(tab) => setDrawer((d) => ({ ...d, tab }))}
          onClose={() => setDrawer(null)} onTargeted={(id) => setTargeted(id, true)}
          onOpenBrand={(b) => openBrand(b)} onSent={afterSend} />
      ) : null}
    </Page>
  );
}

const Page = styled.div`
  width: 100%; max-width: 1200px; margin: 0 auto; padding: 24px 24px 120px; box-sizing: border-box;
  font-family: ${t.fontSans}; color: ${t.ink};
  @media (max-width: 600px) { padding: 16px 16px 120px; }
`;
const Top = styled.div`
  display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; margin-bottom: 14px;
  h1 { margin: 0; font-size: 28px; line-height: 1.15; letter-spacing: -0.02em; }
  p { margin: 4px 0 0; color: ${t.muted}; font-size: 14px; }
  @media (max-width: 600px) { h1 { font-size: 23px; } }
`;
const Unsent = styled.div`
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-bottom: 16px; padding: 14px 16px;
  border: 1px solid #f2ddb0; background: #fff8e8; border-radius: 16px;
  .ic { font-size: 24px; }
  .txt { flex: 1 1 260px; display: flex; flex-direction: column; gap: 2px; }
  .txt b { font-size: 15px; }
  .txt span { font-size: 13px; color: ${t.inkSoft}; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; }
  .acts button {
    min-height: 44px; padding: 0 16px; border-radius: 12px; border: 0; background: ${t.ink}; color: #fff;
    font: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
  }
`;
const Filters = styled.div`
  display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 18px;
  button {
    min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid ${t.line}; background: ${t.white};
    color: ${t.ink}; font: inherit; font-size: 13px; cursor: pointer;
  }
  button[aria-pressed='true'] { background: ${t.ink}; border-color: ${t.ink}; color: #fff; font-weight: 600; }
  .sep { width: 1px; height: 22px; background: ${t.line}; align-self: center; margin: 0 2px; }
  button.near {
    display: inline-flex; align-items: center; gap: 6px; border-color: #a7dcbf; background: #f3fbf6; color: #065f46;
    font-weight: 600;
  }
`;
const Grid = styled.div`
  display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px;
`;
const Card = styled.article`
  background: ${t.white}; border: 1px solid ${t.line}; border-radius: 18px; overflow: hidden;
  display: flex; flex-direction: column; min-width: 0;
`;
const Strip = styled.div`
  position: relative; display: grid; grid-template-columns: repeat(${({ $n }) => $n}, minmax(0, 1fr)); gap: 3px;
  height: 168px; background: ${t.subtle};
`;
const Tile = styled.div`
  position: relative; overflow: hidden; background: ${({ $tone }) => $tone}; display: block;
  img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .play {
    position: absolute; top: 8px; left: 8px; width: 24px; height: 24px; border-radius: 50%;
    background: rgba(0, 0, 0, 0.45); display: flex; align-items: center; justify-content: center;
  }
  .tag {
    position: absolute; left: 6px; bottom: 6px; font-size: 11px; font-weight: 600; color: #fff;
    background: rgba(0, 0, 0, 0.55); padding: 2px 6px; border-radius: 6px;
  }
`;
const GigTop = styled.div`
  height: 120px; padding: 16px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between;
  background: #e7f6ee; color: #0b5a47;
  .kicker { font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
  .pay { font-size: 26px; font-weight: 800; letter-spacing: -0.02em; color: ${t.ink}; }
`;
const Hero = styled.div`
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  font-size: 12px; color: ${t.muted};
`;
const AutoFlag = styled.button`
  position: absolute; left: 8px; bottom: 8px; z-index: 1; display: inline-flex; align-items: center; gap: 6px;
  min-height: 32px; padding: 0 12px; border-radius: 999px; border: 0; cursor: pointer;
  background: #0f7a5f; color: #fff; font: inherit; font-size: 12px; font-weight: 700;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
`;
const SaveBtn = styled.button`
  position: absolute; top: 8px; right: 8px; width: 36px; height: 36px; border-radius: 50%; border: 0;
  background: rgba(255, 255, 255, 0.94); color: ${t.ink}; display: flex; align-items: center; justify-content: center;
  cursor: pointer; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
`;
const CardBody = styled.div`
  padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 10px; flex: 1;
`;
const LogoBox = styled.div`
  width: 38px; height: 38px; flex: none; border-radius: 10px; background: ${t.subtle}; overflow: hidden;
  display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; color: ${t.ink};
  img { width: 100%; height: 100%; object-fit: cover; }
`;
const Head = styled.div`
  display: flex; align-items: center; gap: 10px; min-width: 0;
  .txt { min-width: 0; flex: 1; }
  button.name {
    border: 0; background: none; padding: 0; margin: 0; font: inherit; color: inherit; cursor: pointer;
    max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left;
  }
  button.name:hover { text-decoration: underline; text-underline-offset: 3px; }
  button.chev {
    flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 999px;
    border: 1px solid ${t.line}; background: ${t.white}; color: ${t.muted}; cursor: pointer;
  }
  button.chev:hover { color: ${t.ink}; border-color: ${t.ink}; }
  button:focus-visible { outline: 2px solid ${t.ink}; outline-offset: 2px; }
  h2 { margin: 0; font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  span { font-size: 12px; color: ${t.muted}; }
  em.ok { font-style: normal; color: ${t.accentDeep}; font-weight: 600; }
`;
const Signals = styled.ul`
  list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px;
  li {
    display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 600;
    padding: 4px 9px; border-radius: 999px; background: ${t.subtle}; color: ${t.ink};
  }
`;
const Desc = styled.p`
  margin: 0; font-size: 13.5px; line-height: 1.45; color: ${t.inkSoft};
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
`;
const Why = styled.p`
  margin: 0; display: flex; gap: 6px; align-items: baseline; font-size: 12.5px; font-weight: 600; color: ${t.accentDeep};
  &.plain { font-weight: 400; color: ${t.inkSoft}; }
`;
const Actions = styled.div`
  display: flex; gap: 8px; margin-top: auto; flex-wrap: wrap;
  button { flex: 1 1 110px; min-height: 44px; border-radius: 12px; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
  .send { border: 0; background: ${t.ink}; color: #fff; }
  .auto { border: 1px solid #12b886; background: #eaf7f2; color: #0b5a47; }
  .inauto { flex-basis: 100%; border: 1px solid #12b886; background: #eaf7f2; color: #0b5a47; }
`;
const Ghost = styled.div`height: 380px; border-radius: 18px; background: ${t.subtle};`;
const Empty = styled.div`
  padding: 40px 16px; text-align: center; color: ${t.muted};
  button { margin-top: 10px; min-height: 44px; padding: 0 18px; border-radius: 12px; border: 1px solid ${t.line}; background: ${t.white}; cursor: pointer; }
`;
const More = styled.button`
  display: block; margin: 24px auto 0; min-height: 44px; padding: 0 22px; border-radius: 12px;
  border: 1px solid ${t.line}; background: ${t.white}; font: inherit; font-size: 14px; cursor: pointer;
`;
