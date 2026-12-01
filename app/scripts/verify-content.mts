import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { toSearchLesson } from './search-index.mts';
import { buildAudioCatalog } from './audio-catalog.mts';
import { readCommonWordsMd } from './common-words.mts';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = join(HERE, '..', 'public', 'data');
const DOC = join(HERE, '..', '..', 'Doc');
const errors = [];
const lessons = [];
const volumes = [];
const sourcePaths = new Set();

for (let vol = 1; vol <= 12; vol++) {
  const file = join(DATA, `lessons-vol${vol}.json`);
  const rows = JSON.parse(readFileSync(file, 'utf8'));
  volumes.push(rows);
  if (rows.length !== 20) errors.push(`vol${vol}: ${rows.length} lessons`);
  const sources = readdirSync(join(DOC, 'Markdown', `vol${vol}`)).filter((name) => name.endsWith('.md'));
  for (const name of sources) sourcePaths.add(`Markdown/vol${vol}/${name}`);
  rows.forEach((lesson, index) => {
    const no = String(index + 1).padStart(2, '0');
    const id = `vol${vol}-${no}`;
    if (lesson.id !== id || lesson.vol !== vol || lesson.no !== index + 1 || lesson.level !== Math.ceil(vol / 3)) errors.push(`${id}: invalid lesson identity or level`);
    if (sources.filter((name) => name.startsWith(`vol${vol}_${no}_`)).length !== 1) errors.push(`${id}: invalid source filename`);
    lessons.push(lesson);
  });
}

