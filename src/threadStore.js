import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'threads.json');

let threadIds = new Set();
let loaded = false;

async function ensureLoaded() {
  if (loaded) return;
  await mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await readFile(STORE_PATH, 'utf8');
    threadIds = new Set(JSON.parse(raw));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    threadIds = new Set();
  }
  loaded = true;
}

async function persist() {
  await writeFile(STORE_PATH, JSON.stringify([...threadIds], null, 2));
}

export async function addThread(threadId) {
  await ensureLoaded();
  threadIds.add(threadId);
  await persist();
}

export async function isTrackedThread(threadId) {
  await ensureLoaded();
  return threadIds.has(threadId);
}
