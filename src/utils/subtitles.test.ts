import assert from 'node:assert/strict';
import test from 'node:test';
import type { StoryProject, StoryScene } from '../types/story';
import { resolveSceneWeather } from './cinema';
import { buildAutoChapters } from './duration';
import { buildSrtContent, formatSrtTimestamp } from './subtitles';
import {
  CHAPTER_CARD_SEC,
  getChapterTimeRanges,
  getSceneStartOffset,
  getTotalDuration,
  MOVIE_INTRO_SEC,
  resolveTimelineCursor,
  SCENE_INTRO_SEC,
  shouldShowChapterCards,
} from './timeline';

function makeScene(index: number, title: string, lineText: string, speakerName = 'Ijeh'): StoryScene {
  return {
    id: `scene-${index + 1}`,
    index,
    title,
    environment: 'village',
    timeOfDay: 'morning',
    camera: 'establishing',
    musicMood: 'cheerful',
    transition: 'iris',
    introSfx: 'none',
    durationSec: 5,
    prop: 'none',
    cast: [
      {
        characterId: 'ijeh',
        x: 0,
        z: 0,
        scale: 1,
        facing: 1,
        action: 'talk',
        mood: 'happy',
      },
    ],
    dialogues: [
      {
        id: `turn-${index + 1}-1`,
        characterId: 'ijeh',
        speakerName,
        text: lineText,
        emotion: 'happy',
        action: 'talk',
        durationSec: 2.5,
      },
    ],
    charScript: `${speakerName} say "${lineText}"`,
  };
}

function makeProject(scenes: StoryScene[]): StoryProject {
  return {
    id: 'proj-test',
    title: 'Petualangan Dua Bab',
    subtitle: 'Kisah uji coba',
    moral: 'Kerja sama selalu menang.',
    ageGroup: '6-9',
    language: 'id',
    aspectRatio: '16:9',
    fps: 30,
    includeCredits: true,
    createdAt: Date.now(),
    characters: [
      {
        id: 'ijeh',
        name: 'Ijeh',
        archetype: 'tess',
        category: 'human',
        primaryColor: '#ecc048',
        accentColor: '#c9433d',
        voice: 'Kore',
        personality: 'Ceria',
      },
    ],
    scenes,
  };
}

test('formatSrtTimestamp formats hours, minutes, seconds, milliseconds accurately', () => {
  assert.equal(formatSrtTimestamp(0), '00:00:00,000');
  assert.equal(formatSrtTimestamp(-3.5), '00:00:00,000');
  assert.equal(formatSrtTimestamp(12.345), '00:00:12,345');
  assert.equal(formatSrtTimestamp(3661.008), '01:01:01,008');
});

test('chapter intertitle cards only activate when there are 2+ chapters and credits enabled', () => {
  const shortScenes = [makeScene(0, 'Pembuka', 'Halo dunia!'), makeScene(1, 'Akhir', 'Sampai jumpa!')];
  assert.equal(shouldShowChapterCards(shortScenes, { includeCredits: true }), false);

  const sixScenes = Array.from({ length: 6 }, (_, i) =>
    makeScene(i, `Adegan ${i + 1}`, `Kalimat nomor ${i + 1} yang seru.`)
  );
  const chapters = buildAutoChapters(sixScenes);
  assert.ok(chapters.length >= 2, `Expected >= 2 chapters, got ${chapters.length}`);
  assert.equal(shouldShowChapterCards(sixScenes, { includeCredits: true }), true);
  assert.equal(shouldShowChapterCards(sixScenes, { includeCredits: false }), false);

  const durWithoutCards = getTotalDuration(sixScenes, { includeCredits: true, includeChapterCards: false });
  const durWithCards = getTotalDuration(sixScenes, { includeCredits: true });
  assert.ok(
    Math.abs(durWithCards - durWithoutCards - (chapters.length - 1) * CHAPTER_CARD_SEC) < 0.01
  );
});

test('resolveTimelineCursor enters chapter phase before Bab 2 with accurate metadata', () => {
  const sixScenes = Array.from({ length: 6 }, (_, i) =>
    makeScene(i, `Babak ${i + 1}`, `Ayo terus melangkah ${i + 1}!`)
  );
  const ranges = getChapterTimeRanges(sixScenes, { includeCredits: true });
  assert.ok(ranges.length >= 2);
  const ch2 = ranges[1];
  assert.ok(ch2.cardStartSec !== null);

  const cur = resolveTimelineCursor(sixScenes, ch2.cardStartSec! + CHAPTER_CARD_SEC * 0.5, 30, {
    includeCredits: true,
  });
  assert.equal(cur.phase, 'chapter');
  assert.equal(cur.chapterIndex, 2);
  assert.equal(cur.totalChapters, ranges.length);
  assert.ok((cur.chapterProgress ?? 0) > 0.45 && (cur.chapterProgress ?? 0) < 0.55);
  assert.equal(cur.sceneIndex, ch2.chapter.startSceneIndex);
});

test('buildSrtContent aligns full-movie timestamps and re-zeros per-chapter exports', () => {
  const sixScenes = Array.from({ length: 6 }, (_, i) =>
    makeScene(i, `Adegan ${i + 1}`, `Dialog ke-${i + 1}.`)
  );
  const proj = makeProject(sixScenes);

  const fullSrt = buildSrtContent(proj, { includeCredits: true });
  assert.ok(fullSrt.startsWith('1\n' + formatSrtTimestamp(MOVIE_INTRO_SEC + SCENE_INTRO_SEC)));
  assert.ok(fullSrt.includes('Ijeh: Dialog ke-1.'));
  assert.ok(fullSrt.includes('Ijeh: Dialog ke-6.'));

  const ch2Start = getChapterTimeRanges(sixScenes, { includeCredits: true })[1].startSec;
  const sceneOfCh2 = getChapterTimeRanges(sixScenes, { includeCredits: true })[1].chapter.startSceneIndex;
  const ch2SceneOffset = getSceneStartOffset(sixScenes, sceneOfCh2, { includeCredits: true });
  const expectedFirstCue = ch2SceneOffset + SCENE_INTRO_SEC - ch2Start;

  const ch2Srt = buildSrtContent(proj, { includeCredits: true, chapterIndex: 2 });
  assert.ok(ch2Srt.startsWith('1\n' + formatSrtTimestamp(expectedFirstCue)));
  assert.ok(!ch2Srt.includes('Dialog ke-1.'));
  assert.ok(ch2Srt.includes(`Dialog ke-${sceneOfCh2 + 1}.`));
});

test('resolveSceneWeather handles new interior and cave environments cleanly', () => {
  assert.equal(resolveSceneWeather('auto', 'house', 'night'), 'clear');
  assert.equal(resolveSceneWeather('auto', 'classroom', 'morning'), 'clear');
  assert.equal(resolveSceneWeather('auto', 'castle', 'afternoon'), 'clear');
  assert.equal(resolveSceneWeather('auto', 'cave', 'morning'), 'fireflies');
  assert.equal(resolveSceneWeather('rain', 'house', 'morning'), 'rain');
});
