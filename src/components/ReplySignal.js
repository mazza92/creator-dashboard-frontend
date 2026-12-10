import React from 'react';
import styled from 'styled-components';

export function replyTier(brand) {
  const sig = brand?.reply_signal || brand?.replySignal;
  return sig && sig.tier ? sig.tier : null;
}

// Brand-card signal shown to creators. Never about replies: a brand with recent creator activity reads as
// "Active with creators"; anything else shows nothing.
export function ReplySignalChip({ signal, compact = false }) {
  if (!signal || !signal.tier || signal.tier === 'cold') return null;
  return (
    <Chip>
      <span aria-hidden="true">🤝</span>
      {compact ? 'Works with creators' : 'Active with creators recently'}
    </Chip>
  );
}

const Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
  background: #E7F6EC;
  color: #166534;
  border: 1px solid #BFE5CB;
`;
