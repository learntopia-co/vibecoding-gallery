import { useRef, useState, type FormEvent } from 'react';
import { CATEGORY_HINT, CATEGORY_LABEL, type Category, type WebApp } from '../types';
import { normalizeUrl } from '../lib/storage';
import { suggestTitle } from '../lib/preview';
import { Modal } from './Modal';
import { Icon } from './Icon';

interface AppFormModalProps {
  initial: WebApp | null;
  existingUrls: string[];
  onClose: () => void;
  onSave: (draft: { title: string; url: string; category: Category; description: string; engine?: string }) => void;
}

interface FormErrors {
  url?: string;
  title?: string;
}

const TITLE_LIMIT = 60;
const DESC_LIMIT = 90;
const ENGINE_LIMIT = 24;

export function AppFormModal({ initial, existingUrls, onClose, onSave }: AppFormModalProps) {
  const editing = Boolean(initial);
  const [url, setUrl] = useState(initial?.url ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState<Category>(initial?.category ?? 'business');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [engine, setEngine] = useState(initial?.engine ?? '');
  const [errors, setErrors] = useState<FormErrors>({});
  const [suggestion, setSuggestion] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  const handleUrlBlur = () => {
    if (title.trim()) return;
    const suggested = suggestTitle(url.trim());
    if (suggested) {
      setSuggestion(suggested);
      setTitle((current) => (current.trim() ? current : suggested));
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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

    onSave({
      title: title.trim().slice(0, TITLE_LIMIT),
      url: normalized,
      category,
      description: description.trim().slice(0, DESC_LIMIT),
      ...(engine.trim() ? { engine: engine.trim().slice(0, ENGINE_LIMIT) } : {}),
    });
  };

  return (
    <Modal onClose={onClose} className="form-panel" labelledBy="form-title">
      <div className="panel-head">
        <div>
          <p className="panel-eyebrow">{editing ? 'Edit app' : 'New app'}</p>
          <h2 id="form-title">{editing ? '웹앱 수정' : '새 웹앱 추가'}</h2>
          <p className="panel-sub">
            {editing ? '주소·제목·카테고리를 고치면 카드가 바로 갱신됩니다.' : '주소만 있으면 미리보기까지 자동으로 채워집니다.'}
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

        <div className="form-foot">
          <span className="form-note">
            <Icon name="check" size={12} /> 이 브라우저에만 저장됩니다
          </span>
          <div className="form-buttons">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              취소
            </button>
            <button type="submit" className="btn btn-primary">
              {editing ? '수정 저장' : '갤러리에 추가'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
