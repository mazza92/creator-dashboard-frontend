import React from 'react';
import styled from 'styled-components';

/** "Your portfolio is 30% ready" + one green button. Used on the Portfolio tab and the dashboard home. */
export default function PortfolioStrengthCard({ score = 0, onStart, onDismiss, compact = false }) {
  const tone = score >= 80 ? '#0D7A5F' : score >= 50 ? '#D97706' : '#F59E0B';
  return (
    <Card $compact={compact}>
      <Text>
        <T>Your portfolio is {score}% ready</T>
        <D>
          Brands open it from every pitch. Finished portfolios get <b>~25× more brand replies</b>. Takes 2 minutes.
        </D>
        <Meter aria-hidden="true"><i style={{ width: `${Math.max(6, score)}%`, background: tone }} /></Meter>
      </Text>
      <Actions>
        <Go type="button" onClick={onStart}>Finish my portfolio</Go>
        {onDismiss ? <Later type="button" onClick={onDismiss}>Later</Later> : null}
      </Actions>
    </Card>
  );
}

const Card = styled.div`
  display: flex; align-items: center; gap: 18px; justify-content: space-between;
  background: #fff; border: 1px solid #E5E7EB; border-radius: 18px; padding: ${(p) => (p.$compact ? '14px 16px' : '18px 20px')};
  box-shadow: 0 10px 30px -20px rgba(0,0,0,.35); margin: 0 0 16px;
  @media (max-width: 640px) { flex-direction: column; align-items: stretch; gap: 12px; }
`;
const Text = styled.div` min-width: 0; flex: 1; `;
const T = styled.div` font-size: 16px; font-weight: 800; color: #111827; letter-spacing: -.01em; `;
const D = styled.div` font-size: 13px; color: #4B5563; line-height: 1.45; margin: 4px 0 10px; b { color: #0B5A47; } `;
const Meter = styled.div`
  height: 8px; border-radius: 9px; background: #E5E7EB; overflow: hidden; max-width: 420px;
  i { display: block; height: 100%; border-radius: 9px; transition: width .4s ease; }
`;
const Actions = styled.div` display: flex; flex-direction: column; align-items: stretch; gap: 4px; flex-shrink: 0; `;
const Go = styled.button`
  border: 0; cursor: pointer; background: #0D7A5F; color: #fff; font-weight: 700; font-size: 15px; font-family: inherit;
  padding: 14px 22px; border-radius: 999px; white-space: nowrap;
`;
const Later = styled.button`
  border: 0; background: none; cursor: pointer; color: #6B7280; font-size: 12px; font-family: inherit; padding: 6px;
`;
