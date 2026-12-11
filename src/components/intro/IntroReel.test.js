import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import IntroReel, { captionChunks, chunkAt, introTakes, stitchTimeline, wantsIntro } from './IntroReel';
import IntroSpot, { IntroWorkTile } from './IntroSpot';

jest.mock('../../config/api', () => ({
  __esModule: true,
  default: { get: () => Promise.resolve({ data: {} }) },
  getProxiedMediaUrl: (u) => u,
  getRuntimeApiUrl: () => '',
}));

const intro = {
  thumb_url: 'https://s/thumb.jpg',
  takes: [
    { n: 2, video_url: 'https://s/take2.mp4', poster_url: 'https://s/take2.jpg', caption: 'Show me in action', duration_ms: 10000 },
    {
      n: 1, video_url: 'https://s/take1.mp4', poster_url: 'https://s/take1.jpg', caption: 'Meet me', duration_ms: 8000,
      transcript: "Hey, I'm Emilie, a beauty creator in Paris and I film skincare every week.",
    },
    { n: 3, video_url: 'https://s/take3.mp4', poster_url: 'https://s/take3.jpg', caption: 'Let’s create together', duration_ms: 12000 },
  ],
};

// Which media elements are playing with sound right now (play/pause are not implemented in jsdom).
let audible;
let started;
let playSpy;
let pauseSpy;
beforeEach(() => {
  audible = new Set();
  started = [];
  playSpy = jest.spyOn(window.HTMLMediaElement.prototype, 'play').mockImplementation(function play() {
    started.push(this);
    if (!this.muted) audible.add(this);
    return Promise.resolve();
  });
  pauseSpy = jest.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(function pause() {
    audible.delete(this);
  });
});
afterEach(() => { playSpy.mockRestore(); pauseSpy.mockRestore(); window.history.replaceState({}, '', '/'); });

const A = () => screen.getByTestId('intro-video-a');
const B = () => screen.getByTestId('intro-video-b');
const current = () => screen.getAllByRole('button', { name: /^Play part/ }).findIndex((b) => b.getAttribute('aria-current') === 'true');
const playingNow = () => Array.from(audible);
const bars = () => screen.getAllByRole('progressbar').map((b) => Number(b.getAttribute('aria-valuenow')));
const tapAt = (x) => {
  const tap = screen.getByTestId('intro-tap');
  tap.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 533, right: 300, bottom: 533 });
  fireEvent.click(tap, { clientX: x, clientY: 200 });
};

test('introTakes sorts by take number and drops takes without video', () => {
  expect(introTakes(intro).map((t) => t.n)).toEqual([1, 2, 3]);
  expect(introTakes({ takes: [{ n: 1 }] })).toEqual([]);
  expect(introTakes(null)).toEqual([]);
});

test('stitchTimeline gives each take its start in one 30 s clip', () => {
  expect(stitchTimeline(introTakes(intro))).toEqual({ starts: [0, 8000, 18000], total: 30000 });
  expect(stitchTimeline([{}, {}]).total).toBe(20000);
});

test('captionChunks splits a transcript into even chunks of at most 7 words', () => {
  expect(captionChunks('')).toEqual([]);
  expect(captionChunks('Hello there')).toEqual(['Hello there']);
  const words = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen';
  expect(captionChunks(words)).toEqual(['one two three four five', 'six seven eight nine ten', 'eleven twelve thirteen fourteen fifteen']);
  expect(captionChunks('a b c d e f g h').map((c) => c.split(' ').length)).toEqual([4, 4]);
  captionChunks(words.repeat(3)).forEach((c) => expect(c.split(' ').length).toBeLessThanOrEqual(7));
});

test('chunkAt advances the chunks evenly over the take', () => {
  expect(chunkAt(3, 0, 9000)).toBe(0);
  expect(chunkAt(3, 2999, 9000)).toBe(0);
  expect(chunkAt(3, 3000, 9000)).toBe(1);
  expect(chunkAt(3, 8999, 9000)).toBe(2);
  expect(chunkAt(3, 20000, 9000)).toBe(2);
  expect(chunkAt(1, 5000, 9000)).toBe(0);
  expect(chunkAt(0, 5000, 9000)).toBe(0);
});

test('wantsIntro reads ?intro and #intro', () => {
  expect(wantsIntro({ search: '?intro', hash: '' })).toBe(true);
  expect(wantsIntro({ search: '?ref=pitch&intro=1', hash: '' })).toBe(true);
  expect(wantsIntro({ search: '', hash: '#intro' })).toBe(true);
  expect(wantsIntro({ search: '?introduction', hash: '#about' })).toBe(false);
  expect(wantsIntro(null)).toBe(false);
});