const curriculum = readFileSync(join(DOC, 'curriculum.md'), 'utf8');
const referencedPaths = Array.from(curriculum.matchAll(/\((Markdown\/vol\d+\/[^)#]+\.md)(?:#[^)]*)?\)/g), (match) => match[1]);
if (referencedPaths.length !== 240 || new Set(referencedPaths).size !== 240 || sourcePaths.size !== 240) errors.push('curriculum: expected 240 unique lesson links and sources');
for (const path of referencedPaths) if (!sourcePaths.has(path)) errors.push(`curriculum: missing ${path}`);
for (const path of sourcePaths) if (!referencedPaths.includes(path)) errors.push(`curriculum: missing link for ${path}`);

const grammar = readFileSync(join(DOC, 'Grammar', 'README.md'), 'utf8');
const grammarIds = new Set(Array.from(grammar.matchAll(/^\|\s*(G\d{2})\s*\|/gm), (match) => match[1]));
const meta = JSON.parse(readFileSync(join(DATA, 'lessons-meta.json'), 'utf8'));
if (meta.length !== 240) errors.push(`meta: ${meta.length} entries`);
const expectedMeta = lessons.map(({ id, vol, no, level, titleKo, titleEn }) => ({ id, vol, no, level, titleKo, titleEn }));
if (!isDeepStrictEqual(meta, expectedMeta)) errors.push('meta: differs from lesson index');

const words = JSON.parse(readFileSync(join(DATA, 'word-index.json'), 'utf8'));
const commonWords = JSON.parse(readFileSync(join(DATA, 'common-words.json'), 'utf8'));
if (!isDeepStrictEqual(commonWords, readCommonWordsMd(join(DOC, 'Dictionary')))) errors.push('common words: differs from the dictionary source');

// 공통 사전 md 검증: 표제어 중복·IPA·뜻 누락과 표기 혼용(ASCII r, 길이부호, DRESS e)을 막는다.
const dictDir = join(DOC, 'Dictionary');
const dictTerms = new Map<string, string>();
for (const name of readdirSync(dictDir).filter((file) => /^dict-[a-z]\.md$/.test(file))) {
  const text = readFileSync(join(dictDir, name), 'utf8').replace(/\r\n/g, '\n');
  for (const block of text.split(/^### /m).slice(1)) {
    const lines = block.split('\n');
    const head = lines[0];
    const bar = head.indexOf('|');
    const term = (bar >= 0 ? head.slice(0, bar) : head).trim();
    const ipa = bar >= 0 ? head.slice(bar + 1).trim() : '';
    const key = term.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'");
    if (!term || !ipa) errors.push(`dictionary: invalid entry ${name}:${term}`);
    if (dictTerms.has(key)) errors.push(`dictionary: duplicate ${term}`);
    dictTerms.set(key, ipa);
    if (!lines.some((line) => /^\d+\.\s+/.test(line))) errors.push(`dictionary: no sense ${term}`);
    if (/r/.test(ipa)) errors.push(`dictionary: ASCII r in ${term}`);
    if (/ː/.test(ipa)) errors.push(`dictionary: length mark in ${term}`);
    if (/e(?!ɪ)/.test(ipa)) errors.push(`dictionary: e not before ɪ in ${term}`);
  }
}
const commonMd = readFileSync(join(dictDir, 'common-words.md'), 'utf8').replace(/\r\n/g, '\n');
for (const line of commonMd.split('\n')) {
  if (!line.trim().startsWith('|') || /^\|\s*(표제어|---)/.test(line.trim())) continue;
  const term = line.trim().replace(/^\||\|$/g, '').split('|')[0]?.trim();
  if (!term) continue;
  const key = term.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'");
  if (!dictTerms.has(key)) errors.push(`dictionary: common word missing ${term}`);
}

const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
const indexed = new Set();
for (const [term, references] of Object.entries(words)) {
  for (const { lessonId, vocabIndex } of references) {
    const key = `${lessonId}:${vocabIndex}`;
    if (indexed.has(key) || byId.get(lessonId)?.vocab?.[vocabIndex]?.term !== term) errors.push(`word index: ${term} at ${key}`);
    indexed.add(key);
  }
}
const vocabCount = lessons.reduce((sum, lesson) => sum + (lesson.vocab?.length ?? 0), 0);
if (indexed.size !== vocabCount) errors.push(`word index: ${indexed.size} of ${vocabCount} references`);

const search = JSON.parse(readFileSync(join(DATA, 'expression-index.json'), 'utf8'));
if (!isDeepStrictEqual(search, lessons.map(toSearchLesson))) errors.push('expression index: lesson metadata, text, or location differs from the generated lessons');

const audio = JSON.parse(readFileSync(join(DATA, 'offline-audio.json'), 'utf8'));
if (!isDeepStrictEqual(audio, buildAudioCatalog(volumes, DATA, join(DATA, '..', 'tts')))) errors.push('offline audio catalog: differs from the available lesson audio');

const requiredGoals = ['과 ID', '핵심 문법', '상황 검색어', '말하기 목표'];
for (const l of lessons) {
  const at = `${l.id}`;
  for (const k of requiredGoals) if (!l.goals?.[k]) errors.push(`${at}: goal ${k} missing`);
  const referencedGrammar = (l.goals?.['핵심 문법'] ?? '').match(/\bG\d{2}\b/g);
  if (!referencedGrammar?.length || referencedGrammar.some((id) => !grammarIds.has(id))) errors.push(`${at}: invalid grammar ID`);
  if (!Array.isArray(l.dialogs) || l.dialogs.length < 2 || l.dialogs.length > 6) { errors.push(`${at}: dialogs ${l.dialogs?.length}`); continue; }
  const basicDialogs = l.dialogs.filter((d) => d.kind === 'basic');
  const appliedDialogs = l.dialogs.filter((d) => d.kind === 'applied');
  if (basicDialogs.length < 1 || appliedDialogs.length < 1) errors.push(`${at}: need basic and applied dialogues`);
  const firstApplied = l.dialogs.findIndex((d) => d.kind === 'applied');
  const lastBasic = l.dialogs.map((d) => d.kind).lastIndexOf('basic');
  if (firstApplied >= 0 && lastBasic > firstApplied) errors.push(`${at}: invalid dialogue order`);
  for (const d of l.dialogs) {
    if (!d.context && !d.title) errors.push(`${at}: ${d.kind} context missing`);
    if (d.turns.length < 6 || d.turns.length > 8) errors.push(`${at}: ${d.kind} turns ${d.turns.length}`);
    d.turns.forEach((t, i) => {
      const first = d.turns[0].speaker;
      const expected = i % 2 === 0 ? first : (first === 'A' ? 'B' : 'A');
      if (t.speaker !== expected) errors.push(`${at}: ${d.kind} speaker ${i + 1}`);
      if (!t.en || !t.ko) errors.push(`${at}: ${d.kind} turn ${i + 1} empty`);
      if (!Array.isArray(t.chunks) || !t.chunks.length) errors.push(`${at}: ${d.kind} turn ${i + 1} chunks`);
    });
  }
  if (l.core?.required?.length !== 4) errors.push(`${at}: required core ${l.core?.required?.length}`);
  const expanded = l.core?.expanded?.length ?? 0;
  if (expanded < 6 || expanded > 8) errors.push(`${at}: expanded core ${expanded}`);
  for (const c of [...(l.core?.required ?? []), ...(l.core?.expanded ?? [])]) {
    if (!c.en || !c.text || !c.ko) errors.push(`${at}: core empty`);
  }
  if (!Array.isArray(l.vocab) || l.vocab.length < 10 || l.vocab.length > 15) errors.push(`${at}: vocab ${l.vocab?.length}`);
  for (const v of l.vocab ?? []) {
    if (!v.term || !v.ipa || !v.meaning || !v.example || !v.translation) errors.push(`${at}: vocab incomplete ${v.term}`);
  }
  for (const key of ['대화 문장', '문장 구조', '뜻과 어순', '바꿔 말하기']) {
    if (!l.structure?.[key]) errors.push(`${at}: structure ${key} missing`);
  }
  if (!l.pronunciation) errors.push(`${at}: pronunciation missing`);
  if (!l.studyPractice?.model || !l.studyPractice.answers?.length || !l.studyPractice.pronunciationTargets?.length) errors.push(`${at}: independent structure or pronunciation practice missing`);
  if (l.review?.questions?.length !== 4) errors.push(`${at}: review questions ${l.review?.questions?.length}`);
  if (l.review?.questions?.[0]?.choices?.length !== 4) errors.push(`${at}: first review choices`);
  if (l.review?.answers?.length !== 4) errors.push(`${at}: review answers ${l.review?.answers?.length}`);
  if (!Array.isArray(l.roleplays) || l.roleplays.length < 2 || l.roleplays.length > 3) errors.push(`${at}: roleplays ${l.roleplays?.length}`);
  for (const r of l.roleplays ?? []) {
    if (!r.title || !r.partner || !r.hint || !r.example || !r.check) errors.push(`${at}: roleplay incomplete`);
  }
}

const summary = lessons.reduce((a, l) => {
  a.vol[l.vol] = (a.vol[l.vol] ?? 0) + 1;
  return a;
}, { vol: {} });

console.log(JSON.stringify({
  lessons: lessons.length,
  vols: summary.vol,
  errors: errors.length,
  samples: errors.slice(0, 30),
}, null, 2));
if (errors.length) process.exit(1);

