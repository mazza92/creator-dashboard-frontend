import React, { useCallback, useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import {
  Badge, Button, Drawer, Empty, Form, Input, Popconfirm, Segmented, Select, Space, Spin, Tag, Tooltip, message,
} from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import api from '../config/api';
import BrandAdmin from './BrandAdmin';
import BrandList from './BrandList';
import { CATEGORY_OPTIONS } from '../constants/brandCategories';
import { adminHeaders, adminLogout, hasAdminToken } from './adminAuth';

/**
 * Brand control room (/admin/brands): how every brand moves through
 * sources -> Atlas -> publishing -> Thanos -> replies, what needs a decision, and the full brand table.
 * Data: backend routes/brand_control.py (services/brand_control.py).
 */

const BASE = '/api/admin/brand-control';
const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'review', label: 'To review' },
  { value: 'brands', label: 'Brands' },
  { value: 'sources', label: 'Sources' },
];

const STATUS = {
  ok: { color: '#52c41a', label: 'Working' },
  warn: { color: '#faad14', label: 'Late' },
  down: { color: '#ff4d4f', label: 'Stopped' },
};
const LEVEL = {
  pitchable: { color: 'green', label: 'Pitchable' },
  directory: { color: 'gold', label: 'Directory only' },
  hidden: { color: 'red', label: 'Hidden' },
};
const KIND = {
  creator: 'Creator team', marketing: 'Marketing', pr: 'PR', person: 'Named person', generic: 'Generic (info@)',
  support: 'Support', junk: 'Junk', missing: 'No email',
};
const SOURCE = {
  meta_ads_library: 'Meta Ads (Hermes)', curated: 'Curated', awin: 'Awin', tiktok_radar: 'TikTok Radar',
  discovered: 'Discovered',
};
const PURPOSE = { send: 'Creator sends', replace: 'Better contacts', publish: 'New brands' };
const MISSING = { atlas: 'Not pitchable yet (Atlas)', logo: 'No logo', category: 'Category unclear',
  description: 'Description missing or too short' };
const CONTACT_REASON = { atlas_upgrade_support: 'Better contact found', bounce: 'Bounced, replaced' };
const label = (map, key) => map[key] || String(key || '').replace(/_/g, ' ');

