import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getFrameState, photoIdsNear, seeded } from '../src/utils/animationEngine.js';
import { buildTimeline, frameCount, isoDateFromExif, isoDateFromFilename, sceneIndexAt, sortPhotos } from '../src/utils/timelineUtils.js';

const settings = { title: '', openingMessage: '', closingMessage: '', transition: 0.5 };
const photo = (id, date = '', extra = {}) => ({ id, date, duration: 3, uploadIndex: Number(id), ...extra });

test('photos play back to back, 3 seconds each', () => {
  const t = buildTimeline([photo('1'), photo('2')], settings);
  assert.equal(t.duration, 6);
  assert.deepEqual(t.scenes.map((s) => [s.start, s.transition]), [[0, 0], [3, 0.5]]);
  assert.equal(frameCount(t, 30), 180);
});

test('titles add a scene only when they have text', () => {
  const t = buildTimeline([photo('1')], { ...settings, title: 'Hi', closingMessage: '  ' });
  assert.deepEqual(t.scenes.map((s) => s.type), ['opening', 'photo']);
});

test('long transitions never swallow a short photo', () => {
  const t = buildTimeline([photo('1'), photo('2', '', { duration: 1 })], { ...settings, transition: 2 });
  assert.equal(t.scenes[1].transition, 0.6);
});

test('sorting: undated last, same-day photos by time, edited dates win', () => {
  const list = [
    photo('1'),
    photo('2', '2026-05-01', { takenAt: '2026-05-01T18:00:00' }),
    photo('3', '2026-05-01', { takenAt: '2026-05-01T09:00:00' }),
    photo('4', '2020-01-01', { takenAt: '2026-12-01T09:00:00' }),
  ];
  assert.deepEqual(sortPhotos(list, 'oldest').map((p) => p.id), ['4', '3', '2', '1']);
  assert.deepEqual(sortPhotos(list, 'newest').map((p) => p.id), ['2', '3', '4', '1']);
  assert.deepEqual(sortPhotos(list, 'upload').map((p) => p.order), [1, 2, 3, 4]);
});

test('dates from metadata and filenames', () => {
  assert.equal(isoDateFromExif('2026:04:18 10:11:12'), '2026-04-18');
  assert.equal(isoDateFromExif('0000:00:00 00:00:00'), '');
  assert.equal(isoDateFromFilename('IMG_20260418_101112.jpg'), '2026-04-18');
  assert.equal(isoDateFromFilename('IMG-20240518-WA0001.jpg'), '2024-05-18');
  assert.equal(isoDateFromFilename('WhatsApp Image 2024-05-18 at 10.20.jpeg'), '2024-05-18');
  assert.equal(isoDateFromFilename('DSC_12345678.jpg'), '');
});

test('frames are deterministic and always inside the video', () => {
  const timeline = buildTimeline([photo('1'), photo('2'), photo('3')], settings);
  assert.deepEqual(getFrameState(timeline, 3.25), getFrameState(timeline, 3.25));
  assert.equal(getFrameState(timeline, 3.25).enter, 0.5);
  assert.equal(getFrameState(timeline, 99).index, 2);
  assert.equal(sceneIndexAt(timeline, 3), 1);
  assert.equal(seeded('a')(), seeded('a')());
  assert.deepEqual(photoIdsNear({ timeline, template: { lookback: 1 }, photos: [] }, 3.1), ['1', '2', '3']);
});
