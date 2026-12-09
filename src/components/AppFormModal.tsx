import { useRef, useState, type FormEvent } from 'react';
import { CATEGORY_HINT, CATEGORY_LABEL, previewModeOf, type Category, type PreviewMode, type WebApp } from '../types';
import { normalizeUrl } from '../lib/storage';
import { suggestTitle } from '../lib/preview';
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
    previewMode: PreviewMode;
  }) => Promise<void>;
}

interface FormErrors {
  url?: string;
  title?: string;
}

const TITLE_LIMIT = 60;
const DESC_LIMIT = 90;
const ENGINE_LIMIT = 48;

export function AppFormModal({ initial, existingUrls, onClose, onSave }: AppFormModalProps) {
  const editing = Boolean(initial);
  const [url, setUrl] = useState(initial?.url ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState<Category>(initial?.category ?? 'business');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [engine, setEngine] = useState(initial?.engine ?? '');
  const [previewMode, setPreviewMode] = useState<PreviewMode>(initial ? previewModeOf(initial) : 'live');
  const [errors, setErrors] = useState<FormErrors>({});
  const [suggestion, setSuggestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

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

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const normalized = normalizeUrl(url);
    const nextErrors: FormErrors = {};

    if (!url.trim()) {
      nextErrors.url = '주소를 입력해 주세요.';
    } else if (!normalized) {
      nextErrors.url = 'http(s) 주소 형식이 아니에요. 예: https://my-app.vercel.app';
    } else if (existingUrls.includes(normalized)) {
      nextErrors.url = '이미 갤러리에 담긴 주소예요.';
    }

    if (!title.trim()) {
      nextErrors.title = '제목을 입력해 주세요.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !normalized) {
      if (nextErrors.title) titleRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setSaveError('');
    try {
      await onSave({
        title: title.trim().slice(0, TITLE_LIMIT),
        url: normalized,
        category,
        description: description.trim().slice(0, DESC_LIMIT),
        ...(engine.trim() ? { engine: engine.trim().slice(0, ENGINE_LIMIT) } : {}),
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
              : '주소만 있으면 미리보기까지 자동으로 채워집니다.'}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기">
          <Icon name="close" size={18} />
        </button>
      </div>

      <form className="app-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="app-url">
            웹앱 주소 <span className="req">필수</span>
          </label>
          <input
            id="app-url"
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
              https:// 는 생략해도 자동으로 붙습니다.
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
          <div className="category-pick" role="radiogroup" aria-labelledby="category-label">
            {(['business', 'life'] as Category[]).map((option) => {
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
                    <Icon name={option === 'business' ? 'grid' : 'sparkle'} size={16} />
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
                    <span>{option === 'live' ? '사이트를 그대로, 안 되면 스크린샷' : '항상 스크린샷 이미지로'}</span>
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
