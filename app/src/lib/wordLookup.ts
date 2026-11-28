export type WordToken = { text: string; start: number; end: number };

type Branch<T> = { children: Map<string, Branch<T>>; entry?: T };
type Lexicon<T> = { root: Branch<T>; longest: number };

export function tokenizeWords(text: string): WordToken[] {
  const words = /[\p{L}\p{M}\p{N}]+(?:['’ʼ\-‐‑][\p{L}\p{M}\p{N}]+)*/gu;
  return Array.from(text.matchAll(words), (match) => ({
    text: match[0],
    start: match.index,
    end: match.index + match[0].length,
  }));
}

export function wordKey(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[’ʼ]/g, "'").replace(/[‐‑]/g, '-');
}

export function createLexicon<T>(rows: Iterable<readonly [string, T]>): Lexicon<T> {
  const root: Branch<T> = { children: new Map() };
  let longest = 0;
  for (const [term, entry] of rows) {
    const words = tokenizeWords(term);
    if (!words.length) continue;
    let branch = root;
    for (const word of words) {
      const key = wordKey(word.text);
      let next = branch.children.get(key);
      if (!next) {
        next = { children: new Map() };
        branch.children.set(key, next);
      }
      branch = next;
    }
    branch.entry ??= entry;
    longest = Math.max(longest, words.length);
  }
  return { root, longest };
}

const irregular = new Map<string, string>([
  ['bought', 'buy'], ['brought', 'bring'], ['came', 'come'], ['did', 'do'],
  ['done', 'do'], ['drove', 'drive'], ['driven', 'drive'], ['fell', 'fall'],
  ['felt', 'feel'], ['found', 'find'], ['gave', 'give'], ['given', 'give'],
  ['gone', 'go'], ['got', 'get'], ['gotten', 'get'], ['had', 'have'],
  ['heard', 'hear'], ['kept', 'keep'], ['knew', 'know'], ['left', 'leave'],
  ['lent', 'lend'], ['lost', 'lose'], ['made', 'make'], ['met', 'meet'],
  ['paid', 'pay'], ['ran', 'run'], ['rose', 'rise'], ['said', 'say'],
  ['saw', 'see'], ['seen', 'see'], ['sent', 'send'], ['sold', 'sell'],
  ['spoke', 'speak'], ['taken', 'take'], ['thought', 'think'], ['told', 'tell'],
  ['took', 'take'], ['went', 'go'], ['wrote', 'write'], ['written', 'write'],
]);
const possessives = new Set(['my', 'your', 'his', 'her', 'its', 'our', 'their']);
const objects = new Set(['me', 'you', 'him', 'her', 'it', 'us', 'them']);
const particles = new Set(['away', 'back', 'down', 'in', 'off', 'on', 'out', 'over', 'through', 'up']);

function alternatives(word: string, inPhrase: boolean): string[] {
  const forms: string[] = [];
  const base = irregular.get(word);
  if (base) forms.push(base);
  if (inPhrase && (possessives.has(word) || word.endsWith("'s"))) forms.push("someone's");
  if (word.length > 3 && /(?:ies|ied)$/.test(word)) forms.push(word.slice(0, -3) + 'y');
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) forms.push(word.slice(0, -1));
  if (word.length > 4 && word.endsWith('es')) forms.push(word.slice(0, -2));
  if (word.length > 4 && /(?:ing|ed)$/.test(word)) {
    const stem = word.slice(0, word.endsWith('ing') ? -3 : -2);
    forms.push(stem, stem + 'e');
    if (/(.)\1$/.test(stem)) forms.push(stem.slice(0, -1));
  }
  return forms;
}

// A displayed chunk boundary belongs to the same sentence. Actual punctuation ends a match.
function joined(text: string, left: WordToken, right: WordToken): boolean {
  return /^(?:\s+|\s+\/\s+)$/.test(text.slice(left.end, right.start));
}

function matchBranch<T>(branch: Branch<T>, keys: string[], allowVariants: boolean, offset = 0): T | undefined {
  if (offset === keys.length) return branch.entry;
  const word = keys[offset];
  const forms = allowVariants ? [word, ...alternatives(word, keys.length > 1)] : [word];
  for (const form of forms) {
    const next = branch.children.get(form);
    if (!next) continue;
    const entry = matchBranch(next, keys, allowVariants, offset + 1);
    if (entry !== undefined) return entry;
  }
  return undefined;
}

export function findWord<T>(lexicon: Lexicon<T>, text: string, words: WordToken[], index: number): T | undefined {
  if (!words[index]) return undefined;
  let first = index;
  let last = index;
  while (first > 0 && joined(text, words[first - 1], words[first])) first--;
  while (last + 1 < words.length && joined(text, words[last], words[last + 1])) last++;
  const keys = words.map((word) => wordKey(word.text));

  for (let length = Math.min(lexicon.longest, last - first + 1); length >= 1; length--) {
    let inflectedMatch: T | undefined;
    const start = Math.max(first, index - length + 1);
    const end = Math.min(index, last - length + 1);
    for (let i = start; i <= end; i++) {
      const phrase = keys.slice(i, i + length);
      const exact = matchBranch(lexicon.root, phrase, false);
      if (exact !== undefined) return exact;
      inflectedMatch ??= matchBranch(lexicon.root, phrase, true);
    }
    if (inflectedMatch !== undefined) return inflectedMatch;
    if (length === 2) {
      // Match a phrasal verb from either end of a form such as "pick me up".
      for (const i of [index, index - 2]) {
        if (i < first || i + 2 > last || !objects.has(keys[i + 1]) || !particles.has(keys[i + 2])) continue;
        const entry = matchBranch(lexicon.root, [keys[i], keys[i + 2]], true);
        if (entry !== undefined) return entry;
      }
    }
  }
  return undefined;
}
