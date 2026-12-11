import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { Avatar, Button, Empty, Spin, message } from 'antd';
import { ReloadOutlined, UserOutlined } from '@ant-design/icons';
import api, { getProxiedMediaUrl } from '../config/api';
import IntroReviewPanel from './IntroReviewPanel';

/**
 * Intros waiting for review from creators who are already approved (re-recorded or recorded later). New
 * creators' intros are reviewed in the approval queue, where approving the creator also approves the intro.
 * GET /api/admin/creators/intro-reviews?status=pending_review → { intros: [{ creator_id, username, kit_slug, avatar_url,
 *   first_name, last_name, email, approval_status, intro }], total } (oldest first).
 */
export default function AdminIntroReviews({ getApiConfig, onCount }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/api/admin/creators/intro-reviews?status=pending_review&limit=50', getApiConfig());
      const list = data.intros || [];
      setRows(list);
      if (onCount) onCount(list.length);
    } catch (e) {
      message.error(e.response?.data?.error || 'Failed to load intro reviews');
    } finally {
      setLoading(false);
    }
  }, [getApiConfig, onCount]);

  useEffect(() => { load(); }, [load]);

  const review = (creatorId) => async ({ decision, note }) => {
    await api.post(`/api/admin/creators/${creatorId}/intro/review`, { decision, ...(note ? { note } : {}) }, getApiConfig());
    message.success(decision === 'approve' ? 'Intro approved' : 'New take requested');
    setRows((prev) => {
      const next = prev.filter((r) => r.creator_id !== creatorId);
      if (onCount) onCount(next.length);
      return next;
    });
  };

  return (
    <Wrap>
      <Head>
        <b>{rows.length} intro{rows.length === 1 ? '' : 's'} to review</b>
        <Button size="small" icon={<ReloadOutlined />} onClick={load} />
      </Head>
      {loading && !rows.length ? <Spin /> : null}
      {!loading && !rows.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No intros waiting" /> : null}
      {rows.map((c) => (
        <Row key={c.creator_id}>
          <Who>
            <Avatar size={36} src={getProxiedMediaUrl(c.avatar_url) || undefined} icon={<UserOutlined />} />
            <div>
              <b>
                {[c.first_name, c.last_name].filter(Boolean).join(' ') || `@${c.username || c.kit_slug || 'unknown'}`}
                {c.kit_slug ? <a href={`https://newcollab.co/kit/${c.kit_slug}`} target="_blank" rel="noopener noreferrer"> /kit/{c.kit_slug}</a> : null}
              </b>
              {c.intro?.updated_at ? <small>Saved {new Date(c.intro.updated_at).toLocaleString()}</small> : null}
            </div>
          </Who>
          <IntroReviewPanel intro={c.intro} hasIntroFlag onReview={review(c.creator_id)} />
        </Row>
      ))}
    </Wrap>
  );
}

const Wrap = styled.div` max-width: 760px; `;
const Head = styled.div` display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; `;
const Row = styled.div` border: 1px solid #e5e7eb; border-radius: 12px; padding: 14px; margin-bottom: 12px; background: #fff; `;
const Who = styled.div`
  display: flex; align-items: center; gap: 10px; margin-bottom: 10px;
  b { display: block; font-size: 14px; } small { color: #6b7280; font-size: 12px; }
`;
