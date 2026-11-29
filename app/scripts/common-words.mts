import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Vocab } from '../src/types/lesson';

type MdEntry = { term: string; reading: string; etymologies: string[]; senses: string[] };

/** Doc/Dictionary/dict-*.md → 표제어별 공통 사전. 예문은 사용하지 않는다. */
export function readCommonWordsMd(dir: string): Record<string, Vocab[]> {
  const groups = new Map<string, MdEntry>();
  for (const file of readdirSync(dir).filter((name) => /^dict-[a-z]\.md$/.test(name)).sort()) {
    let current: MdEntry | null = null;
    for (const line of readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n').split('\n')) {
      const heading = line.match(/^###\s+(.+?)\s*$/);
      if (heading) {
        const body = heading[1].trim();
        const bar = body.indexOf('|');
        const cut = bar >= 0 ? bar : body.indexOf(' ');
        const term = cut >= 0 ? body.slice(0, cut).trim() : body;
        const reading = cut >= 0 ? body.slice(cut + 1).trim() : '';
        current = groups.get(term) ?? { term, reading, etymologies: [], senses: [] };
        if (!current.reading && reading) current.reading = reading;
        groups.set(term, current);
        continue;
      }
      if (!current) continue;
      const etymology = line.match(/^-\s*어원\s*[:：]\s*(.+)$/);
      if (etymology) current.etymologies.push(etymology[1].trim());
      const sense = line.match(/^\d+\.\s+(.+)$/);
      if (sense) {
        const value = sense[1].replace(/^\[[^\]]+\]\s*/, '').trim();
        if (value && !current.senses.includes(value)) current.senses.push(value);
      }
    }
  }
  const out: Record<string, Vocab[]> = {};
  for (const entry of groups.values()) {
    if (!entry.senses.length) continue;
    out[entry.term] = entry.senses.map((meaning) => ({
      term: entry.term,
      ipa: entry.reading,
      meaning,
      example: '',
      translation: '',
      ...(entry.etymologies[0] ? { etymology: entry.etymologies[0] } : {}),
    }));
  }
  if (!Object.keys(out).length) throw new Error(`No dictionary entries in ${dir}`);
  return out;
}