export const ago = (iso, now = Date.now()) => {
  if (!iso) return 'never';
  const mins = Math.round((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
};

const num = (n) => Number(n || 0).toLocaleString('en-US');

const BrandControlRoom = () => {
  const [authed, setAuthed] = useState(() => sessionStorage.getItem('brandAdminAuth') === 'true' && hasAdminToken());
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [brandId, setBrandId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [spreadsheet, setSpreadsheet] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const cfg = { headers: adminHeaders() };
      const [o, r] = await Promise.all([api.get(`${BASE}/overview`, cfg), api.get(`${BASE}/review`, cfg)]);
      setOverview(o.data);
      setReview(r.data);
    } catch (err) {
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        sessionStorage.removeItem('brandAdminAuth');
        setAuthed(false);
      } else {
        message.error('Could not load the control room');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (authed) load(); }, [authed, load]);

  const decide = useCallback(async (id, action) => {
    try {
      await api.post(`${BASE}/brand/${id}/decide`, { action }, { headers: adminHeaders() });
      message.success(action === 'approve' ? 'Published' : action === 'reject' ? 'Hidden' : 'Override cleared');
      load();
      setRefreshKey((k) => k + 1);
    } catch {
      message.error('That did not save, try again');
    }
  }, [load]);

  const logout = () => {
    sessionStorage.removeItem('brandAdminAuth');
    adminLogout();
    setAuthed(false);
  };

  if (!authed) return <BrandAdmin onAuthenticated={() => setAuthed(true)} />;

  const toReview = review ? (review.ready?.length || 0) + (review.leads?.length || 0) : 0;

  return (
    <Page>
      <Top>
        <div>
          <h1>Brands</h1>
          <p>Every brand&apos;s path: sources → Atlas → publishing → Thanos → replies</p>
        </div>
        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>Refresh</Button>
          <Button href="/admin/ugc-supply">UGC Supply</Button>
          <Button onClick={logout}>Logout</Button>
        </Space>
      </Top>

      <TabsBar>
        <Segmented
          value={tab}
          onChange={setTab}
          options={TABS.map((t) => ({
            value: t.value,
            label: t.value === 'review' && toReview
              ? <span>{t.label} <Badge count={toReview} size="small" offset={[2, -2]} /></span>
              : t.label,
          }))}
        />
      </TabsBar>

      {tab === 'brands' && spreadsheet ? (
        <>
          <Button type="link" onClick={() => setSpreadsheet(false)} style={{ padding: 0, marginBottom: 12 }}>
            ← Back to the brand list
          </Button>
          <BrandAdmin embedded />
        </>
      ) : tab === 'brands' ? (
        <BrandList open={setBrandId} refreshKey={refreshKey} onSpreadsheet={() => setSpreadsheet(true)} />
      ) : !overview ? (
        <Center><Spin /></Center>
      ) : tab === 'overview' ? (
        <Overview data={overview} go={setTab} />
      ) : tab === 'review' ? (
        <Review data={review} open={setBrandId} decide={decide} />
      ) : (
        <Sources data={overview} />
      )}

      <BrandDrawer id={brandId} onClose={() => setBrandId(null)} decide={decide}
        onChanged={() => { setRefreshKey((k) => k + 1); load(); }} />
    </Page>
  );
};

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export const Overview = ({ data, go }) => {
  const { atlas = {}, thanos = {}, upgrades = {} } = data;
  const week = thanos.week || {};
  const levels = atlas.levels || {};
  const totalLevels = Object.values(levels).reduce((a, b) => a + b, 0) || 1;
  const contacts = Object.entries(atlas.contacts || {});
  const maxContact = Math.max(1, ...contacts.map(([, n]) => n));
  return (
    <>
      {data.alerts?.length > 0 && (
        <Alerts>
          {data.alerts.map((a) => (
            <AlertRow key={a.text} $level={a.level} onClick={() => go(a.tab)}>
              <span>{a.text}</span>
              <em>Open</em>
            </AlertRow>
          ))}
        </Alerts>
      )}

      <SectionTitle>Systems</SectionTitle>
      <Systems>
        {data.systems.map((s) => (
          <SystemCard key={s.key} onClick={() => go(s.tab)}>
            <div className="head">
              <Dot style={{ background: STATUS[s.status]?.color }} />
              <strong>{s.label}</strong>
              <small style={{ color: STATUS[s.status]?.color }}>{STATUS[s.status]?.label}</small>
            </div>
            <p>{s.detail}</p>
            {s.last_at && <small>Last run {ago(s.last_at)}</small>}
          </SystemCard>
        ))}
      </Systems>

      <SectionTitle>Funnel</SectionTitle>
      <Funnel>
        {data.funnel.map((f, i) => (
          <React.Fragment key={f.key}>
            {i > 0 && <Arrow>→</Arrow>}
            <Step>
              <b>{num(f.n)}</b>
              <span>{f.label}</span>
            </Step>
          </React.Fragment>
        ))}
      </Funnel>

      <Grid2>
        <Card>
          <h3>Atlas: may we pitch it?</h3>
          <Bar>
            {['pitchable', 'directory', 'hidden'].map((l) => (
              <Tooltip key={l} title={`${LEVEL[l].label}: ${num(levels[l])}`}>
                <i style={{ width: `${((levels[l] || 0) / totalLevels) * 100}%`, background: LEVEL_BG[l] }} />
              </Tooltip>
            ))}
          </Bar>
          <Legend>
            {['pitchable', 'directory', 'hidden'].map((l) => (
              <span key={l}><Dot style={{ background: LEVEL_BG[l] }} />{LEVEL[l].label} <b>{num(levels[l])}</b></span>
            ))}
          </Legend>
          <h4>Why brands can&apos;t be pitched</h4>
          <Rows>
            {(atlas.top_reasons || []).map((r) => (
              <li key={r.reason}><span>{r.reason}</span><b>{num(r.n)}</b></li>
            ))}
          </Rows>
          <Muted>{num(atlas.duplicates)} duplicates merged into one brand.</Muted>
        </Card>

        <Card>
          <h3>Who we email at pitchable brands</h3>
          <Rows>
            {contacts.map(([kind, n]) => (
              <li key={kind}>
                <span>{KIND[kind] || kind}</span>
                <Meter><i style={{ width: `${(n / maxContact) * 100}%` }} /></Meter>
                <b>{num(n)}</b>
              </li>
            ))}
          </Rows>
          <Muted>
            Support inboxes get a better contact automatically: {num(upgrades.upgraded)} upgraded so far,{' '}
            {num(upgrades.support_only_left)} still support only.
          </Muted>
        </Card>
      </Grid2>

      <Card>
        <h3>Thanos this week</h3>
        <Stats>
          <div><b>{num(week.pitches)}</b><span>pitches sent</span></div>
          <div><b>{num(week.creators)}</b><span>creators</span></div>
          <div><b>{num(week.brands)}</b><span>brands pitched</span></div>
          <div><b>{num(week.kit_opens)}</b><span>kit opens</span></div>
          <div><b>{num(week.replies)}</b><span>replies</span></div>
          <div><b>{num(week.interested)}</b><span>interested</span></div>
        </Stats>
        <Muted>
          {num(thanos.sent_24h)} pitches sent in the last 24 h
          {thanos.held_24h ? `, ${num(thanos.held_24h)} waiting on an inbox check` : ''}.
        </Muted>
      </Card>
    </>
  );
};

const LEVEL_BG = { pitchable: '#52c41a', directory: '#faad14', hidden: '#ff4d4f' };
const REQUEST = {
  pending: { color: 'blue', label: 'Looking it up' },
  added: { color: 'green', label: 'Added' },
  not_found: { color: 'default', label: 'Not found yet' },
};

// ---------------------------------------------------------------------------
// To review
// ---------------------------------------------------------------------------

export const Review = ({ data, open, decide }) => {
  if (!data) return <Center><Spin /></Center>;
  const { leads = [], ready = [], unsafe = [], duplicates = [] } = data;
  const requests = data.requests?.open || [];
  return (
    <>
      <SectionTitle>Brands that said yes <Count>{leads.length}</Count></SectionTitle>
      {leads.length ? (
        <List>
          {leads.map((l) => (
            <ListRow key={l.brand_id} onClick={() => open(l.brand_id)}>
              <div>
                <strong>{l.brand_name}</strong>
                <small>{l.contact_email || ''}</small>
              </div>
              <Space size={4} wrap>
                <Tag color="green">{l.stage}</Tag>
                {l.next_action === 'mazza_review' && <Tag color="orange">Your reply</Tag>}
                <small>{ago(l.last_response_at)}</small>
              </Space>
            </ListRow>
          ))}
        </List>
      ) : <Card><Empty description="No brand is waiting on you" /></Card>}

      <SectionTitle>Curated, ready to publish <Count>{ready.length}</Count></SectionTitle>
      <Muted style={{ marginTop: -6 }}>Atlas checked these: real brand, category, contact, logo and description. Nothing is published until you approve.</Muted>
      {ready.length ? (
        <Cards>
          {ready.map((b) => (
            <BrandCard key={b.id}>
              <div className="head" onClick={() => open(b.id)}>
                {b.logo_url ? <img src={b.logo_url} alt="" /> : <span className="ph">{(b.brand_name || '?')[0]}</span>}
                <div>
                  <strong>{b.brand_name}</strong>
                  <small>
                    {b.category || 'no category'}
                    {b.website ? <> · <a href={/^https?:\/\//.test(b.website) ? b.website : `https://${b.website}`} target="_blank"
                      rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{b.website.replace(/^https?:\/\//, '')} ↗</a></> : null}
                  </small>
                </div>
              </div>
              <p>{b.description}</p>
              <Space size={4} wrap>
                <Tag>{KIND[b.contact_kind] || b.contact_kind}</Tag>
                <small>{b.contact_email}</small>
              </Space>
              <Actions>
                <Button type="primary" onClick={() => decide(b.id, 'approve')}>Publish</Button>
                <Button danger onClick={() => decide(b.id, 'reject')}>Reject</Button>
              </Actions>
            </BrandCard>
          ))}
        </Cards>
      ) : <Card><Empty description="Nothing ready yet. Atlas reviews about 24 curated brands a day." /></Card>}

      <SectionTitle>Brands creators asked for <Count>{requests.length}</Count></SectionTitle>
      <Muted style={{ marginTop: -6 }}>Polly records every brand a creator asks for that we don&apos;t have. The daily brand job looks each one up and adds it, then Polly tells the creators who asked.</Muted>
      {requests.length ? (
        <List>
          {requests.map((r) => (
            <ListRow key={`${r.name}${r.status}`} onClick={() => r.brand_id && open(r.brand_id)}>
              <div>
                <strong>{r.name}</strong>
                <small>{r.asks} {Number(r.asks) === 1 ? 'creator' : 'creators'} asked · last {ago(r.last_asked)}</small>
              </div>
              <Tag color={REQUEST[r.status]?.color}>{REQUEST[r.status]?.label || r.status}</Tag>
            </ListRow>
          ))}
        </List>
      ) : <Card><Empty description="No brand requests yet" /></Card>}

      <SectionTitle>Published but hidden by Atlas <Count>{unsafe.length}</Count></SectionTitle>
      {unsafe.length ? (
        <List>
          {unsafe.map((b) => (
            <ListRow key={b.id}>
              <div onClick={() => open(b.id)}>
                <strong>{b.brand_name}</strong>
                <small>{(b.reasons || []).join(' · ')}</small>
              </div>
              <Space size={4}>
                <Button size="small" onClick={() => decide(b.id, 'approve')}>It&apos;s fine</Button>
                <Button size="small" danger onClick={() => decide(b.id, 'reject')}>Keep hidden</Button>
              </Space>
            </ListRow>
          ))}
        </List>
      ) : <Card><Empty description="None" /></Card>}

      <SectionTitle>Duplicates Atlas merged <Count>{duplicates.length}</Count></SectionTitle>
      {duplicates.length ? (
        <List>
          {duplicates.map((b) => (
            <ListRow key={b.id} onClick={() => open(b.id)}>
              <div>
                <strong>{b.brand_name}</strong>
                <small>same brand as {b.duplicate_name || `#${b.duplicate_of}`}</small>
              </div>
              <Tag color={b.status === 'published' ? 'green' : 'default'}>{b.status}</Tag>
            </ListRow>
          ))}
        </List>
      ) : <Card><Empty description="None" /></Card>}
    </>
  );
};

// ---------------------------------------------------------------------------
// Sources & budget
// ---------------------------------------------------------------------------

export const Sources = ({ data }) => {
  const { sources = {}, publishing = {}, budget = {} } = data;
  const bySource = useMemo(() => {
    const out = {};
    (sources.by_source || []).forEach((r) => {
      out[r.source] = out[r.source] || { created: 0, matched: 0, last_at: null };
      out[r.source][r.outcome] = (out[r.source][r.outcome] || 0) + Number(r.n);
      if (!out[r.source].last_at || r.last_at > out[r.source].last_at) out[r.source].last_at = r.last_at;
    });
    return Object.entries(out);
  }, [sources.by_source]);
  const publishedBySource = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const out = {};
    (publishing.published_by_day || []).forEach((r) => {
      out[r.source] = out[r.source] || { today: 0, week: 0 };
      out[r.source].week += Number(r.n);
      if (String(r.day).slice(0, 10) === today) out[r.source].today += Number(r.n);
    });
    return Object.entries(out);
  }, [publishing.published_by_day]);
  const spent = budget.spent_today || {};
  const allowance = Number(budget.allowance || 0);
  return (
    <>
      <Grid2>
        <Card>
          <h3>Brands coming in (7 days)</h3>
          {bySource.length ? (
            <Rows>
              {bySource.map(([src, r]) => (
                <li key={src}>
                  <span>{SOURCE[src] || src}<small> · last {ago(r.last_at)}</small></span>
                  <b>{num(r.created)} new · {num(r.matched)} known</b>
                </li>
              ))}
            </Rows>
          ) : <Empty description="No brand received in 7 days" />}
          <Rows>
            <li><span>Gigs found today (gig scan)</span><b>{num(sources.gigs_24h)}</b></li>
            <li><span>TikTok Radar brands today</span><b>{num(sources.radar_24h)}</b></li>
          </Rows>
          <Muted>&quot;Known&quot; means Atlas matched it to a brand we already have instead of creating a duplicate.</Muted>
        </Card>

        <Card>
          <h3>Hunter credits</h3>
          <Stats>
            <div><b>{num(budget.remaining)}</b><span>left this month</span></div>
            <div><b>{num(allowance)}</b><span>per day pace</span></div>
            <div><b>{budget.reset || '–'}</b><span>resets</span></div>
          </Stats>
          <h4>Spent today</h4>
          <Rows>
            {Object.keys(PURPOSE).map((p) => (
              <li key={p}>
                <span>{PURPOSE[p]}</span>
                <Meter><i style={{ width: `${allowance ? Math.min(100, ((spent[p] || 0) / allowance) * 100) : 0}%` }} /></Meter>
                <b>{num(spent[p])}</b>
              </li>
            ))}
          </Rows>
          <Muted>Creator sends always come first. Better contacts and new brands only use spare credits.</Muted>
        </Card>
      </Grid2>

      <Card>
        <h3>Published from each source</h3>
        {publishedBySource.length ? (
          <Rows>
            {publishedBySource.map(([src, r]) => (
              <li key={src}><span>{SOURCE[src] || src}</span><b>{num(r.today)} today · {num(r.week)} in 7 days</b></li>
            ))}
          </Rows>
        ) : <Empty description="No brand published in the last 7 days" />}
        <Muted>Meta Ads and TikTok Radar brands publish on their own once Atlas passes them. Curated waits for you in To review.</Muted>
      </Card>

      <Card>
        <h3>Publishing</h3>
        <Stats>
          {Object.entries(publishing.drafts || {}).map(([src, n]) => (
            <div key={src}><b>{num(n)}</b><span>{SOURCE[src] || src} drafts</span></div>
          ))}
        </Stats>
        <h4>Decisions so far</h4>
        <Rows>
          {(publishing.decisions || []).map((d) => (
            <li key={`${d.source}${d.mode}${d.would_publish}`}>
              <span>
                {SOURCE[d.source] || d.source} · {d.mode === 'shadow' ? 'review first' : 'automatic'}
              </span>
              <b>{num(d.n)} {d.would_publish ? 'ready' : 'waiting'}</b>
            </li>
          ))}
        </Rows>
        {publishing.waiting_reasons?.length > 0 && (
          <>
            <h4>What waiting brands miss</h4>
            <Rows>
              {publishing.waiting_reasons.map((r) => (
                <li key={r.reason}><span>{label(MISSING, r.reason)}</span><b>{num(r.n)}</b></li>
              ))}
            </Rows>
          </>
        )}
      </Card>
    </>
  );
};

// ---------------------------------------------------------------------------
// One brand
// ---------------------------------------------------------------------------

const EVENT = {
  pitch_sent: 'Pitched', portfolio_viewed: 'Opened a kit', brand_replied_interested: 'Replied: interested',
  brand_replied_question: 'Replied: question', brand_replied_rejected: 'Replied: no', pr_shipped: 'Shipped product',
  pr_received: 'Product received',
};

export const BrandDrawer = ({ id, onClose, decide, onChanged = () => {} }) => {
  const [data, setData] = useState(null);
  const fetchBrand = useCallback(() => {
    if (!id) { setData(null); return; }
    api.get(`${BASE}/brand/${id}`, { headers: adminHeaders() })
      .then((r) => setData(r.data))
      .catch(() => message.error('Could not load this brand'));
  }, [id]);
  useEffect(() => { fetchBrand(); }, [fetchBrand]);
  const act = async (action) => { await decide(id, action); fetchBrand(); };
  const setStatus = async (status) => {
    try {
      await api.patch(`/api/admin/brands/${id}`, { status }, { headers: adminHeaders() });
      message.success(status === 'published' ? 'Published' : 'Moved to drafts');
      fetchBrand();
      onChanged();
    } catch {
      message.error('That did not save, try again');
    }
  };
  const remove = async () => {
    try {
      await api.delete(`/api/admin/brands/${id}`, { headers: adminHeaders() });
      message.success('Brand deleted');
      onChanged();
      onClose();
    } catch {
      message.error('Could not delete this brand');
    }
  };
  const b = data?.brand;
  const level = data?.atlas?.level;
  return (
    <Drawer open={Boolean(id)} onClose={onClose} width={Math.min(560, window.innerWidth)}
      title={b?.brand_name || ' '}
      extra={b?.website ? (
        <a href={/^https?:\/\//.test(b.website) ? b.website : `https://${b.website}`} target="_blank" rel="noopener noreferrer">
          Open site ↗
        </a>
      ) : null}>
      {!data ? <Center><Spin /></Center> : (
        <DrawerBody>
          <Space size={4} wrap>
            {level && <Tag color={LEVEL[level]?.color}>{LEVEL[level]?.label}</Tag>}
            <Tag>{b.status}</Tag>
            <Tag>{SOURCE[b.source] || b.source}</Tag>
            {data.override?.override && <Tag color="purple">You {data.override.override}</Tag>}
          </Space>

          <BrandEditor key={`${b.id}${b.updated_at}`} brand={b} onSaved={() => { fetchBrand(); onChanged(); }} />

          <h4>Atlas</h4>
          <Rows>
            <li><span>Contact type</span><b>{KIND[data.atlas?.contact_kind] || '–'}</b></li>
            <li><span>Inbox check</span><b>{b.email_status || 'not checked'}</b></li>
            {(data.atlas?.reasons || []).map((r) => <li key={r}><span>Why not pitchable</span><b>{r}</b></li>)}
            {data.atlas?.duplicate_of && <li><span>Duplicate of</span><b>#{data.atlas.duplicate_of}</b></li>}
          </Rows>

          {data.publish && (
            <>
              <h4>Publishing</h4>
              <Rows>
                <li><span>{data.publish.mode === 'shadow' ? 'Review first' : 'Automatic'}</span>
                  <b>{data.publish.would_publish ? 'ready' : 'waiting'} · {ago(data.publish.decided_at)}</b></li>
                {(data.publish.missing || []).map((m) => <li key={m}><span>{label(MISSING, m.split(':')[0])}</span><b>{m.split(':').slice(1).join(':').trim()}</b></li>)}
              </Rows>
            </>
          )}

          <h4>Pitching</h4>
          <Stats>
            <div><b>{num(data.pitching.pitches)}</b><span>pitches</span></div>
            <div><b>{num(data.pitching.creators)}</b><span>creators</span></div>
            <div><b>{num(data.pitching.kit_opens)}</b><span>kit opens</span></div>
            <div><b>{num(data.pitching.replies)}</b><span>replies</span></div>
          </Stats>

          {data.sources?.length > 0 && (
            <>
              <h4>Where it came from</h4>
              <Rows>
                {data.sources.map((s) => (
                  <li key={`${s.source}${s.received_at}`}><span>{SOURCE[s.source] || s.source}</span>
                    <b>{s.outcome} · {ago(s.received_at)}</b></li>
                ))}
              </Rows>
            </>
          )}

          {data.contacts?.length > 0 && (
            <>
              <h4>Contact changes</h4>
              <Rows>
                {data.contacts.map((c) => (
                  <li key={c.id || `${c.old_email}${c.new_email}`}>
                    <span>{c.old_email || '–'} → {c.new_email || '–'}</span><b>{label(CONTACT_REASON, c.reason)}</b>
                  </li>
                ))}
              </Rows>
            </>
          )}

          {data.events?.length > 0 && (
            <>
              <h4>Recent activity</h4>
              <Rows>
                {data.events.map((e, i) => (
                  <li key={`${e.event_type}${e.occurred_at}${i}`}><span>{EVENT[e.event_type] || e.event_type}</span>
                    <b>{ago(e.occurred_at)}</b></li>
                ))}
              </Rows>
            </>
          )}

          <Actions>
            {b.status === 'draft' && <Button type="primary" onClick={() => act('approve')}>Publish</Button>}
            {b.status === 'published' && <Button onClick={() => setStatus('draft')}>Unpublish</Button>}
            {level !== 'hidden' && <Button danger onClick={() => act('reject')}>Hide from creators</Button>}
            {data.override?.override && <Button onClick={() => act('clear')}>Clear my decision</Button>}
            <Popconfirm title="Delete this brand for good?" onConfirm={remove} okText="Delete">
              <Button type="link" danger>Delete</Button>
            </Popconfirm>
          </Actions>
        </DrawerBody>
      )}
    </Drawer>
  );
};

// The fields that matter for UGC pitching. PR-era fields (PR form, Open PR, roundup, application method) are
// gone from the editor; the spreadsheet view still has every column.
const EDIT_FIELDS = ['name', 'website', 'category', 'description', 'hero_product', 'logo', 'contact_email',
  'instagram', 'tiktok'];

export const editPayload = (brand, values) => {
  const before = {
    name: brand.brand_name || '', website: brand.website || '', category: brand.category || '',
    description: brand.description || '', hero_product: brand.hero_product || '', logo: brand.logo_url || '',
    contact_email: brand.contact_email || '', instagram: brand.instagram_handle || '', tiktok: brand.tiktok_handle || '',
  };
  const out = {};
  EDIT_FIELDS.forEach((k) => {
    const v = typeof values[k] === 'string' ? values[k].trim() : (values[k] ?? '');
    if (v !== before[k]) out[k] = v;
  });
  return out;
};

const BrandEditor = ({ brand, onSaved }) => {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [filling, setFilling] = useState(false);
  const [dirty, setDirty] = useState(false);
  const save = async (values) => {
    const changes = editPayload(brand, values);
    if (!Object.keys(changes).length) { setDirty(false); return; }
    setSaving(true);
    try {
      const r = await api.patch(`/api/admin/brands/${brand.id}`, changes, { headers: adminHeaders() });
      const check = r.data?.email_check;
      if (check?.message) {
        if (check.status === 'valid' || check.status === 'catch-all') message.success(check.message, 5);
        else message.warning(check.message, 6);
      } else {
        message.success('Saved');
      }
      setDirty(false);
      onSaved();
    } catch {
      message.error('That did not save, try again');
    } finally {
      setSaving(false);
    }
  };
  const fill = async () => {
    setFilling(true);
    try {
      const r = await api.post(`/api/admin/brands/${brand.id}/enrich`, {}, { headers: adminHeaders() });
      if (r.data?.success === false) message.warning(r.data.error || 'Nothing found to fill in');
      else message.success('Filled in from the brand\'s website');
      onSaved();
    } catch {
      message.error('Could not fill this brand in');
    } finally {
      setFilling(false);
    }
  };
  return (
    <Editor>
      <Form
        form={form}
        layout="vertical"
        size="middle"
        onFinish={save}
        onValuesChange={() => setDirty(true)}
        initialValues={{
          name: brand.brand_name, website: brand.website, category: brand.category || undefined,
          description: brand.description, hero_product: brand.hero_product, logo: brand.logo_url,
          contact_email: brand.contact_email, instagram: brand.instagram_handle, tiktok: brand.tiktok_handle,
        }}
      >
        <h4>Basics</h4>
        <div className="two">
          <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="category" label="Category"><Select options={CATEGORY_OPTIONS} showSearch allowClear /></Form.Item>
        </div>
        <Form.Item name="website" label="Website"><Input placeholder="https://" /></Form.Item>
        <Form.Item name="description" label="Description"><Input.TextArea autoSize={{ minRows: 2, maxRows: 5 }} /></Form.Item>
        <div className="two">
          <Form.Item name="hero_product" label="Hero product"><Input /></Form.Item>
          <Form.Item name="logo" label="Logo URL">
            <Input prefix={brand.logo_url ? <img src={brand.logo_url} alt="" /> : null} />
          </Form.Item>
        </div>
        <h4>Contact</h4>
        <Form.Item name="contact_email" label="Email" extra="Checked with Hunter as soon as you save.">
          <Input placeholder="creators@brand.com" />
        </Form.Item>
        <div className="two">
          <Form.Item name="instagram" label="Instagram"><Input prefix="@" /></Form.Item>
          <Form.Item name="tiktok" label="TikTok"><Input prefix="@" /></Form.Item>
        </div>
        <Space wrap>
          <Button type="primary" htmlType="submit" loading={saving} disabled={!dirty}>Save changes</Button>
          <Button onClick={fill} loading={filling}>Fill in with AI</Button>
        </Space>
      </Form>
    </Editor>
  );
};

export default BrandControlRoom;

// ---------------------------------------------------------------------------
// Styles (same admin look as BrandAdmin: light grey page, white cards)
// ---------------------------------------------------------------------------

const Page = styled.div`
  padding: 24px;
  background: #f5f7fa;
  min-height: 100vh;
  @media (max-width: 600px) { padding: 16px; }
`;
const Top = styled.div`
  display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap;
  margin-bottom: 16px;
  h1 { margin: 0 0 4px; font-size: 28px; font-weight: 700; }
  p { margin: 0; color: #666; }
`;
const TabsBar = styled.div`
  margin-bottom: 20px; overflow-x: auto;
  .ant-segmented { background: #e9edf3; }
`;
const Center = styled.div`display: flex; justify-content: center; padding: 48px 0;`;
const SectionTitle = styled.h2`
  font-size: 15px; font-weight: 700; margin: 24px 0 10px; color: #1f1f1f; display: flex; align-items: center; gap: 8px;
`;
const Count = styled.span`
  font-size: 12px; font-weight: 600; color: #666; background: #e9edf3; border-radius: 10px; padding: 1px 8px;
`;
const Card = styled.div`
  background: #fff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.06); padding: 16px 18px;
  margin-bottom: 16px; min-width: 0;
  h3 { margin: 0 0 12px; font-size: 15px; font-weight: 700; }
  h4 { margin: 16px 0 8px; font-size: 13px; color: #666; font-weight: 600; }
`;
const Grid2 = styled.div`
  display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px;
  @media (max-width: 900px) { grid-template-columns: 1fr; gap: 0; }
`;
const Alerts = styled.div`display: flex; flex-direction: column; gap: 8px;`;
const ALERT_COLORS = { down: '#ff4d4f', warn: '#faad14', info: '#1677ff' };
const AlertRow = styled.button`
  all: unset; box-sizing: border-box; cursor: pointer; display: flex; justify-content: space-between; gap: 12px;
  background: #fff; border-radius: 8px; padding: 12px 14px; box-shadow: 0 2px 8px rgba(0,0,0,0.06);
  border-left: 4px solid ${(p) => ALERT_COLORS[p.$level] || '#1677ff'}; font-weight: 600;
  em { font-style: normal; color: #1677ff; font-weight: 500; white-space: nowrap; }
`;
const Systems = styled.div`
  display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px;
  @media (max-width: 1100px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  @media (max-width: 600px) { grid-template-columns: 1fr; }
`;
const SystemCard = styled.button`
  all: unset; box-sizing: border-box; cursor: pointer; background: #fff; border-radius: 8px; padding: 14px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.06); display: flex; flex-direction: column; gap: 6px; min-width: 0;
  .head { display: flex; align-items: center; gap: 8px; }
  .head small { margin-left: auto; font-weight: 600; }
  p { margin: 0; color: #444; font-size: 13px; line-height: 1.4; }
  > small { color: #999; font-size: 12px; }
`;
const Dot = styled.i`display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; flex: none;`;
const Funnel = styled.div`
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap; background: #fff; border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.06); padding: 14px 16px;
  @media (max-width: 600px) { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 14px; }
`;
const Step = styled.div`
  display: flex; flex-direction: column; min-width: 84px;
  @media (max-width: 600px) { min-width: 0; }
  b { font-size: 20px; } span { color: #666; font-size: 12px; }
`;
const Arrow = styled.span`
  color: #bbb; font-size: 18px;
  @media (max-width: 600px) { display: none; }
`;
const Bar = styled.div`
  display: flex; height: 10px; border-radius: 5px; overflow: hidden; background: #f0f0f0;
  i { display: block; height: 100%; }
`;
const Legend = styled.div`
  display: flex; flex-wrap: wrap; gap: 14px; margin-top: 10px; font-size: 13px; color: #444;
  b { margin-left: 4px; }
`;
const Rows = styled.ul`
  list-style: none; margin: 0; padding: 0;
  li { display: flex; align-items: center; gap: 10px; padding: 7px 0; border-bottom: 1px solid #f0f0f0; font-size: 13px; }
  li:last-child { border-bottom: 0; }
  li > span { flex: 1; min-width: 0; color: #444; overflow-wrap: anywhere; }
  li > span small { color: #999; }
  li > b { font-weight: 600; text-align: right; overflow-wrap: anywhere; }
`;
const Meter = styled.div`
  flex: 0 0 120px; height: 6px; background: #f0f0f0; border-radius: 3px; overflow: hidden;
  i { display: block; height: 100%; background: #1677ff; }
`;
const Muted = styled.p`margin: 10px 0 0; color: #888; font-size: 12px; line-height: 1.5;`;
const Stats = styled.div`
  display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 12px;
  div { display: flex; flex-direction: column; }
  b { font-size: 20px; } span { color: #666; font-size: 12px; }
`;
const List = styled.div`
  background: #fff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.06); margin-bottom: 8px;
`;
const ListRow = styled.div`
  display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 16px; cursor: pointer;
  border-bottom: 1px solid #f0f0f0; flex-wrap: wrap;
  &:last-child { border-bottom: 0; }
  > div:first-child { display: flex; flex-direction: column; min-width: 0; flex: 1 1 220px; }
  small { color: #888; overflow-wrap: anywhere; }
`;
const Cards = styled.div`
  display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px;
`;
const BrandCard = styled.div`
  background: #fff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.06); padding: 14px;
  display: flex; flex-direction: column; gap: 10px; min-width: 0;
  .head { display: flex; gap: 10px; align-items: center; cursor: pointer; }
  .head img, .head .ph { width: 40px; height: 40px; border-radius: 8px; object-fit: contain; background: #f5f5f5; flex: none; }
  .head .ph { display: flex; align-items: center; justify-content: center; font-weight: 700; color: #999; }
  .head > div { display: flex; flex-direction: column; min-width: 0; }
  .head small { color: #888; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  p { margin: 0; color: #444; font-size: 13px; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 3;
      -webkit-box-orient: vertical; overflow: hidden; }
  small { color: #888; overflow-wrap: anywhere; }
`;
const Actions = styled.div`display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px;`;
const Editor = styled.div`
  background: #fafbfc; border: 1px solid #f0f0f0; border-radius: 8px; padding: 12px 14px;
  h4 { margin: 4px 0 8px !important; }
  .ant-form-item { margin-bottom: 10px; }
  .ant-form-item-label { padding-bottom: 2px; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; }
  .ant-input-prefix img { width: 18px; height: 18px; object-fit: contain; }
  @media (max-width: 600px) { .two { grid-template-columns: 1fr; } }
`;
const DrawerBody = styled.div`
  display: flex; flex-direction: column; gap: 10px;
  p { margin: 0; color: #444; }
  h4 { margin: 12px 0 0; font-size: 13px; color: #666; font-weight: 600; }
  a { overflow-wrap: anywhere; }
`;
