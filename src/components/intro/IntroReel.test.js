import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import IntroReel, { introTakes, stitchTimeline } from './IntroReel';

const intro = {
  thumb_url: 'https://s/thumb.jpg',
  takes: [
    { n: 2, video_url: 'https://s/take2.mp4', poster_url: 'https://s/take2.jpg', caption: 'Show me in action', duration_ms: 10000 },
    { n: 1, video_url: 'https://s/take1.mp4', poster_url: 'https://s/take1.jpg', caption: 'Meet me', duration_ms: 8000, transcript: "Hey, I'm Emilie, a beauty creator in Paris." },
    { n: 3, video_url: 'https://s/take3.mp4', poster_url: 'https://s/take3.jpg', caption: 'Let’s create together', duration_ms: 12000 },
  ],
};

// Which media elements are playing with sound right now (play/pause are not implemented in jsdom).
let audible;
let playSpy;
let pauseSpy;
beforeEach(() => {
  audible = new Set();
  playSpy = jest.spyOn(window.HTMLMediaElement.prototype, 'play').mockImplementation(function play() {
    if (!this.muted) audible.add(this);
    return Promise.resolve();
  });
  pauseSpy = jest.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(function pause() {
    audible.delete(this);
  });
});
afterEach(() => { playSpy.mockRestore(); pauseSpy.mockRestore(); });

const A = () => screen.getByTestId('intro-video-a');
const B = () => screen.getByTestId('intro-video-b');
const current = () => screen.getAllByRole('button', { name: /^Play from part/ }).findIndex((b) => b.getAttribute('aria-current') === 'true');
const playingNow = () => Array.from(audible);

test('introTakes sorts by take number and drops takes without video', () => {
  expect(introTakes(intro).map((t) => t.n)).toEqual([1, 2, 3]);
  expect(introTakes({ takes: [{ n: 1 }] })).toEqual([]);
  expect(introTakes(null)).toEqual([]);
});

test('stitchTimeline gives each take its start in one 30 s clip', () => {
  expect(stitchTimeline(introTakes(intro))).toEqual({ starts: [0, 8000, 18000], total: 30000 });
  expect(stitchTimeline([{}, {}]).total).toBe(20000);
});

test('plays the takes back to back, next take preloaded, never two with sound', () => {
  render(<IntroReel intro={intro} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play intro' }));
  expect(A().getAttribute('src')).toBe('https://s/take1.mp4');
  expect(B().getAttribute('src')).toBe('https://s/take2.mp4'); // preloaded
  expect(B().preload).toBe('auto');
  expect(current()).toBe(0);
  expect(playingNow()).toEqual([A()]);

  fireEvent.ended(A());
  expect(current()).toBe(1);
  expect(playingNow()).toEqual([B()]);
  expect(A().getAttribute('src')).toBe('https://s/take3.mp4'); // the finished buffer preloads take 3

  fireEvent.ended(B());
  expect(current()).toBe(2);
  expect(playingNow()).toEqual([A()]);

  fireEvent.ended(A());
  expect(current()).toBe(-1);
  expect(playingNow()).toEqual([]);
  expect(screen.getByRole('button', { name: 'Play intro' })).toBeInTheDocument();
});

test('one progress bar runs across the whole intro', () => {
  render(<IntroReel intro={intro} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play intro' }));
  fireEvent.ended(A());
  Object.defineProperty(B(), 'currentTime', { value: 5, configurable: true });
  fireEvent.timeUpdate(B());
  expect(screen.getAllByRole('progressbar')).toHaveLength(1);
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(String(Math.round(((8000 + 5000) / 30000) * 100)));
});

test('shows the transcript as a subtitle, else the section label', () => {
  render(<IntroReel intro={intro} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play intro' }));
  expect(screen.getByTestId('intro-subtitle')).toHaveTextContent("Hey, I'm Emilie, a beauty creator in Paris.");
  fireEvent.ended(A());
  expect(screen.getByTestId('intro-subtitle')).toHaveTextContent('Show me in action');
});

test('tapping a panel jumps there; tapping the playing panel pauses it', () => {
  render(<IntroReel intro={intro} />);
  fireEvent.click(screen.getByRole('button', { name: /Play from part 3/ }));
  expect(current()).toBe(2);
  expect(A().getAttribute('src')).toBe('https://s/take3.mp4');
  expect(playingNow()).toEqual([A()]);

  fireEvent.click(screen.getByRole('button', { name: /Play from part 2/ }));
  expect(current()).toBe(1);
  expect(playingNow()).toEqual([B()]);

  fireEvent.click(screen.getByRole('button', { name: /Play from part 2/ }));
  expect(playingNow()).toEqual([]);
  expect(screen.getByRole('button', { name: 'Resume intro' })).toBeInTheDocument();
});

test('renders nothing without takes', () => {
  render(<IntroReel intro={{ takes: [] }} />);
  expect(screen.queryByTestId('intro-reel')).toBeNull();
});
