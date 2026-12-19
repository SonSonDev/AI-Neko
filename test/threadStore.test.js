import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// threadStore resolves its file from process.cwd() when it is imported, so each test run
// moves to a throw-away folder first. node:test runs every file in its own process: the
// chdir does not leak into other test files.
let workDir;
let previousCwd;
let importCount = 0;

// A new query string makes Node load a fresh copy of the module, which simulates a restart.
const freshStore = () => import(`../src/discord/threadStore.js?restart=${importCount++}`);

before(async () => {
  previousCwd = process.cwd();
  workDir = await mkdtemp(path.join(tmpdir(), 'ai-neko-test-'));
  process.chdir(workDir);
});

after(async () => {
  process.chdir(previousCwd);
  await rm(workDir, { recursive: true, force: true });
});

test('an unknown thread is not tracked, and a missing file is not an error', async () => {
  const store = await freshStore();
  assert.equal(await store.isTrackedThread('t-unknown'), false);
});

test('an added thread is tracked and written to data/threads.json', async () => {
  const store = await freshStore();
  await store.addThread('t-1');
  assert.equal(await store.isTrackedThread('t-1'), true);
  const onDisk = JSON.parse(await readFile(path.join(workDir, 'data', 'threads.json'), 'utf8'));
  assert.deepEqual(onDisk, ['t-1']);
});

test('tracked threads survive a restart', async () => {
  const first = await freshStore();
  await first.addThread('t-2');
  const second = await freshStore();
  assert.equal(await second.isTrackedThread('t-1'), true);
  assert.equal(await second.isTrackedThread('t-2'), true);
});

test('adding the same thread twice stores it once', async () => {
  const store = await freshStore();
  await store.addThread('t-3');
  await store.addThread('t-3');
  const onDisk = JSON.parse(await readFile(path.join(workDir, 'data', 'threads.json'), 'utf8'));
  assert.equal(onDisk.filter((id) => id === 't-3').length, 1);
});
