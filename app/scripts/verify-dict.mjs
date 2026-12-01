// EngSpeak: Doc/Dictionary(dict-*.md + common-words.md) 단일 원본 커버리지 게이트.
// 사용: node scripts/verify-dict.mjs [--strict]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const DIR = join(ROOT, 'Doc', 'Dictionary');
const DATA = join(here, '..', 'public', 'data');
const strict = process.argv.includes('--strict');

const words = new Set();
for (const f of readdirSync(DIR).filter((n) => /^dict-.*\.md$/.test(n))) {
  for (const line of readFileSync(join(DIR, f), 'utf8').replace(/\r\n/g, '\n').split('\n')) {
    const m = line.match(/^###\s+(.+)$/);
    if (!m) continue;
    const head = m[1].trim(); const bar = head.indexOf('|');
    const w = (bar >= 0 ? head.slice(0, bar) : head).trim().toLowerCase();
    if (w) words.add(w);
  }
}
const commonPath = join(DIR, 'common-words.md');
if (existsSync(commonPath)) {
  for (const line of readFileSync(commonPath, 'utf8').replace(/\r\n/g, '\n').split('\n')) {
    const m = line.match(/^\|\s*([^|]+?)\s*\|/);
    if (m && m[1] && m[1] !== '표제어' && !/^-+$/.test(m[1])) words.add(m[1].toLowerCase());
  }
}
const exceptionsPath = join(DIR, 'dict-exceptions.json');
const EXCLUDE = existsSync(exceptionsPath) ? (JSON.parse(readFileSync(exceptionsPath, 'utf8')).exclude ?? {}) : {};

const stop = new Set('a an the and or but to of in on at for with is are was were be been being it this that these those i you he she we they me him her us them my your his its our their do does did have has had will would can could should may might must not no yes so if then than as by from up down out off over into about just very too also'.split(' '));
const irregular = { got:'get', gotten:'get', came:'come', went:'go', found:'find', made:'make', took:'take', given:'give', saw:'see', drew:'draw', knew:'know', thought:'think', told:'tell', said:'say', felt:'feel', left:'leave', kept:'keep', brought:'bring', bought:'buy', began:'begin', ran:'run', wrote:'write', spoke:'speak', paid:'pay', sent:'send', built:'build', spent:'spend', won:'win', lost:'lose', held:'hold', stood:'stand', understood:'understand', became:'become', chose:'choose', drove:'drive', ate:'eat', drank:'drink', fell:'fall', forgot:'forget', gone:'go', been:'be', was:'be', were:'be', has:'have', had:'have', does:'do', did:'do', done:'do', better:'good', best:'good', worse:'bad', worst:'bad', children:'child', people:'person', men:'man', women:'woman', feet:'foot', teeth:'tooth', lives:'life', wives:'wife', knives:'knife', leaves:'leaf', halves:'half' };
const base0 = (w) => w.replace(/['’]s$/, '').replace(/n['’]t$/, '').replace(/['’](re|ll|ve|d|m)$/, '').replace(/['’]$/, '');
const stem = (w) => {
  const out = new Set([w]);
  const seeds = [base0(w)];
  if (irregular[w]) seeds.push(irregular[w]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const x of [...out, ...seeds]) {
      const add = (v) => { if (v && !out.has(v)) { out.add(v); changed = true; } };
      if (irregular[x]) add(irregular[x]);
      if (x.endsWith('ies')) add(x.slice(0, -3) + 'y');
      if (x.endsWith('ied')) add(x.slice(0, -3) + 'y');
      if (x.endsWith('es')) add(x.slice(0, -2));
      if (x.endsWith('s')) add(x.slice(0, -1));
      if (x.endsWith('ing')) { const b = x.slice(0, -3); add(b); add(b + 'e'); }
      if (x.endsWith('ed')) { const b = x.slice(0, -2); add(b); add(b + 'e'); }
      const dbl = x.match(/(.)\1(ed|ing)$/);
      if (dbl) add(x.slice(0, -(dbl[2].length + 1)));
      if (x.endsWith('est')) add(x.slice(0, -3));
      if (x.endsWith('er')) add(x.slice(0, -2));
      if (x.endsWith('ly')) add(x.slice(0, -2));
    }
  }
  return out;
};

const tokens = new Set();
const add = (s) => {
  if (!s) return;
  for (const m of String(s).matchAll(/[A-Za-z][A-Za-z'’-]*/g)) {
    const w = m[0].toLowerCase().replace(/[’]/g, "'");
    if (w.length < 2 || stop.has(w)) continue;
    if (/['-]/.test(w)) continue; // 계약·소유격·복합어는 표제어 단위가 아님
    tokens.add(w);
  }
};
for (let v = 1; v <= 12; v++) {
  let lessons; try { lessons = JSON.parse(readFileSync(join(DATA, `lessons-vol${v}.json`), 'utf8')); } catch { continue; }
  for (const l of lessons) {
    for (const d of l.dialogs ?? []) for (const t of d.turns ?? []) add(t.en);
    for (const c of [...(l.core?.required ?? []), ...(l.core?.expanded ?? [])]) add(c.text ?? c.en);
    for (const w of l.vocab ?? []) { add(w.term); add(w.example); }
    for (const r of l.roleplays ?? []) { add(r.partner); add(r.example); }
    if (l.studyPractice) { add(l.studyPractice.model); l.studyPractice.answers.forEach(add); l.studyPractice.pronunciationTargets.forEach(add); }
  }
}
const missing = [...tokens].filter((w) => !EXCLUDE[w] && ![...stem(w)].some((c) => words.has(c)));
console.log(`dict headwords=${words.size} tokens=${tokens.size} missing=${missing.length}`);
for (const w of missing.slice(0, 80)) console.log('  ' + w);
if (strict && missing.length) process.exitCode = 1;
