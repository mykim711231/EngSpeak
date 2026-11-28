import { audioTexts, normalizeAudioText } from './audio-catalog.mts';

const quoted = (text) => Array.from(text.matchAll(/`([^`]+)`/g), (match) => match[1]);
const plain = (text) => normalizeAudioText(text.replace(/[`*]/g, '').replace(/\s+\/\s+/g, ' '));
const matchKey = (text) => plain(text).toLowerCase().replace(/[’ʼ]/g, "'").replace(/[^\p{L}\p{N}']+/gu, ' ').trim();

export function studyPractice(lesson, explicitPronunciation) {
  const model = plain(lesson.structure['대화 문장'] ?? '');
  const provided = quoted(lesson.structure['확인 예문'] ?? '');
  const embedded = quoted(lesson.structure['바꿔 말하기'] ?? '').filter((text) => /[.!?]$/.test(text) && text.split(/\s+/).length >= 3);
  const answers = [...new Set((provided.length ? provided : embedded).map(plain))];
  let pronunciationTargets = [...new Set(quoted(explicitPronunciation).map(plain))];

  if (!pronunciationTargets.length) {
    const entries = [...audioTexts([lesson])].map((text) => ({ text, key: matchKey(text) }));
    const matches = new Map();
    for (const example of quoted(lesson.pronunciation)) {
      if (!/[a-z]/i.test(example) || /^\//.test(example)) continue;
      const key = matchKey(example);
      const words = key.split(' ').length;
      const exact = entries.find((entry) => entry.key === key);
      const inContext = words > 1 && entries.find((entry) => ` ${entry.key} `.includes(` ${key} `));
      const match = exact || inContext;
      if (match) {
        const score = words * 2 + Number(!!exact);
        matches.set(match.text, Math.max(matches.get(match.text) ?? 0, score));
      }
    }
    pronunciationTargets = [...matches].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([text]) => text);
  }

  return { model, answers, pronunciationTargets };
}
