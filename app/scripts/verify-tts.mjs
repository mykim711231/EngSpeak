import { readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { audioFilename, audioTexts, selectAudioVolumes } from './audio-catalog.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = join(HERE, '..', 'public', 'data');
const TTS_DIR = join(HERE, '..', 'public', 'tts');
const MANIFEST = join(DATA, 'en-tts-manifest.json');

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  all: { type: 'boolean' }, vol: { type: 'string' },
} });
const volumes = selectAudioVolumes(DATA, values, positionals);
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const checked = new Map();
const summary = volumes.map((vol) => {
  const lessons = JSON.parse(readFileSync(join(DATA, `lessons-vol${vol}.json`), 'utf8'));
  const texts = audioTexts(lessons);
  const missing = [];
  for (const text of texts) {
    if (!checked.has(text)) {
      const file = audioFilename(text);
      const stats = manifest[text] === file ? statSync(join(TTS_DIR, file), { throwIfNoEntry: false }) : undefined;
      checked.set(text, !!(stats?.isFile() && stats.size > 0));
    }
    if (!checked.get(text)) missing.push(text);
  }
  return { vol, texts: texts.size, missing: missing.length, samples: missing.slice(0, 8) };
});
console.log(JSON.stringify({ volumes: summary, uniqueTexts: checked.size, missing: [...checked.values()].filter((valid) => !valid).length }, null, 2));
if (summary.some((row) => row.missing)) process.exitCode = 1;
