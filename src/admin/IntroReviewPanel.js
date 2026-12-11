import React, { useState } from 'react';
import styled from 'styled-components';
import IntroReel, { hasIntro } from '../components/intro/IntroReel';

const STATUS = {
  pending_review: { label: 'In review', color: '#92400E', bg: '#FFFBEB' },
  approved: { label: 'Approved', color: '#065F46', bg: '#ECFDF5' },
  rejected: { label: 'New take requested', color: '#B91C1C', bg: '#FEF2F2' },
};

export const NEW_TAKE_NOTES = [
  'Too dark, film facing a window.',
  'We can’t hear you, film somewhere quieter.',
  'Show your face in “Meet me”.',
];

/**
 * Admin view of a creator's 30-second introduction: the reel plus "Approve intro" / "Ask for a new take" (with a
 * note the creator sees). onReview({ decision: 'approve' | 'reject', note }) does the POST and returns a promise.
 */
export default function IntroReviewPanel({ intro, hasIntroFlag = false, onReview, compact = true }) {
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  if (!hasIntro(intro)) {
    return <Empty>{hasIntroFlag ? 'Intro saved, video not available.' : 'No intro yet.'}</Empty>;
  }
  const status = STATUS[intro.status] || null;

  const send = async (decision) => {
    if (!onReview) return;
    setBusy(decision);
    setErr('');
    try {
      await onReview({ decision, ...(decision === 'reject' ? { note: note.trim() } : {}) });
      setAsking(false);
      setNote('');
    } catch (e) {
      setErr(e?.response?.data?.error || e.message || 'Could not save the review');
    } finally {
      setBusy('');
    }
  };

  return (
    <Wrap>
      <IntroReel intro={intro} compact={compact} />
      <Side>
        {status ? <Pill style={{ color: status.color, background: status.bg }}>{status.label}</Pill> : null}
        {intro.status === 'rejected' && intro.review_note ? <Muted>Note sent: “{intro.review_note}”</Muted> : null}
        {intro.captions_status ? <Muted>Captions: {intro.captions_status}</Muted> : null}
        {onReview ? (
          <>
            <Approve type="button" disabled={!!busy || intro.status === 'approved'} onClick={() => send('approve')}>
              {busy === 'approve' ? 'Approving…' : intro.status === 'approved' ? '✓ Intro approved' : 'Approve intro'}
            </Approve>
            {!asking ? (
              <Ask type="button" disabled={!!busy} onClick={() => setAsking(true)}>Ask for a new take</Ask>
            ) : (
              <AskBox>
                <label htmlFor="intro-note">What should they change? They see this note.</label>
                <textarea id="intro-note" rows={3} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Too dark, film facing a window." />
                <Chips>
                  {NEW_TAKE_NOTES.map((n) => <button key={n} type="button" onClick={() => setNote(n)}>{n}</button>)}
                </Chips>
                <Row>
                  <Ask type="button" disabled={!!busy} onClick={() => { setAsking(false); setNote(''); }}>Cancel</Ask>
                  <Reject type="button" disabled={!!busy || !note.trim()} onClick={() => send('reject')}>
                    {busy === 'reject' ? 'Sending…' : 'Send'}
                  </Reject>
                </Row>
              </AskBox>
            )}
            {err ? <Err role="alert">{err}</Err> : null}
          </>
        ) : null}
      </Side>
    </Wrap>
  );
}

const Wrap = styled.div`
  display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap; margin: 4px 0 16px;
  > :first-child { flex: 0 0 200px; }
`;
const Side = styled.div` flex: 1; min-width: 200px; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; `;
const Pill = styled.span` border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 700; `;
const Muted = styled.div` font-size: 12.5px; color: #6b7280; `;
const Empty = styled.div` font-size: 13px; color: #6b7280; margin: 4px 0 16px; `;
const btn = `
  border-radius: 8px; padding: 8px 14px; font-size: 13.5px; font-weight: 600; cursor: pointer; font-family: inherit;
  &:disabled { opacity: .55; cursor: default; }
`;
const Approve = styled.button` ${btn} border: 0; background: #059669; color: #fff; `;
const Ask = styled.button` ${btn} border: 1px solid #d1d5db; background: #fff; color: #111827; `;
const Reject = styled.button` ${btn} border: 0; background: #dc2626; color: #fff; `;
const AskBox = styled.div`
  width: 100%; display: flex; flex-direction: column; gap: 6px;
  label { font-size: 12.5px; color: #374151; font-weight: 600; }
  textarea { width: 100%; box-sizing: border-box; border: 1px solid #d1d5db; border-radius: 8px; padding: 8px; font: 13.5px/1.4 inherit; font-family: inherit; }
`;
const Chips = styled.div`
  display: flex; flex-wrap: wrap; gap: 6px;
  button { border: 1px solid #e5e7eb; background: #f9fafb; border-radius: 999px; padding: 4px 9px; font-size: 12px; cursor: pointer; }
`;
const Row = styled.div` display: flex; gap: 8px; justify-content: flex-end; `;
const Err = styled.div` color: #b91c1c; font-size: 12.5px; `;
