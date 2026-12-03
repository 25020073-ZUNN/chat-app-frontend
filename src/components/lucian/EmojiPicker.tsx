/* Lucian UX/UI Prompt #477 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#477 */
import type { CSSProperties } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Car,
  Clock,
  Flag,
  Hand,
  Heart,
  Lightbulb,
  PawPrint,
  Search,
  Smile,
  Trophy,
  Utensils,
} from 'lucide-react';
import {
  EMOJI_CATEGORIES,
  getRecentEmojis,
  loadEmojiDataset,
  recordRecentEmoji,
  searchEmojis,
  type EmojiEntry,
} from '../../utils/emojiData';
import './EmojiPicker.css';

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  onClose?: () => void;
  autoFocusSearch?: boolean;
  className?: string;
}

function renderCategoryIcon(id: string) {
  switch (id) {
    case 'smileys':
      return <Smile size={16} aria-hidden="true" />;
    case 'people':
      return <Hand size={16} aria-hidden="true" />;
    case 'animals':
      return <PawPrint size={16} aria-hidden="true" />;
    case 'food':
      return <Utensils size={16} aria-hidden="true" />;
    case 'travel':
      return <Car size={16} aria-hidden="true" />;
    case 'activities':
      return <Trophy size={16} aria-hidden="true" />;
    case 'objects':
      return <Lightbulb size={16} aria-hidden="true" />;
    case 'symbols':
      return <Heart size={16} aria-hidden="true" />;
    case 'flags':
      return <Flag size={16} aria-hidden="true" />;
    default:
      return <Smile size={16} aria-hidden="true" />;
  }
}

