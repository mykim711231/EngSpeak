import { readFileSync } from 'node:fs';
import type { Vocab } from '../src/types/lesson';

export function readCommonWords(path: string): Record<string, Vocab[]> {
  const entries = new Map<string, Vocab[]>();
  const lines = readFileSync(path, 'utf8').split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    if (!line.startsWith('|') || /^\|\s*(표제어|---)/.test(line)) continue;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length !== 5 || cells.some((cell) => !cell)) throw new Error(`Invalid common word at ${path}:${index + 1}`);
    const [term, ipa, meaning, example, translation] = cells;
    const senses = entries.get(term) ?? [];
    if (senses.some((sense) => sense.meaning === meaning)) throw new Error(`Duplicate common meaning at ${path}:${index + 1}`);
    senses.push({ term, ipa, meaning, example, translation });
    entries.set(term, senses);
  }
  if (!entries.size) throw new Error(`No common words in ${path}`);
  return Object.fromEntries(entries);
}
