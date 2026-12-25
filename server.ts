import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const mediaBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 300_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ALL_ARCHETYPES = [
  // 20 Human skins
  'mannequin', 'tess', 'kai', 'ren', 'baker', 'captain', 'duchess', 'athlete', 'titan',
  'explorer', 'wizard', 'knight', 'farmer', 'teacher', 'doctor', 'artist', 'pilot',
  'scientist', 'gardener', 'musician',
  // 15 Exact CharAI animal puppets
  'dog', 'cat', 'tiger', 'lion', 'deer', 'zebra', 'camel', 'elephant', 'bear', 'lamb',
  'bird', 'snake', 'frog', 'monkey', 'eagle',
];

const ANIMAL_SET = new Set([
  'dog', 'cat', 'tiger', 'lion', 'deer', 'zebra', 'camel', 'elephant', 'bear', 'lamb',
  'bird', 'snake', 'frog', 'monkey', 'eagle',
]);

function estimateWavDurationSec(wavBuffer: Buffer): number | null {
  try {
    if (wavBuffer.length < 44) return null;
    if (wavBuffer.toString('ascii', 0, 4) !== 'RIFF') return null;
    const byteRate = wavBuffer.readUInt32LE(28);
    if (!byteRate) return null;
    let offset = 12;
    while (offset + 8 <= wavBuffer.length) {
      const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
      const chunkSize = wavBuffer.readUInt32LE(offset + 4);
      if (chunkId === 'data') {
        return Math.max(1.5, Number((chunkSize / byteRate).toFixed(2)));
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
    return Math.max(1.5, Number(((wavBuffer.length - 44) / byteRate).toFixed(2)));
  } catch {
    return null;
  }
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)) {
    return {
      status: 403,
      message:
        'API key tidak valid atau tidak memiliki izin untuk model ini. Periksa API key Anda di panel Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        'Kuota API tercapai atau model memerlukan API key berbayar. Anda dapat memperbarui API key di panel Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'Terjadi kesalahan saat memproses permintaan Gemini API.',
  };
}

const STORY_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    subtitle: { type: 'string' },
    ageGroup: { type: 'string' },
    moral: { type: 'string' },
    characters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          archetype: { type: 'string', enum: ALL_ARCHETYPES },
          primaryColor: { type: 'string' },
          accentColor: { type: 'string' },
          voice: { type: 'string', enum: ['Puck', 'Kore', 'Zephyr', 'Charon', 'Fenrir'] },
          personality: { type: 'string' },
        },
        required: ['id', 'name', 'archetype', 'primaryColor', 'accentColor', 'voice', 'personality'],
      },
    },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          environment: {
            type: 'string',
            enum: ['village', 'forest', 'meadow', 'night_sky', 'beach', 'house', 'castle', 'classroom', 'market', 'cave'],
          },
          timeOfDay: {
            type: 'string',
            enum: ['morning', 'afternoon', 'sunset', 'night'],
          },
          camera: {
            type: 'string',
            enum: ['establishing', 'medium_two_shot', 'closeup_left', 'closeup_right', 'orbit_gentle', 'low_hero'],
          },
          musicMood: {
            type: 'string',
            enum: ['cheerful', 'adventure', 'mystery', 'magical', 'celebration'],
          },
          transition: {
            type: 'string',
            enum: ['cut', 'iris', 'fade', 'whip'],
          },
          introSfx: {
            type: 'string',
            enum: ['none', 'pop', 'whoosh', 'boing', 'sparkle', 'chime', 'fanfare', 'gasp', 'step'],
          },
          prop: {
            type: 'string',
            enum: ['lantern', 'book', 'flower', 'star', 'basket', 'crown', 'key', 'sword', 'map', 'cake', 'apple', 'none'],
          },
          cast: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                characterId: { type: 'string' },
                action: {
                  type: 'string',
                  enum: ['idle', 'walk', 'wave', 'jump', 'talk', 'dance', 'nod'],
                },
                mood: {
                  type: 'string',
                  enum: ['happy', 'curious', 'excited', 'surprised', 'sad', 'proud'],
                },
              },
              required: ['characterId', 'action', 'mood'],
            },
          },
          dialogues: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                characterId: { type: 'string' },
                text: { type: 'string' },
                emotion: {
                  type: 'string',
                  enum: ['happy', 'excited', 'curious', 'surprised', 'laugh', 'proud', 'sad', 'whisper'],
                },
                action: {
                  type: 'string',
                  enum: ['idle', 'walk', 'wave', 'jump', 'talk', 'dance', 'nod'],
                },
                sfx: {
                  type: 'string',
                  enum: ['none', 'pop', 'whoosh', 'boing', 'sparkle', 'chime', 'fanfare', 'gasp', 'step'],
                },
              },
              required: ['characterId', 'text', 'emotion', 'action', 'sfx'],
            },
          },
        },
        required: [
          'title',
          'environment',
          'timeOfDay',
          'camera',
          'musicMood',
          'transition',
          'introSfx',
          'prop',
          'cast',
          'dialogues',
        ],
      },
    },
  },
  required: ['title', 'subtitle', 'ageGroup', 'moral', 'characters', 'scenes'],
};

