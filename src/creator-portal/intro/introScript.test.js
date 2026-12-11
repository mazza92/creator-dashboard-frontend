import {
  DEFAULT_TAKES, canRedo, captionSize, introStatusBadge, normalizeScript, takeCaption,
} from './introScript';

test('the three sections, front camera by default, back camera offered in section 2', () => {
  expect(DEFAULT_TAKES.map((t) => t.title)).toEqual(['Meet me', 'Show me in action', 'Let’s create together']);
  expect(DEFAULT_TAKES.map((t) => t.camera)).toEqual(['user', 'environment_ok', 'user']);
  DEFAULT_TAKES.forEach((t) => { expect(t.prompt).toBeTruthy(); expect(t.say).toBeTruthy(); expect(t.tip).toBeTruthy(); });
});

test('normalizeScript keeps the backend lines and fills gaps', () => {
  const s = normalizeScript({ takes: [{ n: 1, prompt: 'P1', say: "Hey, I'm Emilie!", camera: 'user' }, { n: 2, camera: 'weird' }] });
  expect(s[0].prompt).toBe('P1');
  expect(s[0].say).toBe("Hey, I'm Emilie!");
  expect(s[1].camera).toBe('environment_ok');
  expect(s[2]).toEqual(DEFAULT_TAKES[2]);
  expect(normalizeScript(null)).toEqual(DEFAULT_TAKES);
});

test('one redo per section', () => {
  const used = [false, true, false];
  expect(canRedo(used, 0)).toBe(true);
  expect(canRedo(used, 1)).toBe(false);
  expect(canRedo(undefined, 2)).toBe(true);
});

test('caption: transcript first, section label as fallback', () => {
  expect(takeCaption({ n: 1, transcript: ' Hi there ', caption: 'Meet me' })).toEqual({ text: 'Hi there', transcript: true });
  expect(takeCaption({ n: 2, caption: 'Show me in action' })).toEqual({ text: 'Show me in action', transcript: false });
  expect(takeCaption({ n: 3 }).text).toBe('Let’s create together');
  expect(captionSize('short')).toBeGreaterThan(captionSize('x'.repeat(120)));
});

test('portfolio badge: In review / Live / Needs a new take', () => {
  const takes = [{ n: 1, video_url: 'v' }];
  expect(introStatusBadge(null)).toBeNull();
  expect(introStatusBadge({ takes, status: 'pending_review' }).label).toBe('In review');
  expect(introStatusBadge({ takes, status: 'approved' }).label).toBe('Live');
  expect(introStatusBadge({ takes, status: 'rejected', review_note: 'too dark' }).label).toBe('Needs a new take: too dark');
  expect(introStatusBadge(null, { has_intro: true, intro_status: 'approved' }).tone).toBe('live');
});
