import { useEffect, useRef, useState } from 'react';
import { useEpisodeStore } from '../state/episodeStore';
import { getPlayhead, setPlayhead } from '../state/audioProbe';
import { formatTime } from '../shared/time';

// 常驻试听条：挂在页面顶部，切标签不卸载，因此章节标签能读到同一播放位置。
// 播放器的 src 跟随 draft.audio.url：真实音频文件会真的播，
// mock 里那条 .mp3 是「全员静音的正弦波」，仅用于演示时长与位置。

export function AudioPlayerBar(): JSX.Element | null {
  const { draft } = useEpisodeStore();
  const audio = draft.audio;
  const elementRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(getPlayhead());

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return undefined;
    const handleTime = () => {
      setPlayhead(element.currentTime);
      setPosition(element.currentTime);
    };
    element.addEventListener('timeupdate', handleTime);
    return () => {
      element.removeEventListener('timeupdate', handleTime);
    };
  }, [audio?.url]);

  useEffect(() => {
    if (!elementRef.current) return;
    // 换音频后把播放位置归零，避免旧时间串到新文件的章节里。
    setPlayhead(0);
    setPosition(0);
  }, [audio?.url]);

  if (!audio) return null;

  return (
    <div className="player-bar" data-testid="player-bar">
      <button
        type="button"
        className="player-toggle"
        data-testid="player-toggle"
        onClick={() => {
          const element = elementRef.current;
          if (!element) return;
          if (element.paused) {
            void element.play();
            setPlaying(true);
          } else {
            element.pause();
            setPlaying(false);
          }
        }}
      >
        {playing ? '暂停' : '试听'}
      </button>
      <span className="player-file" data-testid="player-file">
        {audio.file_name || '未选择音频'}
      </span>
      <span className="player-position" data-testid="player-position">
        {formatTime(position)} / {formatTime(audio.duration_seconds)}
      </span>
      <input
        type="range"
        className="player-range"
        aria-label="播放位置"
        min={0}
        max={Math.max(1, audio.duration_seconds)}
        step={1}
        value={Math.min(position, audio.duration_seconds)}
        data-testid="player-range"
        onChange={(event) => {
          const next = Number(event.target.value);
          const element = elementRef.current;
          if (element) element.currentTime = next;
          setPlayhead(next);
          setPosition(next);
        }}
      />
      <audio ref={elementRef} src={audio.url} preload="metadata" data-testid="audio-element" />
    </div>
  );
}
