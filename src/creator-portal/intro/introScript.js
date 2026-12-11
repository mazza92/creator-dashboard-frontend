/**
 * Fallback script for the intro recorder, used only when GET /api/creator/intro cannot answer
 * (the backend writes a personal script; this keeps the recorder usable offline / in previews).
 */
export const DEFAULT_TAKES = [
  {
    n: 1,
    title: 'Say hi',
    say: "Hi, I'm [your name], a UGC creator. I make short videos brands can run as ads.",
    tip: 'Face the camera, phone at eye level, light in front of you.',
    caption: 'Hi 👋',
  },
  {
    n: 2,
    title: 'Show a product',
    say: 'I show products up close, how they look, feel and work, like this one.',
    tip: 'Hold a product you own close to the camera. Good light, phone at eye level.',
    caption: 'Products, up close',
  },
  {
    n: 3,
    title: 'Your offer',
    say: 'I film unboxings and how-to videos. Rates and examples are below, send me a brief.',
    tip: 'Smile and finish the sentence before you stop.',
    caption: 'Send me a brief',
  },
];

export function normalizeScript(script) {
  const takes = script && Array.isArray(script.takes) ? script.takes : [];
  return DEFAULT_TAKES.map((d) => {
    const t = takes.find((x) => x && Number(x.n) === d.n) || {};
    return {
      n: d.n,
      title: t.title || d.title,
      say: t.say || d.say,
      tip: t.tip || d.tip,
      caption: t.caption || d.caption,
    };
  });
}
