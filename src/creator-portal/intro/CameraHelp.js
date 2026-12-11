import React, { useState } from 'react';
import styled from 'styled-components';
import { deviceKind } from './introMedia';

/**
 * Shown when the intro recorder cannot use the camera. Intros are recorded live only, so this screen helps the
 * creator allow the camera (steps per device), retry, or open the same page on their phone. No way around it.
 */

const TITLES = {
  denied: 'Allow camera access to record',
  mic: 'Allow your microphone to record',
  missing: 'We couldn’t find a camera',
  busy: 'Your camera is busy',
  unsupported: 'This browser can’t record video',
  insecure: 'This browser can’t record video',
};

const LEADS = {
  denied: 'Your intro is recorded live with your camera and microphone. Your phone blocked them for this page.',
  mic: 'Your camera works, but your microphone is blocked. Brands need to hear you, so turn it on and try again.',
  missing: 'No camera is connected to this device. The easiest way: open this page on your phone and record there.',
  busy: 'Another app or tab is using the camera. Close it (video calls, other camera apps), then try again.',
  unsupported: 'Open this page in Safari on iPhone or Chrome on Android or desktop, then record there.',
  insecure: 'Open this page in Safari on iPhone or Chrome on Android or desktop, then record there.',
};

const STEPS = {
  iphone: {
    label: 'iPhone',
    steps: [
      'Open the iPhone Settings app → scroll down to your browser (Chrome or Safari) → turn on BOTH Camera and Microphone.',
      'Safari only: also tap “aA” on the left of the address bar → “Website Settings” → Camera and Microphone → “Allow”.',
      'Still blocked in Safari? Settings app → Safari → Camera and Microphone → “Ask” or “Allow”.',
      'Come back here, tap “Try again”, then tap “Allow” when your phone asks.',
    ],
  },
  android: {
    label: 'Android (Chrome)',
    steps: [
      'Tap the settings icon on the left of the address bar, then “Permissions”.',
      'Turn on Camera and Microphone.',
      'Still blocked? Android Settings → Apps → Chrome → Permissions → allow Camera and Microphone.',
      'Come back here and tap “Try again”.',
    ],
  },
  desktop: {
    label: 'Computer (Chrome, Edge, Safari, Firefox)',
    steps: [
      'Click the camera or settings icon in the address bar.',
      'Choose “Allow” for Camera and Microphone for newcollab.co.',
      'On a Mac, also check System Settings → Privacy & Security → Camera for your browser.',
      'Click “Try again”. No webcam? Open this page on your phone.',
    ],
  },
};

export default function CameraHelp({ kind = 'denied', detail, onRetry, onClose, url }) {
  const [copied, setCopied] = useState(false);
  const here = url || (typeof window !== 'undefined' ? window.location.href : 'https://newcollab.co');
  const device = deviceKind();
  const order = [device, ...['iphone', 'android', 'desktop'].filter((d) => d !== device)];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(here);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* select the text instead */ }
  };

  return (
    <Wrap role="alert">
      <Head>
        <h2>{TITLES[kind] || TITLES.denied}</h2>
        {onClose ? <Close type="button" aria-label="Close" onClick={onClose}>✕</Close> : null}
      </Head>
      <Lead>{LEADS[kind] || LEADS.denied}</Lead>

      {kind !== 'unsupported' && kind !== 'insecure' && kind !== 'missing' ? (
        order.map((d, i) => (
          <Steps key={d} open={i === 0}>
            <summary>{STEPS[d].label}</summary>
            <ol>{STEPS[d].steps.map((s) => <li key={s}>{s}</li>)}</ol>
          </Steps>
        ))
      ) : null}

      <Retry type="button" onClick={onRetry}>Try again</Retry>
      {detail ? <Detail>Error code (send it to support if this keeps happening): {detail}</Detail> : null}

      <Phone>
        <b>Open this page on your phone</b>
        <span>Log in with the same account and you’ll land right here.</span>
        <LinkRow>
          <input readOnly value={here} aria-label="Link to this page" onFocus={(e) => e.target.select()} />
          <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
        </LinkRow>
      </Phone>
    </Wrap>
  );
}

const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
const Wrap = styled.div`
  position: absolute; inset: 0; overflow-y: auto; background: #0b0f17; color: #fff; font-family: ${FONT};
  padding: calc(18px + env(safe-area-inset-top, 0px)) 20px calc(24px + env(safe-area-inset-bottom, 0px));
`;
const Head = styled.div`
  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
  h2 { margin: 6px 0 0; font: 800 22px/1.2 ${FONT}; letter-spacing: -.01em; }
`;
const Close = styled.button`
  flex-shrink: 0; width: 36px; height: 36px; border-radius: 999px; border: 0; cursor: pointer;
  background: rgba(255,255,255,.1); color: #fff; font: 700 14px/1 ${FONT};
`;
const Detail = styled.p` margin: 10px 2px 0; color: rgba(255,255,255,.45); font-size: 12px; line-height: 1.4; word-break: break-word; `;
const Lead = styled.p` margin: 10px 0 18px; color: rgba(255,255,255,.8); font-size: 14.5px; line-height: 1.45; `;
const Steps = styled.details`
  border: 1px solid rgba(255,255,255,.14); border-radius: 14px; padding: 12px 14px; margin-bottom: 10px; background: rgba(255,255,255,.04);
  summary { cursor: pointer; font-weight: 700; font-size: 14.5px; }
  ol { margin: 10px 0 0; padding-left: 20px; }
  li { font-size: 13.5px; line-height: 1.45; color: rgba(255,255,255,.85); margin-bottom: 6px; }
`;
const Retry = styled.button`
  display: block; width: 100%; margin: 16px 0 0; border: 0; border-radius: 999px; padding: 16px; cursor: pointer;
  background: #fff; color: #0b0f17; font: 800 15.5px/1 ${FONT};
`;
const Phone = styled.div`
  margin-top: 22px; padding: 14px; border-radius: 16px; background: rgba(110,231,183,.08); border: 1px solid rgba(110,231,183,.3);
  b { display: block; font-size: 14.5px; } span { display: block; font-size: 13px; color: rgba(255,255,255,.75); margin: 4px 0 10px; }
`;
const LinkRow = styled.div`
  display: flex; gap: 8px;
  input {
    flex: 1; min-width: 0; border: 1px solid rgba(255,255,255,.2); background: rgba(0,0,0,.3); color: #fff; border-radius: 10px;
    padding: 10px; font: 500 13px/1.2 ${FONT};
  }
  button { border: 0; border-radius: 10px; padding: 0 14px; background: #6EE7B7; color: #064E3B; font: 800 13px/1 ${FONT}; cursor: pointer; white-space: nowrap; }
`;