export function EmojiPicker({
  onSelect,
  onClose,
  autoFocusSearch = true,
  className = '',
}: EmojiPickerProps) {
  const [dataset, setDataset] = useState<EmojiEntry[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>(() => getRecentEmojis());
  const [freshEmoji, setFreshEmoji] = useState<string | null>(null);
  const [animKey, setAnimKey] = useState(0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  // Lazy-load the full Unicode emoji dataset on mount
  useEffect(() => {
    let cancelled = false;
    void loadEmojiDataset()
      .then((entries) => {
        if (!cancelled) {
          setDataset(entries);
          setLoadError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (autoFocusSearch) {
      searchInputRef.current?.focus();
    }
  }, [autoFocusSearch]);

  const byGroup = useMemo(() => {
    const map = new Map<number, EmojiEntry[]>();
    if (!dataset) return map;
    for (const entry of dataset) {
      let bucket = map.get(entry.group);
      if (!bucket) {
        bucket = [];
        map.set(entry.group, bucket);
      }
      bucket.push(entry);
    }
    return map;
  }, [dataset]);

  const isSearching = query.trim().length > 0;
  const activeCategory = EMOJI_CATEGORIES[activeTab] ?? EMOJI_CATEGORIES[0];

  const visibleEmojis = useMemo(() => {
    if (!dataset) return [];
    if (isSearching) {
      return searchEmojis(dataset, query);
    }
    return byGroup.get(activeCategory.group) ?? [];
  }, [dataset, isSearching, query, byGroup, activeCategory.group]);

  function handlePick(emoji: string) {
    const updated = recordRecentEmoji(emoji);
    setRecent(updated);
    setFreshEmoji(emoji);
    onSelect(emoji);
  }

  function handleSelectTab(index: number) {
    setQuery('');
    setActiveTab(index);
    setAnimKey((k) => k + 1);
    if (gridRef.current) {
      gridRef.current.scrollTop = 0;
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape' && onClose) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing && visibleEmojis.length > 0) {
      e.preventDefault();
      handlePick(visibleEmojis[0].emoji);
    } else if (e.key === 'ArrowDown') {
      const firstBtn = gridRef.current?.querySelector<HTMLButtonElement>('.u477-e');
      if (firstBtn) {
        e.preventDefault();
        firstBtn.focus();
      }
    }
  }

  function handleGridKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const grid = gridRef.current;
    if (!grid) return;
    const cells = Array.from(grid.querySelectorAll<HTMLButtonElement>('.u477-e'));
    const currentIndex = cells.indexOf(document.activeElement as HTMLButtonElement);
    if (currentIndex < 0) return;

    const nextMap: Record<string, number> = {
      ArrowRight: currentIndex + 1,
      ArrowLeft: currentIndex - 1,
      ArrowDown: currentIndex + 8,
      ArrowUp: currentIndex - 8,
      Home: 0,
      End: cells.length - 1,
    };
    const targetIndex = nextMap[e.key];
    if (targetIndex == null) return;

    e.preventDefault();
    if (targetIndex < 0 && e.key === 'ArrowUp') {
      searchInputRef.current?.focus();
      return;
    }
    const clamped = Math.max(0, Math.min(cells.length - 1, targetIndex));
    cells[clamped]?.focus();
  }

  return (
    <div
      className={`ux u477-pk ${className}`}
      role="dialog"
      aria-label="Chọn biểu tượng cảm xúc"
      onKeyDown={handleKeyDown}
      onClick={(e) => e.stopPropagation()}
    >
      <label className="u477-sr">
        <Search size={14} aria-hidden="true" />
        <input
          ref={searchInputRef}
          className="u477-q"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Tìm emoji (vd: cười, tim, fire, cat)..."
          aria-label="Tìm kiếm emoji"
          autoComplete="off"
          spellCheck={false}
        />
      </label>

      {!isSearching && recent.length > 0 && (
        <div className="u477-rc">
          <Clock size={14} aria-hidden="true" />
          <div className="u477-rl" role="group" aria-label="Dùng gần đây">
            {recent.map((emoji, idx) => (
              <button
                key={`recent-${emoji}`}
                type="button"
                className={`u477-e ${idx === 0 && freshEmoji === emoji ? 'is-new' : ''}`}
                onClick={() => handlePick(emoji)}
                aria-label={emoji}
                title={emoji}
              >
                <span aria-hidden="true">{emoji}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        className={`u477-tabs ${isSearching ? 'is-off' : ''}`}
        role="tablist"
        aria-label="Nhóm emoji"
        style={{ '--u477-i': activeTab } as CSSProperties}
      >
        <span className="u477-ind" aria-hidden="true" />
        {EMOJI_CATEGORIES.map((cat, idx) => {
          const selected = !isSearching && activeTab === idx;
          return (
            <button
              key={cat.id}
              type="button"
              className="u477-tab"
              role="tab"
              aria-selected={selected}
              aria-label={cat.label}
              title={cat.label}
              onClick={() => handleSelectTab(idx)}
            >
              {renderCategoryIcon(cat.id)}
            </button>
          );
        })}
      </div>

      <div className="u477-cat-label">
        <span>{isSearching ? 'Kết quả tìm kiếm' : activeCategory.label}</span>
        {dataset && <span>{visibleEmojis.length}</span>}
      </div>

      <div
        key={isSearching ? 'search' : `tab-${activeTab}-${animKey}`}
        ref={gridRef}
        className={`u477-g ${!isSearching && animKey > 0 ? 'is-in' : ''}`}
        role="tabpanel"
        aria-label={isSearching ? 'Kết quả tìm kiếm emoji' : activeCategory.label}
        onKeyDown={handleGridKeyDown}
      >
        {loadError ? (
          <p className="u477-no">Không thể tải bộ dữ liệu emoji.</p>
        ) : !dataset ? (
          <p className="u477-no">Đang tải bộ emoji...</p>
        ) : visibleEmojis.length === 0 ? (
          <p className="u477-no">Không tìm thấy emoji phù hợp</p>
        ) : (
          visibleEmojis.map((entry, idx) => (
            <button
              key={`${entry.group}-${entry.emoji}-${idx}`}
              type="button"
              className="u477-e"
              style={idx < 24 ? ({ '--u477-d': idx } as CSSProperties) : undefined}
              onClick={() => handlePick(entry.emoji)}
              aria-label={entry.label}
              title={entry.label}
            >
              <span aria-hidden="true">{entry.emoji}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
