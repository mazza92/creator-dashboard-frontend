// Free credits held by pitches that are written but not sent: they're not free to spend on a new brand, so the
// pill says what they are ("1 pitch ready to send") instead of "1 credit left" (Dec 2026 confusion).
export function heldCredits(balance) {
  if (!balance || balance.is_unlimited) return 0;
  const w = Number(balance.waiting) || 0;
  const n = Number(balance.remaining);
  return w > 0 && Number.isFinite(n) && n > 0 && n <= w ? n : 0;
}