function autoSpreadPositions(count: number, index: number): { x: number; z: number; facing: 1 | -1 } {
  if (count <= 1) return { x: 0, z: 0.3, facing: 1 };
  const maxSpan = Math.min(6.4, 2.2 + (count - 2) * 1.15);
  const t = index / (count - 1);
  const x = Number((-maxSpan / 2 + t * maxSpan).toFixed(2));
  const z = Number((index % 2 === 0 ? 0.36 : 0.1).toFixed(2));
  return { x, z, facing: x <= 0 ? 1 : -1 };
}

function estimateLineSeconds(text: string): number {
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.8, Math.min(5.5, Number((1.05 + words * 0.38).toFixed(2))));
}

function mapServerScene(
  s: Record<string, unknown>,
  idx: number,
  characters: Array<{ id: string; name: string }>,
  validIds: Set<string>,
  nowId: number,
  totalPlanned: number,
  language: string
) {
  const rawCast = Array.isArray(s.cast) ? s.cast : [];
  const filteredCast = rawCast.filter((entry: Record<string, unknown>) =>
    validIds.has(String(entry.characterId))
  );
  const finalSource =
    filteredCast.length > 0
      ? filteredCast
      : characters.slice(0, Math.min(4, characters.length)).map((c) => ({
          characterId: c.id,
          action: 'wave',
          mood: 'happy',
        }));

  const cast = finalSource.map((item: Record<string, unknown>, cIdx: number) => {
    const layout = autoSpreadPositions(finalSource.length, cIdx);
    return {
      characterId: String(item.characterId),
      x: layout.x,
      z: layout.z,
      scale: 0.96,
      facing: layout.facing,
      action: String(item.action || 'idle'),
      mood: String(item.mood || 'happy'),
    };
  });

  const rawDialogues = Array.isArray(s.dialogues) ? s.dialogues : [];
  const dialogues = rawDialogues
    .filter((d: Record<string, unknown>) => String(d.text || '').trim().length > 0)
    .map((d: Record<string, unknown>, dIdx: number) => {
      const matched =
        characters.find((c) => c.id === String(d.characterId)) ??
        characters[dIdx % characters.length];
      const text = String(d.text || '').trim();
      return {
        id: `turn-${nowId}-${idx}-${dIdx}`,
        characterId: matched.id,
        speakerName: matched.name,
        text,
        emotion: String(d.emotion || 'excited'),
        action: String(d.action || 'talk'),
        sfx: String(d.sfx || (dIdx === 0 ? 'pop' : 'none')),
        durationSec: estimateLineSeconds(text),
        ttsStatus: 'idle',
      };
    });

  if (dialogues.length === 0) {
    const fallbackChar = characters[0];
    dialogues.push({
      id: `turn-${nowId}-${idx}-0`,
      characterId: fallbackChar.id,
      speakerName: fallbackChar.name,
      text: language === 'en' ? 'Let us go on an adventure!' : 'Ayo kita mulai petualangan seru!',
      emotion: 'excited',
      action: 'wave',
      sfx: 'pop',
      durationSec: 2.6,
      ttsStatus: 'idle',
    });
  }

  const charLines = dialogues
    .map((d: { speakerName: string; text: string }) => `${d.speakerName} say "${d.text.replace(/"/g, "'")}"`)
    .join('\n');

  const totalDur = dialogues.reduce((acc: number, d: { durationSec: number }) => acc + d.durationSec + 0.24, 1.05);
  const isFinal = idx >= totalPlanned - 1;

  return {
    id: `scene-${nowId}-${idx}`,
    index: idx,
    title: String(s.title || `Adegan ${idx + 1}`),
    environment: String(s.environment || 'village'),
    timeOfDay: String(s.timeOfDay || 'morning'),
    camera: String(s.camera || 'establishing'),
    musicMood: String(s.musicMood || (isFinal ? 'celebration' : 'cheerful')),
    transition: String(s.transition || (idx % 2 === 0 ? 'iris' : 'whip')),
    introSfx: String(s.introSfx || (isFinal ? 'fanfare' : 'whoosh')),
    durationSec: Number(totalDur.toFixed(1)),
    prop: String(s.prop || 'none'),
    cast,
    dialogues,
    charScript: `stage "${String(s.environment || 'village')}" music=${String(s.musicMood || 'cheerful')}\n${charLines}`,
    ttsStatus: 'idle',
  };
}

