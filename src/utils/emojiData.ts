export interface EmojiEntry {
  emoji: string;
  label: string;
  group: number;
  searchText: string;
}

export interface EmojiCategoryMeta {
  group: number;
  id: string;
  label: string;
}

export interface QuickReaction {
  emoji: string;
  label: string;
}

export const QUICK_REACTIONS: readonly QuickReaction[] = [
  { emoji: '❤️', label: 'Yêu thích' },
  { emoji: '😂', label: 'Haha' },
  { emoji: '😮', label: 'Ngạc nhiên' },
  { emoji: '👍', label: 'Thích' },
  { emoji: '😢', label: 'Buồn' },
  { emoji: '🔥', label: 'Cháy' },
];

export const EMOJI_CATEGORIES: readonly EmojiCategoryMeta[] = [
  { group: 0, id: 'smileys', label: 'Mặt cười & Cảm xúc' },
  { group: 1, id: 'people', label: 'Con người & Cử chỉ' },
  { group: 3, id: 'animals', label: 'Động vật & Thiên nhiên' },
  { group: 4, id: 'food', label: 'Đồ ăn & Thức uống' },
  { group: 5, id: 'travel', label: 'Du lịch & Địa điểm' },
  { group: 6, id: 'activities', label: 'Hoạt động' },
  { group: 7, id: 'objects', label: 'Đồ vật' },
  { group: 8, id: 'symbols', label: 'Ký hiệu' },
  { group: 9, id: 'flags', label: 'Cờ' },
];

const VALID_GROUPS = new Set(EMOJI_CATEGORIES.map((c) => c.group));
const RECENT_STORAGE_KEY = 'chatzun_recent_emojis';
const MAX_RECENT_EMOJIS = 16;
const DEFAULT_RECENT_EMOJIS = ['👍', '😂', '❤️', '🔥', '😮', '😢', '🎉', '🙏'];

interface RawCompactEmoji {
  unicode: string;
  hexcode: string;
  label?: string;
  group?: number;
  tags?: string[];
  emoticon?: string | string[];
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

let cachedDatasetPromise: Promise<EmojiEntry[]> | null = null;

/**
 * Lazy-loads the full Unicode Emoji dataset (Vietnamese + English metadata)
 * into a separate async chunk on first open so initial page load stays fast.
 */
export function loadEmojiDataset(): Promise<EmojiEntry[]> {
  if (!cachedDatasetPromise) {
    cachedDatasetPromise = Promise.all([
      import('emojibase-data/vi/compact.json'),
      import('emojibase-data/en/compact.json'),
    ])
      .then(([viMod, enMod]) => {
        const viList = (viMod.default ?? viMod) as RawCompactEmoji[];
        const enList = (enMod.default ?? enMod) as RawCompactEmoji[];
        const enByHex = new Map<string, RawCompactEmoji>();
        for (const item of enList) {
          enByHex.set(item.hexcode, item);
        }

        const entries: EmojiEntry[] = [];
        for (const item of viList) {
          if (item.group == null || !VALID_GROUPS.has(item.group) || !item.unicode) {
            continue;
          }
          const en = enByHex.get(item.hexcode);
          const parts: string[] = [];
          if (item.label) parts.push(item.label);
          if (item.tags) parts.push(...item.tags);
          if (en?.label) parts.push(en.label);
          if (en?.tags) parts.push(...en.tags);
          if (item.emoticon) {
            parts.push(...(Array.isArray(item.emoticon) ? item.emoticon : [item.emoticon]));
          }

          entries.push({
            emoji: item.unicode,
            label: item.label || en?.label || item.unicode,
            group: item.group,
            searchText: normalizeSearch(parts.join(' ')),
          });
        }
        return entries;
      })
      .catch((err) => {
        cachedDatasetPromise = null;
        throw err;
      });
  }
  return cachedDatasetPromise;
}

export function searchEmojis(dataset: EmojiEntry[], rawQuery: string, limit = 160): EmojiEntry[] {
  const q = normalizeSearch(rawQuery.trim());
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  const results: EmojiEntry[] = [];
  for (const entry of dataset) {
    if (entry.emoji === rawQuery.trim() || tokens.every((t) => entry.searchText.includes(t))) {
      results.push(entry);
      if (results.length >= limit) break;
    }
  }
  return results;
}

export function getRecentEmojis(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return DEFAULT_RECENT_EMOJIS;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string' && x.length > 0)) {
      return parsed.slice(0, MAX_RECENT_EMOJIS);
    }
  } catch {
    // Ignore storage errors (private browsing, SSR, etc.)
  }
  return DEFAULT_RECENT_EMOJIS;
}

export function recordRecentEmoji(emoji: string): string[] {
  const current = getRecentEmojis();
  const next = [emoji, ...current.filter((e) => e !== emoji)].slice(0, MAX_RECENT_EMOJIS);
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
