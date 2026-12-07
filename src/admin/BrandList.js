import React, { useCallback, useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import {
  Button, Checkbox, Dropdown, Empty, Input, Modal, Pagination, Popconfirm, Select, Space, Spin, Tag, message,
} from 'antd';
import { DownOutlined, SearchOutlined } from '@ant-design/icons';
import api from '../config/api';
import { CATEGORY_OPTIONS } from '../constants/brandCategories';
import { adminHeaders } from './adminAuth';

/**
 * Brands tab of the control room: a short readable list instead of the 50-column spreadsheet.
 * One search, filter chips, server-side paging (backend GET /api/admin/brand-control/brands).
 * Click a brand to edit it in the side panel (BrandDrawer in BrandControlRoom).
 */

const LEVEL = {
  pitchable: { color: 'green', label: 'Pitchable' },
  directory: { color: 'gold', label: 'Directory only' },
  hidden: { color: 'red', label: 'Hidden' },
};
const KIND = {
  creator: 'Creator team', marketing: 'Marketing', pr: 'PR', person: 'Named person', generic: 'Generic',
  support: 'Support', junk: 'Junk', missing: 'No email',
};
const SOURCE = {
  meta_ads_library: 'Meta Ads', curated: 'Curated', awin: 'Awin', tiktok_radar: 'TikTok Radar', discovered: 'Discovered',
};
const MISSING = { logo: 'No logo', description: 'No description', contact: 'No contact', category: 'No category' };

const STATUS_CHIPS = [['', 'All'], ['published', 'Published'], ['draft', 'Drafts']];
const LEVEL_CHIPS = [['', 'Any'], ['pitchable', 'Pitchable'], ['directory', 'Directory only'], ['hidden', 'Hidden']];
const SORTS = [
  { value: 'newest', label: 'Newest' }, { value: 'pitched', label: 'Most pitched' },
  { value: 'replies', label: 'Most replies' }, { value: 'name', label: 'Name A–Z' },
];
const PER = 50;

export const listParams = (f, page) => {
  const out = { page, per: PER, sort: f.sort || 'newest' };
  ['q', 'status', 'level', 'source', 'missing', 'kind'].forEach((k) => { if (f[k]) out[k] = f[k]; });
  return out;
};

const BrandList = ({ open, refreshKey, onSpreadsheet }) => {
  const [filters, setFilters] = useState({ q: '', status: '', level: '', source: '', missing: '', kind: '', sort: 'newest' });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState([]);
  const [adding, setAdding] = useState(false);
  const timer = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get('/api/admin/brand-control/brands',
        { headers: adminHeaders(), params: listParams(filters, page) });
      setData(r.data);
    } catch {
      message.error('Could not load brands');
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const set = (key, value) => { setFilters((f) => ({ ...f, [key]: value })); setPage(1); setSelected([]); };
  const onSearch = (value) => {
    setSearch(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set('q', value.trim()), 300);
  };

  const bulk = async (updates, done) => {
    try {
      await api.post('/api/admin/brands/bulk-update', { ids: selected, updates }, { headers: adminHeaders() });
      message.success(done);
      setSelected([]);
      load();
    } catch {
      message.error('That did not save, try again');
    }
  };
  const bulkDelete = async () => {
    try {
      await Promise.all(selected.map((id) => api.delete(`/api/admin/brands/${id}`, { headers: adminHeaders() })));
      message.success(`${selected.length} deleted`);
      setSelected([]);
      load();
    } catch {
      message.error('Some brands were not deleted');
      load();
    }
  };

  const allOnPage = data.items.map((b) => b.id);
  const pageSelected = allOnPage.length > 0 && allOnPage.every((id) => selected.includes(id));
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <>
      <Bar>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search name, website or email"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
        <Space wrap>
          <Select value={filters.sort} onChange={(v) => set('sort', v)} options={SORTS} style={{ width: 150 }} />
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                { key: 'add', label: 'Add a brand' },
                { key: 'sheet', label: 'Spreadsheet view (fill logos, fix categories, import, export)' },
              ],
              onClick: ({ key }) => (key === 'add' ? setAdding(true) : onSpreadsheet()),
            }}
          >
            <Button>Tools <DownOutlined /></Button>
          </Dropdown>
        </Space>
      </Bar>

      <Filters>
        <Chips label="Status" value={filters.status} options={STATUS_CHIPS} onChange={(v) => set('status', v)} />
        <Chips label="Atlas" value={filters.level} options={LEVEL_CHIPS} onChange={(v) => set('level', v)} />
        <Select
          allowClear placeholder="Source" value={filters.source || undefined} style={{ minWidth: 140 }}
          onChange={(v) => set('source', v || '')}
          options={Object.entries(SOURCE).map(([value, label]) => ({ value, label }))}
        />
        <Select
          allowClear placeholder="Missing" value={filters.missing || undefined} style={{ minWidth: 150 }}
          onChange={(v) => set('missing', v || '')}
          options={Object.entries(MISSING).map(([value, label]) => ({ value, label }))}
        />
        <Select
          allowClear placeholder="Contact type" value={filters.kind || undefined} style={{ minWidth: 150 }}
          onChange={(v) => set('kind', v || '')}
          options={Object.entries(KIND).map(([value, label]) => ({ value, label }))}
        />
      </Filters>

      {selected.length > 0 && (
        <BulkBar>
          <strong>{selected.length} selected</strong>
          <Space wrap>
            <Button size="small" type="primary" onClick={() => bulk({ status: 'published' }, 'Published')}>Publish</Button>
            <Button size="small" onClick={() => bulk({ status: 'draft' }, 'Moved to drafts')}>Unpublish</Button>
            <Select
              size="small" placeholder="Set category" style={{ width: 150 }} value={null}
              options={CATEGORY_OPTIONS} onChange={(v) => bulk({ category: v }, `Category set to ${v}`)}
            />
            <Popconfirm title={`Delete ${selected.length} brands?`} onConfirm={bulkDelete} okText="Delete">
              <Button size="small" danger>Delete</Button>
            </Popconfirm>
            <Button size="small" type="link" onClick={() => setSelected([])}>Clear</Button>
          </Space>
        </BulkBar>
      )}

      <ListCard>
        <Head>
          <Checkbox
            checked={pageSelected}
            onChange={() => setSelected((s) => (pageSelected
              ? s.filter((id) => !allOnPage.includes(id)) : [...new Set([...s, ...allOnPage])]))}
          />
          <span>{loading ? 'Loading…' : `${data.total.toLocaleString('en-US')} brands`}</span>
        </Head>
        {loading && !data.items.length ? <Center><Spin /></Center> : !data.items.length ? (
          <Empty description="No brand matches these filters" style={{ padding: 32 }} />
        ) : data.items.map((b) => (
          <Row key={b.id}>
            <Checkbox checked={selected.includes(b.id)} onChange={() => toggle(b.id)} />
            <Main onClick={() => open(b.id)}>
              <Who>
                {b.logo_url && !String(b.logo_url).includes('google.com/s2/favicons')
                  ? <img src={b.logo_url} alt="" /> : <span className="ph">{(b.brand_name || '?')[0]}</span>}
                <div>
                  <strong>{b.brand_name}</strong>
                  {b.website ? (
                    <SiteLink href={/^https?:\/\//.test(b.website) ? b.website : `https://${b.website}`} target="_blank"
                      rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Open the brand's site in a new tab">
                      {b.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')} ↗
                    </SiteLink>
                  ) : <small>no website</small>}
                </div>
              </Who>
              <Cell className="atlas">
                {b.level ? <Tag color={LEVEL[b.level]?.color}>{LEVEL[b.level]?.label}</Tag> : <Tag>Not scored</Tag>}
                {b.reasons?.[0] && <small>{b.reasons[0]}</small>}
              </Cell>
              <Cell className="contact">
                <span>{b.contact_email || '–'}</span>
                {b.contact_kind && <small>{KIND[b.contact_kind] || b.contact_kind}</small>}
              </Cell>
              <Cell className="meta">
                <span>{SOURCE[b.source] || b.source || '–'}</span>
                <small>{b.status}{b.category ? ` · ${b.category}` : ''}</small>
              </Cell>
              <Cell className="perf">
                <span>{b.pitches} pitches</span>
                <small>{b.replies} {b.replies === 1 ? 'reply' : 'replies'}</small>
              </Cell>
              <Cell className="missing">
                {(b.missing || []).map((m) => <Tag key={m} color="orange">{MISSING[m]}</Tag>)}
              </Cell>
            </Main>
          </Row>
        ))}
      </ListCard>

      {data.total > PER && (
        <Pager>
          <Pagination current={page} pageSize={PER} total={data.total} showSizeChanger={false}
            onChange={(p) => { setPage(p); window.scrollTo(0, 0); }} />
        </Pager>
      )}

      <AddBrand open={adding} onClose={() => setAdding(false)}
        onCreated={(id) => { setAdding(false); load(); open(id); }} />
    </>
  );
};

