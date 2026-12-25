import type { StoryProject } from '../types/story';
import {
  getChapterTimeRanges,
  getSceneStartOffset,
  getSceneTurnWindows,
  type TimelineOptions,
} from './timeline';

export function formatSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const totalMs = Math.round(safe * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const mins = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

/**
 * Builds a standards-compliant SubRip (.srt) subtitle track synchronized with the exact
 * movie timeline (including opening intro card & inter-chapter cards).
 * Pass `chapterIndex` (1-based) to export a chapter's subtitles re-zeroed to 00:00:00,000.
 */
export function buildSrtContent(
  project: StoryProject,
  options?: TimelineOptions & { chapterIndex?: number; includeSpeakerPrefix?: boolean }
): string {
  const timelineOpts: TimelineOptions = {
    includeCredits: options?.includeCredits ?? project.includeCredits !== false,
    includeChapterCards: options?.includeChapterCards,
  };
  const includeSpeaker = options?.includeSpeakerPrefix !== false;

  let baseOffset = 0;
  let sceneIndices: number[] = project.scenes.map((_, i) => i);

  if (options?.chapterIndex && options.chapterIndex > 0) {
    const ranges = getChapterTimeRanges(project.scenes, timelineOpts);
    const target = ranges.find((r) => r.chapter.index === options.chapterIndex);
    if (target) {
      baseOffset = target.startSec;
      sceneIndices = [];
      for (
        let i = target.chapter.startSceneIndex;
        i < Math.min(project.scenes.length, target.chapter.startSceneIndex + target.chapter.sceneCount);
        i++
      ) {
        sceneIndices.push(i);
      }
    }
  }

  const cues: string[] = [];
  let cueNumber = 1;

  for (const sceneIdx of sceneIndices) {
    const scene = project.scenes[sceneIdx];
    if (!scene) continue;
    const sceneStart = getSceneStartOffset(project.scenes, sceneIdx, timelineOpts);
    const windows = getSceneTurnWindows(scene);

    for (const w of windows) {
      const text = (w.turn.text || '').trim();
      if (!text) continue;
      const start = Math.max(0, sceneStart + w.startSec - baseOffset);
      const end = Math.max(start + 0.4, sceneStart + w.endSec - baseOffset);
      const line = includeSpeaker && w.turn.speakerName ? `${w.turn.speakerName}: ${text}` : text;
      cues.push(`${cueNumber}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${line}`);
      cueNumber++;
    }
  }

  return cues.join('\n\n') + (cues.length > 0 ? '\n' : '');
}
