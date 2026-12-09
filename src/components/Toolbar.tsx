import type { RefObject } from 'react';
import { CATEGORY_LABEL, CATEGORY_ORDER, type CategoryFilter } from '../types';
import { Icon } from './Icon';

interface ToolbarProps {
  category: CategoryFilter;
  onCategoryChange: (category: CategoryFilter) => void;
  counts: { all: number; business: number; html: number; life: number };
  query: string;
  onQueryChange: (query: string) => void;
  searchRef: RefObject<HTMLInputElement>;
}

const TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: '전체' },
  ...CATEGORY_ORDER.map((category) => ({ id: category, label: CATEGORY_LABEL[category] })),
];

export function Toolbar({ category, onCategoryChange, counts, query, onQueryChange, searchRef }: ToolbarProps) {
  return (
    <div className="toolbar">
      <div className="tabs" role="tablist" aria-label="카테고리 필터">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            className="tab"
            data-cat={tab.id}
            aria-selected={category === tab.id}
            aria-controls="app-grid"
            onClick={() => onCategoryChange(tab.id)}
          >
            {tab.label}
            <span className="tab-count">{counts[tab.id]}</span>
          </button>
        ))}
      </div>

      <div className="search">
        <Icon name="search" size={15} className="search-icon" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="제목 · 설명 · 주소로 검색"
          aria-label="웹앱 검색"
          spellCheck={false}
        />
        {query ? (
          <button type="button" className="search-clear" aria-label="검색어 지우기" onClick={() => onQueryChange('')}>
            <Icon name="close" size={12} />
          </button>
        ) : (
          <kbd aria-hidden="true">⌘K</kbd>
        )}
      </div>
    </div>
  );
}
