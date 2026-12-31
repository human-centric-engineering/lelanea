// @vitest-environment happy-dom

/**
 * The narration's player (f-introduction t-205): what it says and does in each
 * state. The sound itself is a browser's; the element's events are sent here.
 */

import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NarrationPlayer } from '@/components/app/onboarding/narration-player';
import { announcePlay } from '@/components/app/shell/media-playback';

const FAILED = 'It could not be played.';
const audio = () => document.querySelector('audio')!;
const send = (...types: string[]) =>
  act(() => types.forEach((type) => audio().dispatchEvent(new Event(type))));
const set = (key: 'duration' | 'error' | 'currentTime', value: unknown) =>
  Object.defineProperty(audio(), key, { configurable: true, writable: true, value });
const slider = () => screen.getByRole('slider', { name: 'Position in A welcome' });
const live = () => document.querySelector('[aria-live="polite"]')!;

/** As a browser leaves it once the file is known and sound has started. */
function start() {
  set('duration', 400);
  send('play', 'loadedmetadata', 'playing');
}

beforeEach(() => {
  render(
    <NarrationPlayer
      id="welcome"
      src="/audio/a.mp3"
      seconds={336}
      title="A welcome"
      narrator="Narrated by Lelañea"
      failedText={FAILED}
    />
  );
});

describe('NarrationPlayer', () => {
  it('has downloaded nothing before play, and shows the length it was given', () => {
    expect(audio()).toHaveAttribute('preload', 'none');
    expect(screen.getByText('5:36')).toBeInTheDocument();
    expect(slider()).toBeDisabled();
  });

  it('plays and pauses, saying while it waits for sound', async () => {
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Play A welcome' }));
    expect(audio().paused).toBe(false);
    const pause = screen.getByRole('button', { name: 'Pause A welcome' });
    send('waiting');
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(pause).toHaveAttribute('aria-busy', 'true');
    send('playing');
    expect(screen.queryByText('Loading…')).toBeNull();

    await user.click(pause);
    expect(audio().paused).toBe(true);
    expect(screen.getByRole('button', { name: 'Play A welcome' })).toBeInTheDocument();
  });

  it('takes the length from the file, and seeks in it', () => {
    start();
    expect(screen.getByText('6:40')).toBeInTheDocument();
    fireEvent.change(slider(), { target: { value: '100' } });
    expect(audio().currentTime).toBe(100);
    expect(slider()).toHaveAttribute('aria-valuetext', '1:40 of 6:40');
    expect(slider().style.getPropertyValue('--played')).toBe('25%');
  });

  it('keeps the length it was given until the file gives a real one', () => {
    set('duration', Infinity);
    send('durationchange');
    expect(screen.getByText('5:36')).toBeInTheDocument();
    expect(slider()).toBeDisabled();
  });

  it('offers to play again at the end, until it is moved', () => {
    start();
    send('pause', 'ended');
    expect(screen.getByRole('button', { name: 'Play A welcome again' })).toBeInTheDocument();
    fireEvent.change(slider(), { target: { value: '10' } });
    expect(screen.getByRole('button', { name: 'Play A welcome' })).toBeInTheDocument();
  });

  it('turns the sound off and on', async () => {
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Turn the sound off' }));
    expect(audio().muted).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Turn the sound on' }));
    expect(audio().muted).toBe(false);
  });

  it('stops when something else starts, and stops others once it sounds', async () => {
    const heard = vi.fn();
    window.addEventListener('lelanea:media-play', heard);
    await userEvent.click(screen.getByRole('button', { name: 'Play A welcome' }));
    heard.mockClear();
    send('playing');
    expect(heard).toHaveBeenCalledOnce();
    expect(audio().paused).toBe(false);
    act(() => announcePlay('another'));
    expect(audio().paused).toBe(true);
    window.removeEventListener('lelanea:media-play', heard);
  });

  it('says when it fails, moves focus off the line that goes, and tries again from there', async () => {
    const said = live();
    expect(said).toHaveTextContent('');
    start();
    set('currentTime', 90);
    send('timeupdate');
    slider().focus();
    set('error', { code: 2 });
    send('error');

    expect(live()).toBe(said);
    expect(said).toHaveTextContent(FAILED);
    expect(screen.queryByRole('slider')).toBeNull();
    const play = screen.getByRole('button', { name: 'Play A welcome' });
    expect(play).toHaveFocus();

    const load = vi.spyOn(audio(), 'load').mockImplementation(() => {
      set('error', null);
      set('currentTime', 0);
    });
    const started = vi.spyOn(audio(), 'play');
    await userEvent.click(play);
    expect(load).toHaveBeenCalledOnce();
    expect(audio().currentTime).toBe(90);
    expect(started).toHaveBeenCalledOnce();
    expect(said).toHaveTextContent('');
  });

  it('leaves focus alone when a failure takes nothing from it', () => {
    screen.getByRole('button', { name: 'Play A welcome' }).focus();
    send('error');
    expect(screen.getByRole('button', { name: 'Play A welcome' })).toHaveFocus();
    act(() => (document.activeElement as HTMLElement).blur());
    send('error');
    expect(document.body).toHaveFocus();
  });
});
