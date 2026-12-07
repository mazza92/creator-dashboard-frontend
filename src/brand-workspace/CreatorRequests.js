// Creators a brand reached from a portfolio's "Get in touch": a "sent" banner right after the confirm link
// (?request=sent) and the list of who they contacted, so the request doesn't vanish once it's sent.
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { CheckCircle2, Gift, Megaphone, X } from 'lucide-react';
import { Banner, Pane } from './ui';
import { scan as t } from '../app/brands/scan/theme';
import { getCreatorRequests } from './workspaceApi';

function ago(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return '';
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return m <= 1 ? 'just now' : `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export default function CreatorRequests({ email }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  const [justSent, setJustSent] = useState(() => new URLSearchParams(location.search).get('request') === 'sent');

  useEffect(() => {
    let live = true;
    getCreatorRequests().then((r) => { if (live) setRows(r || []); }).catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, []);

  if (!rows || (!rows.length && !justSent)) return null;
  const last = rows[0];

  return (
    <Pane style={{ paddingBottom: 0 }}>
      {justSent && (
        <Banner $tone="ok" role="status">
          <CheckCircle2 size={16} />
          <span style={{ flex: 1 }}>
            <b>Request sent{last ? ` to @${last.username}` : ''}.</b> They reply straight to {email || 'your inbox'}, usually within a few days.
            <More type="button" onClick={() => navigate('/brand/workspace/roster')}>
              <Megaphone size={14} /> Reach more creators like {last ? (last.first_name || `@${last.username}`) : 'them'}: start a free campaign →
            </More>
          </span>
          <Close type="button" aria-label="Dismiss" onClick={() => setJustSent(false)}><X size={14} /></Close>
        </Banner>
      )}
      {rows.length > 0 && (
        <Box>
          <h3>Your creator requests</h3>
          <ul>
            {rows.slice(0, 5).map((r) => (
              <li key={r.id}>
                <span className="ic"><Gift size={14} /></span>
                <span className="who">
                  <a href={`/kit/${r.username}`} target="_blank" rel="noreferrer">@{r.username}</a>
                  <small>{r.collab_type === 'paid' ? 'Paid UGC' : 'Gifted PR box'} · sent {ago(r.delivered_at || r.created_at)}</small>
                </span>
                <span className="st">Awaiting reply</span>
              </li>
            ))}
          </ul>
          <p>Replies land in your email inbox ({email}).</p>
        </Box>
      )}
    </Pane>
  );
}

const More = styled.button`
  display: inline-flex; align-items: center; gap: 6px; margin-top: 6px; padding: 0; border: 0; background: none;
  color: ${t.ink}; font: inherit; font-weight: 600; cursor: pointer; text-align: left;
  svg { color: ${t.ink} !important; margin: 0 !important; }
`;
const Close = styled.button`
  border: 0; background: none; cursor: pointer; padding: 2px; color: ${t.muted};
  svg { color: ${t.muted} !important; margin: 0 !important; }
`;
const Box = styled.section`
  border: 1px solid ${t.line || '#e5e7eb'}; border-radius: 14px; padding: 14px 16px; margin-bottom: 24px; background: #fff;
  h3 { margin: 0 0 8px; font-size: 14px; font-weight: 700; color: ${t.ink}; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid #f1f1f1; }
  li:first-child { border-top: 0; }
  .ic { width: 28px; height: 28px; border-radius: 50%; background: #f4f4f5; display: grid; place-items: center; flex: 0 0 auto; color: ${t.ink2}; }
  .who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .who a { color: ${t.ink}; font-weight: 600; font-size: 14px; text-decoration: none; overflow: hidden; text-overflow: ellipsis; }
  .who small { color: ${t.muted}; font-size: 12px; }
  .st { font-size: 12px; font-weight: 600; color: #b45309; background: #fff8eb; border-radius: 999px; padding: 3px 9px; white-space: nowrap; }
  p { margin: 8px 0 0; font-size: 12px; color: ${t.muted}; }
`;