const EXTEND_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    scenes: STORY_RESPONSE_SCHEMA.properties.scenes,
  },
  required: ['scenes'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.post('/api/story/generate', async (req, res) => {
    try {
      const {
        title,
        language = 'id',
        sceneCount = 4,
        turnsPerScene = 4,
        totalPlannedScenes,
        ageGroup = '4-8 tahun',
        aspectRatio = '16:9',
      } = req.body ?? {};

      if (!title || typeof title !== 'string' || title.trim().length < 2) {
        res.status(400).json({ error: 'Judul cerita harus diisi minimal 2 karakter.' });
        return;
      }

      const clampedScenes = Math.max(3, Math.min(18, Number(sceneCount) || 4));
      const clampedTurns = Math.max(3, Math.min(6, Number(turnsPerScene) || 4));
      const plannedTotal = Math.max(clampedScenes, Math.min(18, Number(totalPlannedScenes) || clampedScenes));
      const isPartOfLongMovie = plannedTotal > clampedScenes;

      const langInstruction =
        language === 'en'
          ? 'Write all scene titles, character dialogue lines, and moral in lively, playful spoken English for a kids animated movie.'
          : 'Tulis seluruh judul adegan, percakapan karakter, dan pesan moral dalam Bahasa Indonesia percakapan yang seru, lucu, ekspresif, dan alami seperti film kartun anak-anak.';

      const pacingNote = isPartOfLongMovie
        ? `This is ACT 1 (scenes 1 to ${clampedScenes}) of a longer ${plannedTotal}-scene animated movie (~5 min episode). End scene ${clampedScenes} on an exciting discovery or cliffhanger so the next chapter can continue seamlessly — DO NOT resolve the ending yet!`
        : 'Give the story a crisp beginning, funny middle complication, and joyful ending.';

      const prompt = [
        `Create a fast-paced, exciting ${clampedScenes}-scene animated children's MOVIE script for the title: "${title.trim()}".`,
        `Target audience: ${ageGroup}. Aspect ratio: ${aspectRatio}.`,
        langInstruction,
        pacingNote,
        `STRICT RULE: NO NARRATOR! Tell the entire story purely through snappy back-and-forth character dialogues (${clampedTurns} to ${Math.min(6, clampedTurns + 1)} turns per scene) with humor, surprise, teamwork, and clear energy.`,
        `Cast between 3 and 6 distinct characters from the 35-character CharAI library (humans: ${ALL_ARCHETYPES.slice(0, 20).join(', ')}; animals: ${ALL_ARCHETYPES.slice(20).join(', ')}).`,
        'Give different voices (Puck, Kore, Zephyr, Charon, Fenrir) so every character sounds distinct!',
        `For each scene: pick a fitting musicMood (cheerful, adventure, mystery, magical, celebration), transition (iris, whip, fade, cut), introSfx, put 2 to 6 characters in cast, and write ${clampedTurns} short energetic dialogue turns (6-13 words each) with emotion, action, and a playful sfx trigger.`,
        'Every characterId inside scene.cast and scene.dialogues MUST match an id from characters[].',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are an animated movie director crafting lively, narrator-free multi-character dialogue movies with CharAI 2D cartoon puppets on 3D architectural stages.',
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: STORY_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) throw new Error('Model tidak mengembalikan naskah film.');

      const parsed = JSON.parse(rawJson);
      const voicePool = ['Kore', 'Puck', 'Charon', 'Zephyr', 'Fenrir'];
      const characters = (parsed.characters || []).map((c: Record<string, unknown>, idx: number) => {
        const arch = ALL_ARCHETYPES.includes(String(c.archetype)) ? String(c.archetype) : idx === 0 ? 'tess' : 'kai';
        return {
          id: String(c.id || `char-${idx + 1}`),
          name: String(c.name || arch),
          archetype: arch,
          category: ANIMAL_SET.has(arch) ? 'animal' : 'human',
          primaryColor: String(c.primaryColor || '#ecc048'),
          accentColor: String(c.accentColor || '#c9433d'),
          voice: String(c.voice || voicePool[idx % voicePool.length]),
          personality: String(c.personality || ''),
        };
      });

      if (characters.length === 0) {
        characters.push({
          id: 'char-1',
          name: 'Ijeh',
          archetype: 'tess',
          category: 'human',
          primaryColor: '#ecc048',
          accentColor: '#c9433d',
          voice: 'Kore',
          personality: 'Ceria',
        });
      }

      const validIds = new Set<string>(characters.map((c: { id: string }) => c.id));
      const nowId = Date.now();
      const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];

      const project = {
        id: `story-${nowId}`,
        title: parsed.title || title.trim(),
        subtitle: parsed.subtitle || 'Dongeng Animasi · Episode Spesial',
        language: language === 'en' ? 'en' : 'id',
        aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
        fps: 30,
        ageGroup: parsed.ageGroup || ageGroup,
        moral: parsed.moral || '',
        characters,
        scenes: rawScenes.map((s: Record<string, unknown>, idx: number) =>
          mapServerScene(s, idx, characters, validIds, nowId, plannedTotal, language)
        ),
        createdAt: nowId,
      };

      res.json({ project });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/story/extend', async (req, res) => {
    try {
      const {
        title,
        language = 'id',
        ageGroup = '4-8 tahun',
        characters = [],
        existingScenesSummary = '',
        startSceneIndex = 0,
        addCount = 4,
        turnsPerScene = 5,
        isFinalChapter = false,
      } = req.body ?? {};

      if (!title || !Array.isArray(characters) || characters.length === 0) {
        res.status(400).json({ error: 'Data film dan karakter diperlukan untuk melanjutkan cerita.' });
        return;
      }

      const clampedAdd = Math.max(1, Math.min(4, Number(addCount) || 4));
      const clampedTurns = Math.max(3, Math.min(6, Number(turnsPerScene) || 5));
      const startIdx = Math.max(0, Math.min(17, Number(startSceneIndex) || 0));

      const castDesc = characters
        .map((c: Record<string, unknown>) => `- id="${c.id}" name="${c.name}" archetype="${c.archetype}"`)
        .join('\n');

      const langInstruction =
        language === 'en'
          ? 'Write all scene titles and dialogue lines in lively, playful spoken English.'
          : 'Tulis seluruh judul adegan dan percakapan karakter dalam Bahasa Indonesia percakapan yang seru, lucu, dan alami seperti film kartun anak.';

      const arcInstruction = isFinalChapter
        ? `This is the FINAL chapter (scenes ${startIdx + 1} to ${startIdx + clampedAdd}). Bring the plot to a clever climax and a joyful, heartwarming celebration finale!`
        : `This is a MIDDLE chapter (scenes ${startIdx + 1} to ${startIdx + clampedAdd}). Keep the adventure escalating with new places, funny surprises, and end on a cliffhanger so the next chapter flows right in — DO NOT finish the whole story yet!`;

      const prompt = [
        `Continue the animated children's MOVIE titled "${String(title).trim()}" (audience: ${ageGroup}).`,
        langInstruction,
        arcInstruction,
        'Previous scenes summary:',
        String(existingScenesSummary || '(Start of continuation)'),
        'EXACT EXISTING CAST (MUST reuse ONLY these exact characterId values):',
        castDesc,
        `STRICT RULE: NO NARRATOR! Write exactly ${clampedAdd} brand-new sequential scenes, each with 2 to ${Math.min(6, characters.length)} cast members and ${clampedTurns} snappy dialogue turns (6-13 words each) with emotion, action, and playful sfx.`,
        'Vary the environment (village, forest, meadow, night_sky, beach, house, castle, classroom, market, cave), timeOfDay, camera, prop (lantern, book, flower, star, basket, crown, key, sword, map, cake, apple), and musicMood across scenes so the episode stays visually fresh.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are an animated movie director writing the next sequential chapter of a narrator-free multi-character kids movie.',
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EXTEND_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) throw new Error('Model tidak mengembalikan adegan lanjutan.');

      const parsed = JSON.parse(rawJson);
      const validIds = new Set<string>(characters.map((c: { id: string }) => String(c.id)));
      const nowId = Date.now();
      const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes.slice(0, clampedAdd) : [];
      const totalAfter = startIdx + rawScenes.length + (isFinalChapter ? 0 : 1);

      const scenes = rawScenes.map((s: Record<string, unknown>, localIdx: number) =>
        mapServerScene(s, startIdx + localIdx, characters, validIds, nowId, totalAfter, language)
      );

      res.json({ scenes });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/story/refine', async (req, res) => {
    try {
      const { scene, instruction, language = 'id', characters = [] } = req.body ?? {};
      if (!scene || !instruction) {
        res.status(400).json({ error: 'Data adegan dan instruksi edit diperlukan.' });
        return;
      }

      const refineSchema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          environment: {
            type: 'string',
            enum: ['village', 'forest', 'meadow', 'night_sky', 'beach', 'house', 'castle', 'classroom', 'market', 'cave'],
          },
          timeOfDay: {
            type: 'string',
            enum: ['morning', 'afternoon', 'sunset', 'night'],
          },
          camera: {
            type: 'string',
            enum: ['establishing', 'medium_two_shot', 'closeup_left', 'closeup_right', 'orbit_gentle', 'low_hero'],
          },
          musicMood: {
            type: 'string',
            enum: ['cheerful', 'adventure', 'mystery', 'magical', 'celebration'],
          },
          transition: {
            type: 'string',
            enum: ['cut', 'iris', 'fade', 'whip'],
          },
          introSfx: {
            type: 'string',
            enum: ['none', 'pop', 'whoosh', 'boing', 'sparkle', 'chime', 'fanfare', 'gasp', 'step'],
          },
          dialogues: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                characterId: { type: 'string' },
                text: { type: 'string' },
                emotion: {
                  type: 'string',
                  enum: ['happy', 'excited', 'curious', 'surprised', 'laugh', 'proud', 'sad', 'whisper'],
                },
                action: {
                  type: 'string',
                  enum: ['idle', 'walk', 'wave', 'jump', 'talk', 'dance', 'nod'],
                },
                sfx: {
                  type: 'string',
                  enum: ['none', 'pop', 'whoosh', 'boing', 'sparkle', 'chime', 'fanfare', 'gasp', 'step'],
                },
              },
              required: ['characterId', 'text', 'emotion', 'action', 'sfx'],
            },
          },
        },
        required: ['title', 'environment', 'timeOfDay', 'camera', 'musicMood', 'transition', 'introSfx', 'dialogues'],
      };

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `Refine this narrator-free animated movie scene.\nLanguage: ${language}\nCharacters: ${JSON.stringify(characters)}\nCurrent scene: ${JSON.stringify(scene)}\nInstruction: ${instruction}\nKeep snappy back-and-forth dialogue only (no narrator).`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: refineSchema,
        },
        store: false,
      });

      const updated = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({ updated });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Single character dialogue turn TTS (supports unlimited distinct voices per scene, NO narrator)
  app.post('/api/tts/turn', async (req, res) => {
    try {
      const {
        text,
        speakerName = 'Character',
        voice = 'Puck',
        emotion = 'happy',
        language = 'id',
        mode = 'expressive',
      } = req.body ?? {};

      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Teks dialog tidak boleh kosong.' });
        return;
      }

      const langCode = language === 'en' ? 'en-US' : 'id-ID';
      const emotionStyles: Record<string, string> = {
        happy: language === 'en' ? 'Cheerful, warm animated cartoon character' : 'Karakter film kartun anak yang ceria, hangat, dan ramah',
        excited: language === 'en' ? 'Energetic, thrilled, bouncy cartoon character voice' : 'Sangat bersemangat, antusias, dan seru seperti film kartun',
        curious: language === 'en' ? 'Playful, curious, wondering tone' : 'Penasaran, lincah, dan ekspresif',
        surprised: language === 'en' ? 'Playfully shocked, amazed gasp tone' : 'Terkejut lucu, kagum, penuh ekspresi',
        laugh: language === 'en' ? 'Giggling, joyful laughing cartoon character' : 'Tertawa riang, ceria, penuh tawa',
        proud: language === 'en' ? 'Confident, cheerful, proud hero tone' : 'Bangga, percaya diri, dan ceria',
        sad: language === 'en' ? 'Gentle pouty cartoon sadness, cute not scary' : 'Sedikit sedih imut bergaya kartun anak',
        whisper: language === 'en' ? 'Playful secret whisper, mischievous excitement' : 'Berbisik rahasia yang seru dan lucu',
      };

      const stylePrompt = emotionStyles[String(emotion)] || emotionStyles.happy;
      let spokenText = text.trim();
      if (mode === 'expressive') {
        if (emotion === 'laugh' && !spokenText.includes('<laugh>')) {
          spokenText = `<laugh> ${spokenText}`;
        } else if (emotion === 'surprised' && !spokenText.includes('<gasp>')) {
          spokenText = `<gasp> ${spokenText}`;
        } else if (emotion === 'excited' && !spokenText.includes('<breath>')) {
          spokenText = `${spokenText} <breath>`;
        }
      }

      const safeSpeaker = String(speakerName).replace(/[^a-zA-Z0-9 ]/g, '').trim() || 'Character';
      const useExpressive = mode === 'expressive';

      const interaction = await audioAi.interactions.create({
        model: useExpressive ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: useExpressive ? `${safeSpeaker}: ${spokenText}` : spokenText,
            annotations: [
              {
                type: 'speech_metadata',
                ...(useExpressive ? { speaker: safeSpeaker } : {}),
                style: stylePrompt,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: useExpressive
            ? { speakers: [{ speaker: safeSpeaker, voice: String(voice || 'Puck') }] }
            : [{ language: langCode, voice: String(voice || 'Puck') }],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) throw new Error('Gemini TTS tidak mengembalikan audio dialog.');

      const wavBuffer = Buffer.from(audio.data, 'base64');
      const durationSec = estimateWavDurationSec(wavBuffer);

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        durationSec,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/tts/narrate', async (req, res) => {
    try {
      const {
        narration,
        dialogueLine = '',
        speakerName = 'Character',
        narratorVoice = 'Kore',
        characterVoice = 'Puck',
        language = 'id',
        mode = 'expressive',
      } = req.body ?? {};

      if (!narration || typeof narration !== 'string') {
        res.status(400).json({ error: 'Teks narasi tidak boleh kosong.' });
        return;
      }

      const langCode = language === 'en' ? 'en-US' : 'id-ID';
      let interaction;

      if (mode === 'expressive' && dialogueLine.trim().length > 0) {
        const safeSpeaker = speakerName.replace(/[^a-zA-Z0-9 ]/g, '').trim() || 'Character';
        const effectiveCharVoice =
          characterVoice === narratorVoice
            ? narratorVoice === 'Kore'
              ? 'Puck'
              : 'Kore'
            : characterVoice;

        interaction = await audioAi.interactions.create({
          model: 'gemini-3.8-flash-tts',
          input: [
            {
              type: 'text',
              text: `Narrator: ${narration.trim()}`,
              annotations: [
                {
                  type: 'speech_metadata',
                  speaker: 'Narrator',
                  style:
                    language === 'en'
                      ? 'Warm, gentle children storybook narrator, expressive pacing'
                      : 'Pendongeng anak yang hangat, ramah, jelas, dan penuh ekspresi',
                },
              ],
            },
            {
              type: 'text',
              text: `${safeSpeaker}: ${dialogueLine.trim()}`,
              annotations: [
                {
                  type: 'speech_metadata',
                  speaker: safeSpeaker,
                  style:
                    language === 'en'
                      ? 'Playful, cheerful animated storybook character'
                      : 'Karakter dongeng anak yang ceria, lincah, dan ekspresif',
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: {
              speakers: [
                { speaker: 'Narrator', voice: narratorVoice },
                { speaker: safeSpeaker, voice: effectiveCharVoice },
              ],
            },
          },
          store: false,
        });
      } else {
        const combinedText = dialogueLine.trim()
          ? `${narration.trim()} "${dialogueLine.trim()}"`
          : narration.trim();

        interaction = await audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: combinedText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style:
                    language === 'en'
                      ? 'Warm, expressive children storybook narrator'
                      : 'Pendongeng anak yang hangat, lembut, dan ceria',
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [{ language: langCode, voice: narratorVoice }],
          },
          store: false,
        });
      }

      const audio = interaction.output_audio;
      if (!audio?.data) throw new Error('Gemini TTS tidak mengembalikan data audio.');

      const wavBuffer = Buffer.from(audio.data, 'base64');
      const durationSec = estimateWavDurationSec(wavBuffer);

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        durationSec,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/video/generate', async (req, res) => {
    try {
      const { prompt, aspectRatio = '16:9', duration = '6s' } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({ error: 'Prompt video diperlukan.' });
        return;
      }

      const safeAspect = aspectRatio === '9:16' ? '9:16' : '16:9';
      const interaction = await mediaBetaAi.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: prompt.trim(),
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: safeAspect,
            duration,
            resolution: '720p',
          },
        },
        { timeout: 300_000 }
      );

      const videoPart = interaction.output_video;
      let videoBuffer: Buffer;
      if (videoPart?.data) {
        videoBuffer = Buffer.from(videoPart.data, 'base64');
      } else if (videoPart?.uri) {
        const parsedUri = new URL(videoPart.uri);
        if (
          parsedUri.protocol !== 'https:' ||
          parsedUri.hostname !== 'generativelanguage.googleapis.com'
        ) {
          throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
        }
        const upstream = await fetch(parsedUri, {
          headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
        });
        if (!upstream.ok) {
          throw new Error(`Video download failed: HTTP ${upstream.status}`);
        }
        videoBuffer = Buffer.from(await upstream.arrayBuffer());
      } else {
        throw new Error(`Video tidak tersedia (status: ${interaction.status ?? 'unknown'}).`);
      }

      res.setHeader('Content-Type', videoPart.mime_type || 'video/mp4');
      res.send(videoBuffer);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const safeCode = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in studio preview */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(safeCode);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KisaFrame studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
