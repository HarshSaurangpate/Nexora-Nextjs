'use client';

import React from 'react';

const CHAT_EMOJIS = [
  '👍',
  '❤️',
  '🎉',
  '🚀',
  '💡',
  '👏',
  '✅',
  '❓',
  '🔥',
  '🤝',
  '💻',
  '👀',
];

export default function EmojiPicker({
  onSelect,
}: {
  onSelect: (emoji: string) => void;
}) {
  return (
    <div
      className="grid grid-cols-6 gap-1 p-2 bg-[var(--nx-elevated)] rounded-xl border border-[var(--nx-border)] shadow-2xl w-52"
      role="menu"
      aria-label="Emoji picker"
    >
      {CHAT_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => onSelect(emoji)}
          className="w-7 h-7 rounded-lg hover:bg-[var(--nx-pill-bg)] flex items-center justify-center text-base transition-colors"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