test('plays the takes back to back in one frame, next take preloaded, never two with sound', () => {
  render(<IntroReel intro={intro} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play intro' }));
  expect(A().getAttribute('src')).toBe('https://s/take1.mp4');
  expect(B().getAttribute('src')).toBe('https://s/take2.mp4'); // preloaded
  expect(B().preload).toBe('auto');
  expect(current()).toBe(0);
  expect(playingNow()).toEqual([A()]);
  expect(screen.getByTestId('intro-where')).toHaveTextContent('1/3 · Meet me');

  fireEvent.ended(A());
  expect(current()).toBe(1);
  expect(playingNow()).toEqual([B()]);
  expect(A().getAttribute('src')).toBe('https://s/take3.mp4'); // the finished buffer preloads take 3
  expect(screen.getByTestId('intro-where')).toHaveTextContent('2/3 · Product example');
  expect(bars()).toEqual([100, 0, 0]);

  fireEvent.ended(B());
  expect(current()).toBe(2);
  expect(playingNow()).toEqual([A()]);

  fireEvent.ended(A());
  expect(current()).toBe(-1);
  expect(playingNow()).toEqual([]);
  expect(screen.getByRole('button', { name: 'Play intro' })).toBeInTheDocument();
});

test('one progress bar per take fills as the take plays', () => {
  render(<IntroReel intro={intro} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play intro' }));
  fireEvent.ended(A());
  Object.defineProperty(B(), 'currentTime', { value: 5, configurable: true });
  fireEvent.timeUpdate(B());
  expect(bars()).toEqual([100, 50, 0]);
});

test('captions show the transcript in chunks that advance over the take, else the section label', () => {
  render(<IntroReel intro={intro} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play intro' }));
  expect(screen.getByTestId('intro-subtitle')).toHaveTextContent("Hey, I'm Emilie, a beauty creator");
  Object.defineProperty(A(), 'currentTime', { value: 7, configurable: true });
  fireEvent.timeUpdate(A());
  expect(screen.getByTestId('intro-subtitle')).toHaveTextContent('film skincare every week.');
  fireEvent.ended(A());
  expect(screen.getByTestId('intro-subtitle')).toHaveTextContent('Product example');
});

test('chapter buttons jump to a take', () => {
  render(<IntroReel intro={intro} />);
  expect(screen.getAllByRole('button', { name: /^Play part/ }).map((b) => b.textContent)).toEqual(['Meet me', 'Product example', 'Let’s create']);
  fireEvent.click(screen.getByRole('button', { name: /Play part 3/ }));
  expect(current()).toBe(2);
  expect(A().getAttribute('src')).toBe('https://s/take3.mp4');
  expect(playingNow()).toEqual([A()]);

  fireEvent.click(screen.getByRole('button', { name: /Play part 2/ }));
  expect(current()).toBe(1);
  expect(playingNow()).toEqual([B()]);
});

test('tap: middle pauses and resumes, right third next take, left third previous take', () => {
  render(<IntroReel intro={intro} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play intro' }));
  tapAt(150);
  expect(playingNow()).toEqual([]);
  expect(screen.getByRole('button', { name: 'Resume intro' })).toBeInTheDocument();
  tapAt(150);
  expect(playingNow()).toEqual([A()]);

  tapAt(280);
  expect(current()).toBe(1);
  expect(playingNow()).toEqual([B()]);
  tapAt(20);
  expect(current()).toBe(0);
  expect(playingNow()).toEqual([A()]);
});

test('sound toggle mutes and unmutes the playing take', () => {
  render(<IntroReel intro={intro} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play intro' }));
  fireEvent.click(screen.getByRole('button', { name: 'Turn sound off' }));
  expect(A().muted).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Turn sound on' }));
  expect(A().muted).toBe(false);
});

test('?intro scrolls to the intro and starts it muted with captions; one tap turns the sound on', () => {
  window.history.replaceState({}, '', '/kit/emilie?intro');
  const scroll = jest.fn();
  window.HTMLElement.prototype.scrollIntoView = scroll;
  render(<IntroSpot intro={intro} />);
  expect(scroll).toHaveBeenCalled();
  expect(started).toContain(A());
  expect(A().muted).toBe(true);
  expect(playingNow()).toEqual([]); // nothing audible yet
  expect(screen.getByTestId('intro-subtitle')).toHaveTextContent("Hey, I'm Emilie");
  fireEvent.click(screen.getByTestId('intro-tap'));
  expect(A().muted).toBe(false);
  delete window.HTMLElement.prototype.scrollIntoView;
});

test('without ?intro nothing starts by itself; the story ring opens a full-screen player with sound', () => {
  render(<IntroSpot intro={intro} />);
  expect(started).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Watch my 30s intro' }));
  const dialog = screen.getByRole('dialog');
  expect(document.body.style.overflow).toBe('hidden');
  const fsVideo = within(dialog).getByTestId('intro-video-a');
  expect(playingNow()).toEqual([fsVideo]);
  fireEvent.click(screen.getByRole('button', { name: 'Close intro' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.body.style.overflow).toBe('');
});

test('renders nothing without takes', () => {
  render(<IntroReel intro={{ takes: [] }} />);
  expect(screen.queryByTestId('intro-reel')).toBeNull();
});

test('the intro is the first Example videos tile: intro badge, Meet me poster, plays in the tile', () => {
  render(<IntroWorkTile intro={intro} />);
  const tile = screen.getByTestId('kit-video-tile');
  expect(within(tile).getByText('▶ 30s intro')).toBeInTheDocument();
  expect(tile.querySelector('img').getAttribute('src')).toBe('https://s/take1.jpg'); // eslint-disable-line testing-library/no-node-access
  fireEvent.click(screen.getByRole('button', { name: 'Play my 30-second intro' }));
  expect(within(tile).getByTestId('intro-reel')).toBeInTheDocument();
  expect(playingNow()).toEqual([within(tile).getByTestId('intro-video-a')]);
});
