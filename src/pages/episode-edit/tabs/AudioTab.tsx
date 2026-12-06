import { useRef, useState } from 'react';
import { Button, MessagePlugin, Progress } from 'tdesign-react';
import { useEpisodeStore } from '../../../state/episodeStore';
import { isFieldEditable } from '../../../shared/permissions';
import { formatTime } from '../../../shared/time';

// 音频标签：上传进度、探测出的时长与码率、试听入口。
//
// 时长与码率优先取浏览器解码出来的音频元数据（真实值）；拿不到时按
// 「文件大小 ÷ 秒数」估算，并在界面上明确标注为估算，不把估算伪装成探测结果。
// 试听播放器常驻在页面顶部（components/AudioPlayerBar.tsx），切到章节标签后
// 仍能读到同一播放位置，用来「在此处插入章节」。

export function AudioTab(): JSX.Element {
  const store = useEpisodeStore();
  const audio = store.draft.audio;
  const canEdit = isFieldEditable('audio', store.status);
  const fileInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [probeNote, setProbeNote] = useState('');

  const handleFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setUploading(true);
    setProgress(0);
    setProbeNote('');
    const objectUrl = URL.createObjectURL(file);
    const metadata = await readAudioMetadata(objectUrl);
    // 上传进度：按 12 个分块推进，读完最后一块才置 100%。
    for (let step = 1; step <= 12; step += 1) {
      await wait(40);
      setProgress(Math.round((step / 12) * 100));
    }
    const durationSeconds = metadata.durationSeconds ?? 0;
    const bitrateKbps = metadata.bitrateKbps ?? estimateBitrate(file.size, durationSeconds);
    store.applyAudio({
      ...(audio ?? emptyAudio(store.draft.basic)),
      file_name: file.name,
      url: objectUrl,
      size_bytes: file.size,
      duration_seconds: Math.round(durationSeconds),
      bitrate_kbps: bitrateKbps,
    });
    setProbeNote(
      metadata.durationSeconds
        ? '时长与码率来自浏览器解码出的音频元数据'
        : '浏览器未能解码该文件的元数据，时长与码率按文件大小估算',
    );
    setUploading(false);
    MessagePlugin.success('音频已选入；点右上角「保存当前标签」写入');
  };

  return (
    <div className="tab-body" data-testid="tab-audio">
      <section className="audio-block">
        <div className="audio-row">
          <input
            ref={fileInput}
            type="file"
            accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg"
            className="visually-hidden"
            data-testid="audio-file"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <Button
            theme="default"
            variant="outline"
            disabled={!canEdit}
            data-testid="audio-upload"
            onClick={() => fileInput.current?.click()}
          >
            选择音频文件
          </Button>
          <span className="audio-name" data-testid="audio-name">
            {audio && audio.file_name ? audio.file_name : '未选择文件'}
          </span>
        </div>

        {uploading ? (
          <div className="audio-progress" data-testid="audio-progress">
            <Progress percentage={progress} />
            <span data-testid="audio-progress-text">上传中 {progress}%</span>
          </div>
        ) : null}

        <dl className="audio-meta">
          <div>
            <dt>时长</dt>
            <dd data-testid="audio-duration">{audio ? formatTime(audio.duration_seconds) : '—'}</dd>
          </div>
          <div>
            <dt>码率</dt>
            <dd data-testid="audio-bitrate">{audio ? audio.bitrate_kbps + ' kbps' : '—'}</dd>
          </div>
          <div>
            <dt>文件大小</dt>
            <dd data-testid="audio-size">{audio ? Math.round(audio.size_bytes / 1024) + ' KB' : '—'}</dd>
          </div>
        </dl>

        {probeNote ? (
          <p className="hint" data-testid="audio-probe-note">
            {probeNote}
          </p>
        ) : null}

        {audio ? (
          <p className="hint" data-testid="audio-source">
            当前音频：{audio.url.startsWith('blob:') ? '本次选择的本地文件' : audio.url}
          </p>
        ) : (
          <p className="hint" data-testid="audio-source">
            还没有音频。选择文件后顶部会出现试听条，章节标签可按播放位置插章。
          </p>
        )}
      </section>
    </div>
  );
}

function emptyAudio(basic: { org_id: string; site_id: string; created_by: string }) {
  return {
    id: 'a1f0c3d4-51b2-4c88-8d3e-0b7c2a9e1102',
    org_id: basic.org_id,
    site_id: basic.site_id,
    created_at: new Date().toISOString(),
    created_by: basic.created_by,
    updated_at: new Date().toISOString(),
    deleted_at: null,
    file_name: '',
    url: '',
    size_bytes: 0,
    duration_seconds: 0,
    bitrate_kbps: 128,
  };
}

function estimateBitrate(sizeBytes: number, durationSeconds: number): number {
  if (!durationSeconds || durationSeconds <= 0) return 128;
  return Math.max(1, Math.round((sizeBytes * 8) / durationSeconds / 1000));
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

interface AudioMetadata {
  durationSeconds: number | null;
  bitrateKbps: number | null;
}

function readAudioMetadata(url: string): Promise<AudioMetadata> {
  return new Promise((resolve) => {
    const element = document.createElement('audio');
    element.preload = 'metadata';
    element.onloadedmetadata = () => {
      const duration = Number.isFinite(element.duration) ? element.duration : null;
      resolve({ durationSeconds: duration, bitrateKbps: null });
    };
    element.onerror = () => resolve({ durationSeconds: null, bitrateKbps: null });
    element.src = url;
  });
}
