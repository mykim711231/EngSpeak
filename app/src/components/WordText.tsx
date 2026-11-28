import { Fragment } from 'react';
import { tokenizeWords, type WordToken } from '../lib/wordLookup';
import type { Vocab } from '../types/lesson';

export type WordSelection = { trigger: HTMLButtonElement } & ({ text: string; words: WordToken[]; index: number } | { entry: Vocab });

export default function WordText({ text, className, onSelect }: {
  text: string;
  className?: string;
  onSelect: (selection: WordSelection) => void;
}) {
  const words = tokenizeWords(text);
  return (
    <p lang="en" className={className}>
      {words.map((word, index) => (
        <Fragment key={word.start}>
          {text.slice(words[index - 1]?.end ?? 0, word.start)}
          <button
            type="button"
            aria-haspopup="dialog"
            className="inline cursor-pointer rounded-sm text-left hover:bg-brand-50 hover:text-brand-700 hover:underline focus-visible:bg-brand-50"
            onClick={(event) => onSelect({ text, words, index, trigger: event.currentTarget })}
          >
            {word.text}
          </button>
        </Fragment>
      ))}
      {text.slice(words[words.length - 1]?.end ?? 0)}
    </p>
  );
}
