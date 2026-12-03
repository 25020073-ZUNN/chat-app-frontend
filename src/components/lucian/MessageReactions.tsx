/* Lucian UX/UI Prompt #077 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#077 */
import { useEffect, useRef, useState } from 'react';
import { Plus, SmilePlus } from 'lucide-react';
import type { ReactionSummary } from '../../types/chat';
import { QUICK_REACTIONS } from '../../utils/emojiData';
import { EmojiPicker } from './EmojiPicker';
import './MessageReactions.css';

interface MessageReactionsProps {
  reactions: ReactionSummary[];
  currentUsername: string | null;
  isMine: boolean;
  onReact: (emoji: string) => void;
}

export function MessageReactions({
  reactions,
  currentUsername,
  isMine,
  onReact,
}: MessageReactionsProps) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [poppedEmoji, setPoppedEmoji] = useState<string | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const addBtnRef = useRef<HTMLButtonElement | null>(null);
  const quickBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Close popover on outside pointerdown or Escape
  useEffect(() => {
    if (!open) return;

    function handleOutside(e: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setExpanded(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        setExpanded(false);
        addBtnRef.current?.focus();
      }
    }

    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  function handlePick(emoji: string) {
    setPoppedEmoji(emoji);
    setOpen(false);
    setExpanded(false);
    onReact(emoji);
  }

  function handleQuickKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const btns = quickBtnRefs.current.filter((b): b is HTMLButtonElement => b !== null);
    const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (idx < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      const next = (idx + delta + btns.length) % btns.length;
      btns[next]?.focus();
    }
  }

  const myActiveEmoji = currentUsername
    ? (reactions.find((r) => r.usernames.includes(currentUsername))?.emoji ?? null)
    : null;

  return (
    <div
      ref={wrapRef}
      className={`ux u077-wrap ${isMine ? 'is-mine' : ''} ${
        reactions.length > 0 ? 'has-reactions' : 'is-empty'
      }`}
      role="group"
      aria-label="Biểu cảm tin nhắn"
      onClick={(e) => e.stopPropagation()}
    >
      {reactions.map((item) => {
        const reactedByMe = Boolean(currentUsername && item.usernames.includes(currentUsername));
        const tooltip = item.usernames.join(', ');
        return (
          <button
            key={item.emoji}
            type="button"
            className={`u077-chip ${poppedEmoji === item.emoji ? 'pop' : ''}`}
            aria-pressed={reactedByMe}
            aria-label={`${item.emoji}, ${item.count} người${reactedByMe ? ', bao gồm bạn' : ''}`}
            title={tooltip}
            onClick={() => handlePick(item.emoji)}
          >
            <span aria-hidden="true">{item.emoji}</span>
            <b>{item.count}</b>
          </button>
        );
      })}

      <button
        ref={addBtnRef}
        type="button"
        className="u077-add"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Thêm biểu cảm"
        title="Thêm biểu cảm"
        onClick={() => {
          setOpen((prev) => {
            if (prev) setExpanded(false);
            return !prev;
          });
        }}
      >
        <SmilePlus size={14} aria-hidden="true" />
      </button>

      {open && (
        <div
          className={`u077-pop ${expanded ? 'is-expanded' : ''}`}
          role="dialog"
          aria-label="Chọn biểu cảm"
        >
          {expanded ? (
            <EmojiPicker
              onSelect={handlePick}
              onClose={() => {
                setOpen(false);
                setExpanded(false);
                addBtnRef.current?.focus();
              }}
            />
          ) : (
            <div className="u077-bar" onKeyDown={handleQuickKeyDown}>
              {QUICK_REACTIONS.map((item, idx) => (
                <button
                  key={item.emoji}
                  ref={(el) => {
                    quickBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  className="u077-e"
                  aria-label={item.label}
                  aria-pressed={myActiveEmoji === item.emoji}
                  title={item.label}
                  onClick={() => handlePick(item.emoji)}
                >
                  {item.emoji}
                </button>
              ))}
              <button
                type="button"
                className="u077-more"
                aria-label="Chọn emoji khác"
                title="Chọn emoji khác"
                onClick={() => setExpanded(true)}
              >
                <Plus size={15} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
