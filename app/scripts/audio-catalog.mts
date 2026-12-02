import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const normalizeAudioText = (text) => text.replace(/\s+/g, ' ').trim();
// 음성·포맷이 바뀌면 이 값을 올린다. 파일명이 바뀌므로 오프라인/서비스워커 캐시가 자동 무효화된다.
const AUDIO_REVISION = 'ava-1';
export const B_AUDIO_REVISION = 'en-b-1';
export const B_VOICE = 'en-US-AndrewNeural';
export const audioFilename = (text) => `${createHash('sha1').update(`${AUDIO_REVISION}:${normalizeAudioText(text)}`).digest('hex').slice(0, 12)}.mp3`;
export const bAudioFilename = (text) => `${createHash('sha1').update(`${B_AUDIO_REVISION}:${normalizeAudioText(text)}`).digest('hex').slice(0, 12)}.mp3`;

export function selectAudioVolumes(dataDirectory, options, positionals) {
  if (positionals.length > 1 || (options.vol && positionals.length) || (options.all && (options.vol || positionals.length))) {
    throw new Error('Specify either --all or a single volume number.');
  }
  const available = readdirSync(dataDirectory).flatMap((file) => {
    const match = /^lessons-vol([1-9]\d*)\.json$/.exec(file);
    return match ? [Number(match[1])] : [];
  }).sort((a, b) => a - b);
  if (!available.length) throw new Error('Build the lesson data before preparing audio.');
  if (options.all) return available;
  const volume = Number(options.vol ?? positionals[0] ?? 1);
  if (!available.includes(volume)) throw new Error(`Unknown volume: ${volume}`);
  return [volume];
}

export function dialogueTexts(lessons, speaker) {
  const texts = new Set();
  for (const lesson of lessons) {
    for (const dialog of lesson.dialogs) {
      for (const turn of dialog.turns) {
        if (turn.speaker !== speaker) continue;
        const normalized = normalizeAudioText(turn.en);
        if (normalized) texts.add(normalized);
      }
    }
  }
  return texts;
}

export const bDialogueTexts = (lessons) => dialogueTexts(lessons, 'B');

export function loadGroupTexts(dataDirectory, lessonIds) {
  const path = join(dataDirectory, 'vocabulary-groups.json');
  if (!existsSync(path)) return {};
  try {
    const groups = JSON.parse(readFileSync(path, 'utf8'));
    return Object.fromEntries(Object.entries(groups).filter(([id]) => lessonIds.has(id)).map(([id, rows]) => [id, rows]));
  } catch {
    return {};
  }
}

export function audioTexts(lessons, groups = {}) {
  const texts = new Set();
  const add = (text) => {
    const normalized = normalizeAudioText(text);
    if (normalized) texts.add(normalized);
  };
  for (const lesson of lessons) {
    for (const group of groups[lesson.id] ?? []) for (const word of group.words ?? []) { add(word.term); add(word.example); }
    for (const dialog of lesson.dialogs) for (const turn of dialog.turns) add(turn.en);
    for (const line of [...lesson.core.required, ...lesson.core.expanded]) add(line.text);
    for (const word of lesson.vocab) { add(word.term); add(word.example); }
    for (const role of lesson.roleplays) { add(role.partner); add(role.example); }
    if (lesson.studyPractice) {
      add(lesson.studyPractice.model);
      lesson.studyPractice.answers.forEach(add);
      lesson.studyPractice.pronunciationTargets.forEach(add);
    }
  }
  return texts;
}

export function buildAudioCatalog(volumes, dataDirectory, audioDirectory) {
  const path = join(dataDirectory, 'en-tts-manifest.json');
  const bPath = join(dataDirectory, 'en-b-tts-manifest.json');
  const manifest = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const bManifest = existsSync(bPath) ? JSON.parse(readFileSync(bPath, 'utf8')) : {};
  const sizes = new Map();
  return volumes.map((lessons, index) => {
    const groups = loadGroupTexts(dataDirectory, new Set(lessons.map((lesson) => lesson.id)));
    const texts = audioTexts(lessons, groups);
    const bTexts = bDialogueTexts(lessons);
    const files = new Set();
    let available = 0;
    const addFile = (file) => {
      if (typeof file !== 'string' || !/^[a-f0-9]+\.mp3$/.test(file)) return;
      if (!sizes.has(file)) {
        const stats = statSync(join(audioDirectory, file), { throwIfNoEntry: false });
        sizes.set(file, stats?.isFile() ? stats.size : 0);
      }
      if (!sizes.get(file)) return;
      if (files.has(file)) return;
      available++;
      files.add(file);
    };
    for (const text of texts) addFile(manifest[text]);
    for (const text of bTexts) addFile(bManifest[text]);
    return {
      vol: index + 1,
      total: texts.size + bTexts.size,
      available,
      files: [...files],
      bytes: [...files].reduce((sum, file) => sum + sizes.get(file), 0),
    };
  });
}
