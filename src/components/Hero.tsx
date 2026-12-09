import { CATEGORY_HINT, CATEGORY_LABEL, type Category, type CategoryFilter } from '../types';
import { Icon } from './Icon';

interface HeroProps {
  business: number;
  life: number;
  total: number;
  picked: CategoryFilter;
  onPick: (category: CategoryFilter) => void;
}

const CATEGORIES: Category[] = ['business', 'life'];

export function Hero({ business, life, total, picked, onPick }: HeroProps) {
  const counts: Record<Category, number> = { business, life };

  return (
    <section className="hero" id="top">
      <div className="container hero-grid">
        <div className="hero-copy">
          <p className="eyebrow">Vibe coding · App archive</p>
          <h1 className="hero-title">
            만들어 온 웹앱을,
            <br />
            <span className="accent">한 화면에.</span>
          </h1>
          <p className="hero-lede">
            직접 만든 웹앱을 스크린샷으로 훑어보고, 필요할 때 바로 열어 보세요.
            <br className="hero-br" /> 추가하거나 고친 목록은 이 브라우저에 그대로 남습니다.
          </p>
          <ul className="hero-tags" aria-label="갤러리 기능">
            <li>
              <Icon name="image" size={12} />
              4:3 스크린샷
            </li>
            <li>
              <Icon name="monitor" size={12} />
              라이브 임베드
            </li>
            <li>
              <Icon name="download" size={12} />
              JSON 백업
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
            <span>이 브라우저에 저장됨</span>
            <span className="mono">localStorage</span>
          </div>
        </aside>
      </div>
    </section>
  );
}
