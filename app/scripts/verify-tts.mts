import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { audioFilename, audioTexts, bAudioFilename, bDialogueTexts, selectAudioVolumes } from './audio-catalog.mts';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = join(HERE, '..', 'public', 'data');
const TTS_DIR = join(HERE, '..', 'public', 'tts');
const MANIFEST = join(DATA, 'en-tts-manifest.json');
const B_MANIFEST = join(DATA, 'en-b-tts-manifest.json');

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  all: { type: 'boolean' }, vol: { type: 'string' }, b: { type: 'boolean' },
} });
const volumes = selectAudioVolumes(DATA, values, positionals);

function loadManifest(path) {
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
}

function verify(manifest, textsForVolume, filenameForText) {
  const checked = new Map();
  const summary = volumes.map((vol) => {
    const lessons = JSON.parse(readFileSync(join(DATA, `lessons-vol${vol}.json`), 'utf8'));
    const texts = textsForVolume(lessons);
    const missing = [];
    for (const text of texts) {
      if (!checked.has(text)) {
        const file = filenameForText(text);
        const stats = manifest[text] === file ? statSync(join(TTS_DIR, file), { throwIfNoEntry: false }) : undefined;
        checked.set(text, !!(stats?.isFile() && stats.size > 0));
      }
      if (!checked.get(text)) missing.push(text);
    }
    return { vol, texts: texts.size, missing: missing.length, samples: missing.slice(0, 8) };
  });
  return {
    volumes: summary,
    uniqueTexts: checked.size,
    missing: [...checked.values()].filter((valid) => !valid).length,
  };
}

const primary = values.b ? null : verify(loadManifest(MANIFEST), audioTexts, audioFilename);
const b = verify(loadManifest(B_MANIFEST), bDialogueTexts, bAudioFilename);

console.log(JSON.stringify(values.b ? { b } : { primary, b }, null, 2));
if (primary?.missing || b.missing) process.exitCode = 1;
