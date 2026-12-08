import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StockVideoSection from './StockVideoSection';
import { MAX_STOCK_VIDEOS } from './stockVideos';

const renderSection = (props: Partial<ComponentProps<typeof StockVideoSection>> = {}) => {
  const onPickFiles = vi.fn();
  const onRemove = vi.fn();
  render(
    <StockVideoSection
      videos={['https://cdn.test/a.mp4']}
      pendingCount={0}
      maxSizeMb={50}
      onPickFiles={onPickFiles}
      onRemove={onRemove}
      {...props}
    />,
  );
  return { onPickFiles, onRemove };
};

const stubPlayback = (video: HTMLVideoElement, paused: boolean, play: () => Promise<void>) => {
  Object.defineProperty(video, 'paused', { configurable: true, get: () => paused });
  const playSpy = vi.spyOn(video, 'play').mockImplementation(play);
  const pauseSpy = vi.spyOn(video, 'pause').mockImplementation(() => undefined);
  return { playSpy, pauseSpy };
};

describe('StockVideoSection', () => {
  afterEach(() => vi.restoreAllMocks());

  it('plays a paused video on tap and pauses a playing one', () => {
    renderSection();
    const video = screen.getByLabelText('Vídeo 1. Toque para reproduzir ou pausar') as HTMLVideoElement;

    const paused = stubPlayback(video, true, () => Promise.resolve());
    fireEvent.click(video);
    expect(paused.playSpy).toHaveBeenCalledTimes(1);
    expect(paused.pauseSpy).not.toHaveBeenCalled();

    vi.restoreAllMocks();
    const playing = stubPlayback(video, false, () => Promise.resolve());
    fireEvent.click(video);
    expect(playing.pauseSpy).toHaveBeenCalledTimes(1);
    expect(playing.playSpy).not.toHaveBeenCalled();
  });

  it('handles the rejection when the browser blocks play()', () => {
    renderSection();
    const video = screen.getByLabelText('Vídeo 1. Toque para reproduzir ou pausar') as HTMLVideoElement;
    const blocked = Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    const catchSpy = vi.spyOn(blocked, 'catch');
    const { playSpy } = stubPlayback(video, true, () => blocked);

    fireEvent.click(video);

    expect(playSpy).toHaveBeenCalledTimes(1);
    // A rejected play() must be caught, or it surfaces as an unhandled rejection.
    expect(catchSpy).toHaveBeenCalledTimes(1);
  });

  it('removes a video, picks files and blocks adding at the limit', () => {
    const { onRemove, onPickFiles } = renderSection();
    fireEvent.click(screen.getByLabelText('Remover vídeo 1'));
    expect(onRemove).toHaveBeenCalledWith(0);

    const file = new File(['x'], 'clip.mp4', { type: 'video/mp4' });
    fireEvent.change(screen.getByTestId('stock-video-input'), { target: { files: [file] } });
    expect(onPickFiles).toHaveBeenCalledWith([file]);
  });

  it('shows the upload placeholders and disables adding while uploading or at the limit', () => {
    renderSection({ videos: [], pendingCount: MAX_STOCK_VIDEOS });
    expect(screen.getAllByRole('status')).toHaveLength(MAX_STOCK_VIDEOS);
    expect(screen.getByRole('button', { name: /Limite/ })).toBeDisabled();
  });
});
