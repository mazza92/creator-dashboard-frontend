/**
 * The three sections of the 30-second creator introduction (v1b). The backend writes a personal version
 * (name / niches / city); these defaults keep the recorder usable when GET /api/creator/intro cannot answer.
 * Take shape: { n, title, prompt, say (example line), tip, caption (= section title), camera }.
 */

export const INTRO_NAME = 'Your 30-second creator introduction';
export const INTRO_SUB = 'Let brands meet you, see your style and imagine working with you.';

export const SECTION_TITLES = { 1: 'Meet me', 2: 'Product example', 3: 'Let’s create together' };

/** Older intros and scripts stored take 2 as "Show me in action": show the current name instead. */
const RENAMED = { 'show me in action': 'Product example' };
export function sectionLabel(text) {
  const t = String(text || '').trim();
  return RENAMED[t.toLowerCase()] || t;
}

export const DEFAULT_TAKES = [
  {
    n: 1,
    title: 'Meet me',
    prompt: 'Tell brands your name, location and what you create.',
    say: "Hey, I'm [your name]! I'm a [beauty and lifestyle] creator based in [your city]. I love sharing products and experiences with my community.",
    tip: 'Selfie, phone at eye level, good light.',
    caption: 'Meet me',
    camera: 'user',
  },
  {
    n: 2,
    title: 'Product example',
    prompt: 'Grab any product near you and show it the way you would to your audience.',
    say: "Here's how I'd introduce a product to my audience.",
    tip: 'Skincare, coffee, makeup, a snack: anything works. Keep it natural, not an ad.',
    caption: 'Product example',
    camera: 'environment_ok',
  },
  {
    n: 3,
    title: 'Let’s create together',
    prompt: 'Tell brands you’d love to work with them.',
    say: "I love creating authentic, engaging content for brands. I'd love to hear what we could create together!",
    tip: 'Back to selfie. Smile, you’re done after this one.',
    caption: 'Let’s create together',
    camera: 'user',
  },
];

export function normalizeScript(script) {
  const takes = script && Array.isArray(script.takes) ? script.takes : [];
  return DEFAULT_TAKES.map((d) => {
    const t = takes.find((x) => x && Number(x.n) === d.n) || {};
    return {
      n: d.n,
      title: sectionLabel(t.title) || d.title,
      prompt: t.prompt || d.prompt,
      say: t.say || d.say,
      tip: t.tip || d.tip,
      caption: sectionLabel(t.caption || t.title) || d.caption,
      camera: t.camera === 'environment_ok' || t.camera === 'user' ? t.camera : d.camera,
    };
  });
}

/** Subtitle for a take: its transcript once captions are done, else the section label. */
export function takeCaption(take) {
  const text = String((take && take.transcript) || '').trim();
  if (text) return { text, transcript: true };
  const n = Number(take && take.n);
  return { text: sectionLabel(take && take.caption) || SECTION_TITLES[n] || '', transcript: false };
}

/** Smaller subtitle text for longer transcripts so it fits in two lines. */
export function captionSize(text) {
  const len = String(text || '').length;
  if (len > 110) return 11;
  if (len > 70) return 12.5;
  if (len > 40) return 14;
  return 15;
}

/** "One redo per section": a redo is allowed only while it has not been used. */
export function canRedo(redoUsed, i) {
  return !(Array.isArray(redoUsed) && redoUsed[i]);
}

/** Badge for the creator's own Portfolio tab. */
export function introStatusBadge(intro, settings = {}) {
  const status = (intro && intro.status) || settings.intro_status || '';
  const has = !!((intro && Array.isArray(intro.takes) && intro.takes.length) || settings.has_intro);
  if (!has) return null;
  if (status === 'approved') return { tone: 'live', label: 'Live' };
  if (status === 'rejected') {
    const note = String((intro && intro.review_note) || settings.intro_review_note || '').trim();
    return { tone: 'redo', label: note ? `Needs a new take: ${note}` : 'Needs a new take' };
  }
  return { tone: 'review', label: 'In review' };
}
