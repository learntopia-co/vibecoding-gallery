import { CATEGORY_HINT, CATEGORY_LABEL, CATEGORY_ORDER, type CategoryFilter } from '../types';
import { Icon } from './Icon';

interface HeroProps {
  business: number;
  html: number;
  life: number;
  total: number;
  picked: CategoryFilter;
  onPick: (category: CategoryFilter) => void;
  /** 컬렉션 패널 하단 문구 — DB 연결 여부에 따라 달라진다. */
  storageLabel: string;
  storageValue: string;
}

const CATEGORIES = CATEGORY_ORDER;

export function Hero({ business, html, life, total, picked, onPick, storageLabel, storageValue }: HeroProps) {
  const counts: Record<(typeof CATEGORIES)[number], number> = { business, html, life };

  return (
    <section className="hero" id="top">
      <div className="container hero-grid">
        <div className="hero-copy">
          <p className="eyebrow">LTPA Apps Gallery</p>
          <h1 className="hero-title">
            여러분의 사업과 생활에
            <br />
            <span className="accent">도움이 되는 앱 모음.</span>
          </h1>
          <p className="hero-lede">
            업무와 일상에 바로 쓸 수 있는 웹앱을 미리보기로 확인하고 열어 보세요.
            <br className="hero-br" /> 새 앱은 계속 추가됩니다.
          </p>
          <ul className="hero-tags" aria-label="갤러리 기능">
            <li>
              <Icon name="monitor" size={12} />
              미리보기로 한눈에
            </li>
            <li>
              <Icon name="expand" size={12} />
              카드에서 바로 열기
            </li>
            <li>
              <Icon name="layers" size={12} />
              업무 · 일상 도구
            </li>
          </ul>
        </div>

        <aside className="collection" aria-label="컬렉션 요약">
          <div className="collection-head">
            <span className="collection-label">Collection</span>
            <span className="collection-stamp">2026</span>
          </div>

          <div className="collection-total">
            <strong>{String(total).padStart(2, '0')}</strong>
            <span>apps</span>
          </div>

          <div className="dist-bar" aria-hidden="true">
            {business > 0 && <span className="seg business" style={{ flexGrow: business }} />}
            {html > 0 && <span className="seg html" style={{ flexGrow: html }} />}
            {life > 0 && <span className="seg life" style={{ flexGrow: life }} />}
            {total === 0 && <span className="seg empty" />}
          </div>

          <div className="dist-rows">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                className={`dist-row ${category}${picked === category ? ' is-picked' : ''}`}
                onClick={() => onPick(picked === category ? 'all' : category)}
                aria-pressed={picked === category}
              >
                <span className="dot" />
                <span className="dist-name">{CATEGORY_LABEL[category]}</span>
                <span className="dist-hint">{CATEGORY_HINT[category]}</span>
                <span className="dist-count">{counts[category]}</span>
              </button>
            ))}
          </div>

          <div className="collection-foot">
            <span>{storageLabel}</span>
            <span className="mono">{storageValue}</span>
          </div>
        </aside>
      </div>
    </section>
  );
}
