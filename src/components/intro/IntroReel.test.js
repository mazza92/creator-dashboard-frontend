import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import IntroReel, { introTakes } from './IntroReel';

const intro = {
  thumb_url: 'https://s/thumb.jpg',
  takes: [
    { n: 2, video_url: 'https://s/take2.mp4', poster_url: 'https://s/take2.jpg', caption: 'Textures, up close' },
    { n: 1, video_url: 'https://s/take1.mp4', poster_url: 'https://s/take1.jpg', caption: "Hi, I'm Emilie" },
    { n: 3, video_url: 'https://s/take3.mp4', poster_url: 'https://s/take3.jpg', caption: 'From $150' },
  ],
};

let playSpy;
let pauseSpy;
beforeEach(() => {
  playSpy = jest.spyOn(window.HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  pauseSpy = jest.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});
afterEach(() => { playSpy.mockRestore(); pauseSpy.mockRestore(); });

const video = () => screen.getByTestId('intro-video');
const current = () => screen.getAllByRole('button', { name: /^Play take/ }).findIndex((b) => b.getAttribute('aria-current') === 'true');

test('introTakes sorts by take number and drops takes without video', () => {
  expect(introTakes(intro).map((t) => t.n)).toEqual([1, 2, 3]);
  expect(introTakes({ takes: [{ n: 1 }] })).toEqual([]);
  expect(introTakes(null)).toEqual([]);
});

test('plays the three takes one after another with a single video element', () => {
  render(<IntroReel intro={intro} />);
  expect(screen.getAllByTestId('intro-video')).toHaveLength(1);
  expect(current()).toBe(-1);

  fireEvent.click(screen.getByRole('button', { name: 'Play intro' }));
  expect(video().getAttribute('src')).toBe('https://s/take1.mp4');
  expect(video().muted).toBe(false);
  expect(current()).toBe(0);
  expect(playSpy).toHaveBeenCalledTimes(1);

  fireEvent.ended(video());
  expect(video().getAttribute('src')).toBe('https://s/take2.mp4');
  expect(current()).toBe(1);

  fireEvent.ended(video());
  expect(video().getAttribute('src')).toBe('https://s/take3.mp4');
  expect(current()).toBe(2);
  expect(playSpy).toHaveBeenCalledTimes(3);

  fireEvent.ended(video());
  expect(current()).toBe(-1);
  expect(screen.getByRole('button', { name: 'Play intro' })).toBeInTheDocument();
  expect(screen.getAllByTestId('intro-video')).toHaveLength(1);
});

test('tapping a panel jumps to that take; tapping the playing panel pauses it', () => {
  render(<IntroReel intro={intro} />);
  fireEvent.click(screen.getByRole('button', { name: /Play take 3/ }));
  expect(video().getAttribute('src')).toBe('https://s/take3.mp4');
  expect(current()).toBe(2);

  fireEvent.click(screen.getByRole('button', { name: /Play take 2/ }));
  expect(video().getAttribute('src')).toBe('https://s/take2.mp4');
  expect(current()).toBe(1);

  const pausesBefore = pauseSpy.mock.calls.length;
  fireEvent.click(screen.getByRole('button', { name: /Play take 2/ }));
  expect(pauseSpy.mock.calls.length).toBe(pausesBefore + 1);
  expect(screen.getByRole('button', { name: 'Resume intro' })).toBeInTheDocument();
});

test('renders nothing without takes', () => {
  render(<IntroReel intro={{ takes: [] }} />);
  expect(screen.queryByTestId('intro-reel')).toBeNull();
});
