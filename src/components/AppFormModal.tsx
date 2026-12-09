import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CATEGORY_HINT,
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  previewModeOf,
  type Category,
  type PreviewMode,
  type WebApp,
} from '../types';
import { normalizeUrl } from '../lib/storage';
import { suggestTitle } from '../lib/preview';
import { HTML_INLINE_MAX, HTML_MAX } from '../lib/appsApi';
import { fetchHtmlFromStorage } from '../lib/htmlDoc';
import { Modal } from './Modal';
import { Icon } from './Icon';

interface AppFormModalProps {
  initial: WebApp | null;
  existingUrls: string[];
  onClose: () => void;
  /** 성공하면 부모가 모달을 닫는다. 실패하면 던져서 이 폼 안에 사유를 보여 준다. */
  onSave: (draft: {
    title: string;
    url: string;
    category: Category;
    description: string;
    engine?: string;
    htmlContent?: string | null;
    htmlStorageUrl?: string | null;
    previewMode: PreviewMode;
  }) => Promise<void>;
}

interface FormErrors {
  url?: string;
  title?: string;
  html?: string;
}

const TITLE_LIMIT = 60;
const DESC_LIMIT = 90;
const ENGINE_LIMIT = 48;

/** 카테고리 선택 카드의 아이콘 — HTML 은 문서를 그리는 모니터로 표시한다. */
const CATEGORY_ICON: Record<Category, 'grid' | 'monitor' | 'sparkle'> = {
  business: 'grid',
  html: 'monitor',
  life: 'sparkle',
};

function formatBytes(length: number): string {
  if (length < 1024) return `${length} B`;
  if (length < 1024 * 1024) return `${(length / 1024).toFixed(1)} KB`;
  return `${(length / (1024 * 1024)).toFixed(1)} MB`;
}

function countLines(text: string): number {
  let lines = 1;
  for (let index = 0; index < text.length; index += 1) {
    if (text.charCodeAt(index) === 10) lines += 1;
  }
  return lines;
}

