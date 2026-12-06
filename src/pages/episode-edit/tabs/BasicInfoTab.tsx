import { useRef, useState } from 'react';
import { Button, Input, InputNumber, MessagePlugin, Switch } from 'tdesign-react';
import { useEpisodeStore } from '../../../state/episodeStore';
import { isFieldEditable } from '../../../shared/permissions';
import { checkCover } from '../../../shared/coverCheck';
import { MarkdownPreview } from '../../../components/MarkdownPreview';

// 基本信息标签。
// published 下只有「节目介绍」与「相关推荐」可编辑，其余控件一律 readOnly/disabled。
// 只读判断统一走 shared/permissions.ts 的字段白名单，组件里不写字面量状态判断。

const COLUMNS = ['创始人播客', '会员专访', '行业观察', '资源对接实录'];

export function BasicInfoTab(): JSX.Element {
  const store = useEpisodeStore();
  const basic = store.draft.basic;
  const status = store.status;
  const coverInput = useRef<HTMLInputElement>(null);
  const [coverHint, setCoverHint] = useState<string>('');
  const [coverError, setCoverError] = useState<string>('');
  const [previewMode, setPreviewMode] = useState<'edit' | 'preview'>('edit');

  const editable = (field: Parameters<typeof isFieldEditable>[0]): boolean => isFieldEditable(field, status);

  const handleCover = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setCoverError('');
    const buffer = await file.arrayBuffer();
    const objectUrl = URL.createObjectURL(new Blob([buffer], { type: file.type }));
    const size = await readImageSize(objectUrl);
    const verdict = checkCover(size.width, size.height);
    if (!verdict.ok) {
      URL.revokeObjectURL(objectUrl);
      setCoverHint('');
      setCoverError(verdict.message);
      MessagePlugin.error(verdict.message);
      return;
    }
    setCoverHint(verdict.message);
    store.replaceBasic({
      ...basic,
      cover_url: objectUrl,
      cover_width: size.width,
      cover_height: size.height,
    });
  };

  return (
    <div className="tab-body" data-testid="tab-basic">
      <div className="grid-2">
        <label className="field">
          <span className="field-label">标题</span>
          <Input
            value={basic.title}
            readOnly={!editable('title')}
            maxlength={80}
            data-testid="input-title"
            onChange={(value) => store.setBasicField('title', String(value))}
          />
        </label>

        <label className="field">
          <span className="field-label">副标题</span>
          <Input
            value={basic.subtitle}
            readOnly={!editable('subtitle')}
            maxlength={120}
            data-testid="input-subtitle"
            onChange={(value) => store.setBasicField('subtitle', String(value))}
          />
        </label>

        <label className="field">
          <span className="field-label">栏目</span>
          <select
            className="native-select"
            value={basic.column}
            disabled={!editable('column')}
            data-testid="select-column"
            onChange={(event) => store.setBasicField('column', event.target.value)}
          >
            {COLUMNS.map((column) => (
              <option key={column} value={column}>
                {column}
              </option>
            ))}
          </select>
        </label>

        <div className="field-row">
          <label className="field field--half">
            <span className="field-label">季</span>
            <InputNumber
              value={basic.season}
              min={1}
              max={99}
              disabled={!editable('season')}
              data-testid="input-season"
              onChange={(value) => store.setBasicField('season', Number(value ?? 1))}
            />
          </label>
          <label className="field field--half">
            <span className="field-label">期号</span>
            <InputNumber
              value={basic.episode_no}
              min={1}
              max={9999}
              disabled={!editable('episode_no')}
              data-testid="input-episode-no"
              onChange={(value) => store.setBasicField('episode_no', Number(value ?? 1))}
            />
          </label>
        </div>
      </div>

      <section className="cover-block">
        <span className="field-label">封面（1:1，短边不小于 1400px）</span>
        <div className="cover-row">
          <div className="cover-frame">
            {basic.cover_url ? (
              <img src={basic.cover_url} alt="节目封面预览" className="cover-image" data-testid="cover-image" />
            ) : (
              <span className="cover-empty">未上传</span>
            )}
          </div>
          <div className="cover-side">
            <input
              ref={coverInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="visually-hidden"
              data-testid="cover-file"
              onChange={(event) => void handleCover(event.target.files?.[0])}
            />
            <Button
              theme="default"
              variant="outline"
              disabled={!editable('cover')}
              data-testid="cover-upload"
              onClick={() => coverInput.current?.click()}
            >
              选择封面
            </Button>
            <p className="hint" data-testid="cover-size">
              {basic.cover_width}×{basic.cover_height}
            </p>
            {coverHint ? (
              <p className="hint hint--ok" data-testid="cover-hint">
                {coverHint}
              </p>
            ) : null}
            {coverError ? (
              <p className="form-error" data-testid="cover-error" role="alert">
                {coverError}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="intro-block">
        <div className="intro-head">
          <span className="field-label">节目介绍（Markdown）</span>
          <div className="segmented" role="group" aria-label="节目介绍视图切换">
            <button
              type="button"
              className={previewMode === 'edit' ? 'segmented-item segmented-item--on' : 'segmented-item'}
              data-testid="intro-mode-edit"
              aria-pressed={previewMode === 'edit'}
              onClick={() => setPreviewMode('edit')}
            >
              编辑
            </button>
            <button
              type="button"
              className={previewMode === 'preview' ? 'segmented-item segmented-item--on' : 'segmented-item'}
              data-testid="intro-mode-preview"
              aria-pressed={previewMode === 'preview'}
              onClick={() => setPreviewMode('preview')}
            >
              预览
            </button>
          </div>
        </div>
        {previewMode === 'edit' ? (
          <textarea
            className="intro-editor"
            value={basic.intro_markdown}
            readOnly={!editable('intro_markdown')}
            rows={10}
            data-testid="input-intro"
            onChange={(event) => store.setBasicField('intro_markdown', event.target.value)}
          />
        ) : (
          <MarkdownPreview source={basic.intro_markdown} />
        )}
      </section>

      <section className="coop-block">
        <label className="field field--inline">
          <span className="field-label">是否合作内容</span>
          <Switch
            value={basic.is_cooperation}
            disabled={!editable('is_cooperation')}
            data-testid="switch-cooperation"
            onChange={(value) => store.setBasicField('is_cooperation', Boolean(value))}
          />
        </label>
        <label className="field">
          <span className="field-label">披露文案</span>
          <Input
            value={basic.disclosure_text}
            readOnly={!editable('disclosure_text') || !basic.is_cooperation}
            data-testid="input-disclosure"
            onChange={(value) => store.setBasicField('disclosure_text', String(value))}
          />
        </label>
      </section>

      <section className="related-block">
        <span className="field-label">相关推荐</span>
        <label className="field">
          <span className="field-label field-label--sub">推荐位 1</span>
          <Input
            value={basic.related_recommendations[0] ?? ''}
            readOnly={!editable('related_recommendations')}
            data-testid="input-related-0"
            onChange={(value) => store.setBasicField('related_recommendations', replaceAt(basic.related_recommendations, 0, String(value)))}
          />
        </label>
        <label className="field">
          <span className="field-label field-label--sub">推荐位 2</span>
          <Input
            value={basic.related_recommendations[1] ?? ''}
            readOnly={!editable('related_recommendations')}
            data-testid="input-related-1"
            onChange={(value) => store.setBasicField('related_recommendations', replaceAt(basic.related_recommendations, 1, String(value)))}
          />
        </label>
      </section>
    </div>
  );
}

function replaceAt(list: string[], index: number, value: string): string[] {
  const next = [...list];
  while (next.length <= index) next.push('');
  next[index] = value;
  return next;
}

function readImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve({ width: 0, height: 0 });
    image.src = url;
  });
}
