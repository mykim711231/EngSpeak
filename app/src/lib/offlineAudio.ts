const BASE = import.meta.env.BASE_URL;
const CACHE = 'engspeak-offline-audio-v1';
const FILE_TIMEOUT_MS = 20_000;
const WORKERS = 4;

export type AudioVolume = { vol: number; total: number; available: number; files: string[]; bytes: number };

export const offlineAudioSupported = () => typeof caches !== 'undefined';

export async function loadAudioCatalog(): Promise<AudioVolume[]> {
  const response = await fetch(`${BASE}data/offline-audio.json`);
  if (!response.ok) throw new Error('음원 목록을 불러올 수 없습니다.');
  return response.json() as Promise<AudioVolume[]>;
}

function savedUrl(file: string, vol: number): string {
  const url = new URL(`${BASE}tts/${file}`, window.location.origin);
  url.searchParams.set('volume', String(vol));
  return url.href;
}

function isAudio(response: Response): boolean {
  const type = response.headers.get('content-type')?.toLowerCase().split(';')[0] ?? '';
  return response.status === 200 && response.headers.get('content-length') !== '0'
    && (type.startsWith('audio/') || type === 'application/octet-stream');
}

export async function readStoredAudio(url: string): Promise<Blob | undefined> {
  if (!offlineAudioSupported()) return undefined;
  try {
    const response = await caches.match(url, { cacheName: CACHE, ignoreSearch: true });
    if (response && isAudio(response)) return await response.blob();
  } catch {
    // Local storage may be unavailable, even while online playback still works.
  }
  return undefined;
}

export async function getStoredAudioCounts(volumes: AudioVolume[]): Promise<Record<number, number>> {
  if (!await caches.has(CACHE)) return {};
  const cache = await caches.open(CACHE);
  const saved = new Set((await cache.keys()).map((request) => request.url));
  return Object.fromEntries(volumes.map((volume) => [
    volume.vol,
    volume.files.filter((file) => saved.has(savedUrl(file, volume.vol))).length,
  ]));
}

async function withVolumeLock<T>(vol: number, work: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (navigator.locks) return await navigator.locks.request(`${CACHE}:${vol}`, { signal }, work);
  return work();
}

async function storeFile(cache: Cache, url: string, signal: AbortSignal) {
  const request = new AbortController();
  const abort = () => request.abort();
  signal.addEventListener('abort', abort, { once: true });
  if (signal.aborted) abort();
  const timeout = window.setTimeout(abort, FILE_TIMEOUT_MS);
  try {
    // The query keeps explicit downloads out of the service worker playback cache.
    const response = await fetch(url, { cache: 'no-store', signal: request.signal });
    if (!isAudio(response)) throw new Error('유효한 MP3 응답이 아닙니다.');
    if (request.signal.aborted) throw new Error('다운로드가 중단됐습니다.');
    await cache.put(url, response);
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

export function downloadAudioVolume(volume: AudioVolume, signal: AbortSignal, onProgress: (saved: number) => void) {
  return withVolumeLock(volume.vol, async () => {
    const cache = await caches.open(CACHE);
    const saved = new Set((await cache.keys()).map((request) => request.url));
    const urls = volume.files.map((file) => savedUrl(file, volume.vol));
    const missing = urls.filter((url) => !saved.has(url));
    let savedCount = urls.length - missing.length;
    let next = 0;
    let outOfSpace = false;
    onProgress(savedCount);

    const worker = async () => {
      while (!signal.aborted && !outOfSpace && next < missing.length) {
        const url = missing[next++];
        try {
          await storeFile(cache, url, signal);
          savedCount++;
        } catch (error) {
          if (signal.aborted) return;
          if (error instanceof DOMException && error.name === 'QuotaExceededError') outOfSpace = true;
        }
        onProgress(savedCount);
      }
    };
    await Promise.all(Array.from({ length: WORKERS }, worker));
    return { saved: savedCount, outOfSpace };
  }, signal);
}

export function deleteStoredAudioVolume(vol: number, signal?: AbortSignal) {
  return withVolumeLock(vol, async () => {
    const cache = await caches.open(CACHE);
    const requests = (await cache.keys()).filter((request) => {
      const url = new URL(request.url);
      return url.origin === window.location.origin && url.pathname.startsWith(`${BASE}tts/`) && url.searchParams.get('volume') === String(vol);
    });
    await Promise.all(requests.map((request) => cache.delete(request)));
  }, signal);
}