export function AppFormModal({ initial, existingUrls, onClose, onSave }: AppFormModalProps) {
  const editing = Boolean(initial);
  const [url, setUrl] = useState(initial?.url ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState<Category>(initial?.category ?? 'business');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [engine, setEngine] = useState(initial?.engine ?? '');
  const [previewMode, setPreviewMode] = useState<PreviewMode>(initial ? previewModeOf(initial) : 'live');
  /** 새로 올린(또는 DB에 원문이 있던) HTML 문서 — null 이면 인라인 원문 없음. */
  const [htmlContent, setHtmlContent] = useState<string | null>(initial?.htmlContent ?? null);
  /** 기존에 Storage에만 있던 대용량 문서 주소 — 새 파일을 올리지 않으면 그대로 유지한다. */
  const [keptStorageUrl, setKeptStorageUrl] = useState<string | null>(initial?.htmlStorageUrl ?? null);
  const [htmlName, setHtmlName] = useState(
    initial?.htmlContent ? '등록된 HTML 문서' : initial?.htmlStorageUrl ? '등록된 대용량 HTML 문서' : '',
  );
  const [showHtmlPreview, setShowHtmlPreview] = useState(false);
  /** Storage에만 있는 문서를 미리보기로 열 때 받아 둔다. */
  const [storageDoc, setStorageDoc] = useState<
    { status: 'idle' | 'loading' } | { status: 'ready'; html: string } | { status: 'error'; message: string }
  >({ status: 'idle' });
  /** 이 앱이 어떤 형태로든 HTML 문서를 갖는지 — 원문(DB) 또는 Storage 주소. */
  const hasDocument = Boolean(htmlContent || keptStorageUrl);
  const [errors, setErrors] = useState<FormErrors>({});
  const [suggestion, setSuggestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const htmlInputRef = useRef<HTMLInputElement>(null);

  // 대용량 문서는 원문이 DB에 없으므로, 미리보기를 열 때 Storage에서 받아 온다.
  useEffect(() => {
    if (!showHtmlPreview || htmlContent || !keptStorageUrl) return undefined;
    let alive = true;
    setStorageDoc({ status: 'loading' });
    void fetchHtmlFromStorage(keptStorageUrl).then(
      (html) => {
        if (alive) setStorageDoc({ status: 'ready', html });
      },
      (error: unknown) => {
        if (!alive) return;
        setStorageDoc({
          status: 'error',
          message:
            error instanceof Error && error.message ? error.message : 'HTML 문서를 받지 못했습니다.',
        });
      },
    );
    return () => {
      alive = false;
    };
  }, [showHtmlPreview, htmlContent, keptStorageUrl]);

  const handleUrlBlur = () => {
    const currentTitle = titleRef.current?.value ?? title;
    if (currentTitle.trim()) return;
    const suggested = suggestTitle(url.trim());
    if (suggested) {
      setSuggestion(suggested);
      setTitle((current) => (current.trim() ? current : suggested));
      // 자동으로 채운 제목을 그대로 두지 않고 바로 덮어쓸 수 있게 전체 선택해 둔다.
      window.requestAnimationFrame(() => {
        const element = titleRef.current;
        if (element && element.value) element.setSelectionRange(0, element.value.length);
      });
    }
  };

  /** HTML 파일을 읽어 htmlContent 에 담는다. 제목이 비어 있으면 파일명으로 채운다. */
  const handleHtmlFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const looksHtml = /\.(html?|htm)$/i.test(file.name) || file.type === 'text/html';
    if (!looksHtml) {
      setErrors((previous) => ({ ...previous, html: 'HTML 파일(.html, .htm)만 올릴 수 있어요.' }));
      return;
    }
    if (file.size > HTML_MAX) {
      setErrors((previous) => ({ ...previous, html: 'HTML 파일이 너무 큽니다. 50MB 이하 파일을 올려 주세요.' }));
      return;
    }

    try {
      const text = await file.text();
      if (!text.trim()) {
        setErrors((previous) => ({ ...previous, html: '내용이 비어 있는 HTML 파일이에요.' }));
        return;
      }
      const firstHtml = !hasDocument;
      setHtmlContent(text);
      // 새 파일이 기존 Storage 문서를 대신한다.
      setKeptStorageUrl(null);
      setStorageDoc({ status: 'idle' });
      setHtmlName(file.name);
      setShowHtmlPreview(false);
      setErrors((previous) => ({ ...previous, html: undefined, url: undefined }));
      // 처음 HTML 을 붙이는 순간이면 카테고리도 HTML 목록으로 맞춰 준다.
      if (firstHtml) setCategory('html');
      const bare = file.name.replace(/\.(html?|htm)$/i, '').replace(/[_-]+/g, ' ').trim();
      if (bare && !(titleRef.current?.value ?? title).trim()) {
        setTitle(bare.slice(0, TITLE_LIMIT));
      }
    } catch {
      setErrors((previous) => ({ ...previous, html: '파일을 읽지 못했습니다. 다시 시도해 주세요.' }));
    }
  };

  const removeHtml = () => {
    setHtmlContent(null);
    setKeptStorageUrl(null);
    setStorageDoc({ status: 'idle' });
    setHtmlName('');
    setShowHtmlPreview(false);
    setErrors((previous) => ({ ...previous, html: undefined }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const rawUrl = url.trim();
    const normalized = rawUrl ? normalizeUrl(rawUrl) : null;
    const nextErrors: FormErrors = {};

    if (!rawUrl && !hasDocument) {
      nextErrors.url = '웹앱 주소를 넣거나 HTML 파일을 올려 주세요. 둘 중 하나는 있어야 해요.';
    } else if (rawUrl && !normalized) {
      nextErrors.url = 'http(s) 주소 형식이 아니에요. 예: https://my-app.vercel.app';
    } else if (normalized && existingUrls.includes(normalized)) {
      nextErrors.url = '이미 갤러리에 담긴 주소예요.';
    }

    if (!title.trim()) {
      nextErrors.title = '제목을 입력해 주세요.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.title) titleRef.current?.focus();
      else if (nextErrors.url) urlRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setSaveError('');
    try {
      await onSave({
        title: title.trim().slice(0, TITLE_LIMIT),
        url: normalized ?? '',
        category,
        description: description.trim().slice(0, DESC_LIMIT),
        ...(engine.trim() ? { engine: engine.trim().slice(0, ENGINE_LIMIT) } : {}),
        htmlContent,
        // 새 파일을 올렸으면 그 파일이 기준이고, 아니면 기존 Storage 문서를 유지한다.
        htmlStorageUrl: htmlContent ? null : keptStorageUrl,
        previewMode,
      });
    } catch (error) {
      setSaveError(
        error instanceof Error && error.message
          ? `저장하지 못했습니다. ${error.message}`
          : '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal onClose={onClose} className="form-panel" labelledBy="form-title">
      <div className="panel-head">
        <div>
          <p className="panel-eyebrow">{editing ? 'Edit app' : 'New app'}</p>
          <h2 id="form-title">{editing ? '웹앱 수정' : '새 웹앱 추가'}</h2>
          <p className="panel-sub">
            {editing
              ? '고친 내용은 저장하는 즉시 갤러리에 반영됩니다.'
              : '주소를 넣거나 HTML 파일을 올리면 미리보기까지 자동으로 채워집니다.'}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기">
          <Icon name="close" size={18} />
        </button>
      </div>

      <form className="app-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="app-url">
            웹앱 주소 <span className="opt">선택</span>
          </label>
          <input
            id="app-url"
            ref={urlRef}
            className={`input mono-input${errors.url ? ' is-invalid' : ''}`}
            type="text"
            inputMode="url"
            autoComplete="url"
            spellCheck={false}
            placeholder="https://my-app.vercel.app"
            value={url}
            autoFocus
            aria-invalid={Boolean(errors.url)}
            aria-describedby={errors.url ? 'url-error' : 'url-hint'}
            onChange={(event) => {
              setUrl(event.target.value);
              if (errors.url) setErrors((previous) => ({ ...previous, url: undefined }));
            }}
            onBlur={handleUrlBlur}
          />
          {errors.url ? (
            <p className="field-error" id="url-error">
              {errors.url}
            </p>
          ) : (
            <p className="field-hint" id="url-hint">
              https:// 는 생략해도 자동으로 붙습니다. HTML 파일만 올리면 주소는 비워 두세요.
            </p>
          )}
        </div>

        <div className="field">
          <span className="label-like" id="html-file-label">
            HTML 파일 <span className="opt">선택</span>
          </span>
          <div className={`html-file-box${hasDocument ? ' has-file' : ''}`}>
            {hasDocument ? (
              <div className="html-file">
                <span className="html-file-ico" aria-hidden="true">
                  <Icon name="monitor" size={14} />
                </span>
                <span className="html-file-text">
                  <strong>{htmlName || '등록된 HTML 문서'}</strong>
                  <span className="mono">
                    {htmlContent
                      ? `${formatBytes(htmlContent.length)} · ${countLines(htmlContent)}줄`
                      : 'Storage 저장 · 대용량 HTML'}
                  </span>
                </span>
                <span className="html-file-btns">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowHtmlPreview((value) => !value)}
                    aria-pressed={showHtmlPreview}
                  >
                    <Icon name={showHtmlPreview ? 'close' : 'expand'} size={12} />
                    {showHtmlPreview ? '미리보기 접기' : '미리보기'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => htmlInputRef.current?.click()}
                    disabled={submitting}
                  >
                    <Icon name="upload" size={12} />
                    교체
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm is-danger"
                    onClick={removeHtml}
                    disabled={submitting}
                  >
                    <Icon name="trash" size={12} />
                    제거
                  </button>
                </span>
              </div>
            ) : (
              <button
                type="button"
                className="html-pick"
                onClick={() => htmlInputRef.current?.click()}
                disabled={submitting}
                aria-labelledby="html-file-label"
              >
                <Icon name="upload" size={15} />
                <span>
                  <strong>HTML 파일 선택</strong>
                  <span className="html-pick-sub">
                    .html · .htm — 50MB 이하, 고르면 4:3 미리보기와 공유 링크가 만들어집니다
                  </span>
                </span>
              </button>
            )}
            {showHtmlPreview && hasDocument && (
              <div className="html-preview" data-html-preview="on">
                {htmlContent ? (
                  <iframe
                    title="HTML 미리보기"
                    srcDoc={htmlContent}
                    sandbox="allow-scripts allow-forms allow-popups allow-modals"
                  />
                ) : storageDoc.status === 'ready' ? (
                  <iframe
                    title="HTML 미리보기"
                    srcDoc={storageDoc.html}
                    sandbox="allow-scripts allow-forms allow-popups allow-modals"
                  />
                ) : storageDoc.status === 'error' ? (
                  <p className="html-preview-note" role="status">
                    <Icon name="alert" size={13} /> {storageDoc.message}
                  </p>
                ) : (
                  <p className="html-preview-note" role="status">
                    <span className="admin-spinner" aria-hidden="true" /> 대용량 HTML 문서를 불러오는 중…
                  </p>
                )}
              </div>
            )}
            <input
              ref={htmlInputRef}
              id="app-html-file"
              type="file"
              accept=".html,.htm,text/html"
              hidden
              onChange={(event) => void handleHtmlFile(event)}
              aria-hidden="true"
              tabIndex={-1}
              data-testid="app-html-file"
            />
          </div>
          {errors.html ? (
            <p className="field-error">{errors.html}</p>
          ) : (
            <p className="field-hint">
              {!hasDocument
                ? '주소와 HTML 파일 중 하나만 있어도 등록됩니다. 50MB 이하 HTML까지 올릴 수 있어요.'
                : !htmlContent
                  ? 'Storage에 올린 대용량 HTML을 미리보기·공유 링크에 그대로 씁니다. 새 파일을 올리지 않으면 이 문서가 유지됩니다.'
                  : htmlContent.length > HTML_INLINE_MAX
                    ? '1MB를 넘는 HTML은 Storage에 올라가고, 미리보기·공유 링크는 그 문서를 그대로 엽니다.'
                    : '등록한 HTML은 미리보기에 그대로 쓰이고, 주소가 없으면 연결링크가 /view/… 로 열립니다.'}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="app-title">
            제목 <span className="req">필수</span>
            <span className="counter">
              {title.length}/{TITLE_LIMIT}
            </span>
          </label>
          <input
            id="app-title"
            ref={titleRef}
            className={`input${errors.title ? ' is-invalid' : ''}`}
            type="text"
            placeholder={suggestion || '예: 성탄절 카드 메이커'}
            value={title}
            maxLength={TITLE_LIMIT}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'title-error' : undefined}
            onChange={(event) => {
              setTitle(event.target.value);
              if (errors.title) setErrors((previous) => ({ ...previous, title: undefined }));
            }}
          />
          {errors.title && (
            <p className="field-error" id="title-error">
              {errors.title}
            </p>
          )}
        </div>

        <div className="field">
          <span className="label-like" id="category-label">
            카테고리
          </span>
          <div className="category-pick cat-pick-3" role="radiogroup" aria-labelledby="category-label">
            {CATEGORY_ORDER.map((option) => {
              const checked = category === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  className={`cat-option ${option}${checked ? ' is-on' : ''}`}
                  onClick={() => setCategory(option)}
                >
                  <span className="cat-ico">
                    <Icon name={CATEGORY_ICON[option]} size={16} />
                  </span>
                  <span className="cat-text">
                    <strong>{CATEGORY_LABEL[option]}</strong>
                    <span>{CATEGORY_HINT[option]}</span>
                  </span>
                  <span className="cat-check" aria-hidden="true">
                    {checked && <Icon name="check" size={10} strokeWidth={2.6} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="field">
          <label htmlFor="app-desc">
            한 줄 설명
            <span className="counter">
              {description.length}/{DESC_LIMIT}
            </span>
          </label>
          <textarea
            id="app-desc"
            className="input"
            rows={2}
            maxLength={DESC_LIMIT}
            placeholder="무엇을 하는 앱인지 한 줄로 적어 주세요. (선택)"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="app-engine">
            만든 도구 · 버전
            <span className="counter">
              {engine.length}/{ENGINE_LIMIT}
            </span>
          </label>
          <input
            id="app-engine"
            className="input"
            type="text"
            maxLength={ENGINE_LIMIT}
            placeholder="예: Gemini Canvas, AI Studio, Claude (선택)"
            value={engine}
            onChange={(event) => setEngine(event.target.value)}
          />
          <p className="field-hint">카드에 작은 배지로 붙습니다. 비워 두면 표시되지 않아요.</p>
        </div>

        {!hasDocument && (
          <div className="field">
            <span className="label-like" id="preview-mode-label">
              공개 화면 미리보기
            </span>
            <div className="category-pick preview-mode-pick" role="radiogroup" aria-labelledby="preview-mode-label">
              {(['live', 'screenshot'] as PreviewMode[]).map((option) => {
                const checked = previewMode === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    className={`cat-option preview-mode-option${checked ? ' is-on' : ''}`}
                    onClick={() => setPreviewMode(option)}
                  >
                    <span className="cat-ico">
                      <Icon name={option === 'live' ? 'monitor' : 'image'} size={16} />
                    </span>
                    <span className="cat-text">
                      <strong>{option === 'live' ? '라이브' : '스크린샷'}</strong>
                      <span>{option === 'live' ? '사이트를 그대로' : '항상 스크린샷으로'}</span>
                    </span>
                    <span className="cat-check" aria-hidden="true">
                      {checked && <Icon name="check" size={10} strokeWidth={2.6} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="field-hint">공개 갤러리 카드와 크게 보기에 바로 적용됩니다.</p>
          </div>
        )}

        {saveError && (
          <p className="form-error" role="alert">
            {saveError}
          </p>
        )}

        <div className="form-foot">
          <span className="form-note">
            <Icon name="check" size={12} /> Supabase에 바로 저장됩니다
          </span>
          <div className="form-buttons">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              취소
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting} aria-busy={submitting}>
              {submitting ? '저장 중…' : editing ? '수정 저장' : '갤러리에 추가'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