const Chips = ({ label, value, options, onChange }) => (
  <ChipGroup>
    <span>{label}</span>
    {options.map(([v, l]) => (
      <button key={v || 'all'} type="button" className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
    ))}
  </ChipGroup>
);

const AddBrand = ({ open, onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const r = await api.post('/api/admin/brands', { name: name.trim(), website: website.trim(), status: 'draft' },
        { headers: adminHeaders() });
      setName(''); setWebsite('');
      onCreated(r.data?.brand?.id);
    } catch {
      message.error('Could not create the brand');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onCancel={onClose} title="Add a brand" okText="Create draft" onOk={create} confirmLoading={busy}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Input placeholder="Brand name" value={name} onChange={(e) => setName(e.target.value)} />
        <Input placeholder="Website (https://…)" value={website} onChange={(e) => setWebsite(e.target.value)} />
        <small style={{ color: '#888' }}>It starts as a draft. Atlas scores it within the hour; fill in the rest in the side panel.</small>
      </Space>
    </Modal>
  );
};

export default BrandList;

const Bar = styled.div`
  display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-bottom: 12px;
  .ant-input-affix-wrapper { max-width: 420px; flex: 1 1 260px; }
`;
const Filters = styled.div`display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: center; margin-bottom: 12px;`;
const ChipGroup = styled.div`
  display: flex; align-items: center; gap: 4px; flex-wrap: wrap;
  > span { color: #888; font-size: 12px; margin-right: 4px; }
  button { all: unset; cursor: pointer; font-size: 13px; padding: 3px 10px; border-radius: 14px; background: #fff;
    border: 1px solid #e3e7ee; color: #444; }
  button.on { background: #1677ff; border-color: #1677ff; color: #fff; }
`;
const BulkBar = styled.div`
  display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
  background: #e6f4ff; border: 1px solid #91caff; border-radius: 8px; padding: 8px 12px; margin-bottom: 12px;
`;
const ListCard = styled.div`background: #fff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.06);`;
const Head = styled.div`
  display: flex; gap: 12px; align-items: center; padding: 10px 16px; border-bottom: 1px solid #f0f0f0;
  color: #666; font-size: 13px;
`;
const Center = styled.div`display: flex; justify-content: center; padding: 40px 0;`;
const SiteLink = styled.a`
  display: inline-block; font-size: 12px; color: #2563eb; text-decoration: none;
  &:hover { text-decoration: underline; }
`;
const Row = styled.div`
  display: flex; gap: 12px; align-items: flex-start; padding: 12px 16px; border-bottom: 1px solid #f0f0f0;
  &:last-child { border-bottom: 0; }
  &:hover { background: #fafcff; }
  > .ant-checkbox-wrapper { margin-top: 10px; }
`;
const Main = styled.div`
  flex: 1; min-width: 0; cursor: pointer; display: grid; gap: 6px 16px; align-items: center;
  grid-template-columns: minmax(180px, 2fr) minmax(150px, 1.5fr) minmax(170px, 1.6fr) minmax(110px, 1fr) 90px minmax(120px, 1.2fr);
  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    .missing { grid-column: 1 / -1; }
  }
  @media (max-width: 600px) {
    grid-template-columns: minmax(0, 1fr);
    .perf { display: none; }
  }
`;
const Who = styled.div`
  display: flex; gap: 10px; align-items: center; min-width: 0;
  img, .ph { width: 36px; height: 36px; border-radius: 8px; object-fit: contain; background: #f5f5f5; flex: none; }
  .ph { display: flex; align-items: center; justify-content: center; font-weight: 700; color: #999; }
  > div { display: flex; flex-direction: column; min-width: 0; }
  strong, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { color: #888; }
`;
const Cell = styled.div`
  display: flex; flex-direction: column; min-width: 0; font-size: 13px; color: #333;
  > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { color: #888; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  &.atlas { align-items: flex-start; }
  &.missing { flex-direction: row; flex-wrap: wrap; gap: 4px; }
  &.missing .ant-tag { margin: 0; }
`;
const Pager = styled.div`display: flex; justify-content: center; margin: 16px 0;`;
