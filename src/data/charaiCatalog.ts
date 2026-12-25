import type {
  CharacterArchetype,
  CharacterCategory,
  GeminiVoiceName,
  SceneActorState,
  StoryCharacter,
  StoryProject,
  StoryScene,
} from '../types/story';

export interface CharAICatalogEntry {
  archetype: CharacterArchetype;
  category: CharacterCategory;
  displayName: string;
  labelId: string;
  description: string;
  isRepoNative: boolean; // True for exact verified riponcm/CharAI names (9 humans + 15 animals)
  defaultPrimary: string;
  defaultAccent: string;
  defaultHair?: string;
  defaultSkin?: string;
  defaultVoice: GeminiVoiceName;
  defaultScale: number;
  scriptKind: 'skin' | 'puppet';
  tags: string[];
}

export const CHARAI_CATALOG: CharAICatalogEntry[] = [
  // =========================================================================
  // 20 HUMAN SKINS (9 exact repo skins + 11 classic storybook CharAI slots)
  // =========================================================================
  {
    archetype: 'tess',
    category: 'human',
    displayName: 'Ijeh',
    labelId: 'Ijeh (Gadis Kecil)',
    description: 'Gadis kecil 3 kepala, rambut kuncir dua cokelat, tunik kuning, syal & sepatu merah.',
    isRepoNative: true,
    defaultPrimary: '#ecc048',
    defaultAccent: '#c9433d',
    defaultHair: '#6e3f28',
    defaultSkin: '#f6d2b6',
    defaultVoice: 'Kore',
    defaultScale: 0.94,
    scriptKind: 'skin',
    tags: ['anak', 'ceria', 'repo'],
  },
  {
    archetype: 'kai',
    category: 'human',
    displayName: 'Ihsan',
    labelId: 'Ihsan (Anak Petualang)',
    description: 'Anak laki-laki 10 tahun, rambut gelap acak, syal merah rajut, tunik biru & pedang kayu.',
    isRepoNative: true,
    defaultPrimary: '#3d6ea5',
    defaultAccent: '#c9433d',
    defaultHair: '#22202b',
    defaultSkin: '#f0c8a4',
    defaultVoice: 'Puck',
    defaultScale: 0.98,
    scriptKind: 'skin',
    tags: ['anak', 'petualang', 'repo'],
  },
  {
    archetype: 'ren',
    category: 'human',
    displayName: 'Zidan',
    labelId: 'Zidan (Remaja Cerdas)',
    description: 'Sahabat muda berjaket hijau teal, rambut belah rapi dengan ikat kepala aksen.',
    isRepoNative: true,
    defaultPrimary: '#3a8474',
    defaultAccent: '#e8a23a',
    defaultHair: '#3d2c25',
    defaultSkin: '#ecc3a0',
    defaultVoice: 'Zephyr',
    defaultScale: 1.0,
    scriptKind: 'skin',
    tags: ['remaja', 'sahabat', 'repo'],
  },
  {
    archetype: 'mannequin',
    category: 'human',
    displayName: 'Mannequin',
    labelId: 'Mannequin (Boneka Kayu)',
    description: 'Model sendi kayu klasik CharAI dengan garis poros kepala & tubuh.',
    isRepoNative: true,
    defaultPrimary: '#cfc2ad',
    defaultAccent: '#8e7c64',
    defaultHair: '#b8a993',
    defaultSkin: '#e6dccb',
    defaultVoice: 'Charon',
    defaultScale: 1.04,
    scriptKind: 'skin',
    tags: ['klasik', 'template', 'repo'],
  },
  {
    archetype: 'baker',
    category: 'human',
    displayName: 'Baker',
    labelId: 'Baker (Tukang Roti)',
    description: 'Pembuat roti bertubuh besar, berkumis tebal, topi koki putih tinggi & celemek krem.',
    isRepoNative: true,
    defaultPrimary: '#f6f2ea',
    defaultAccent: '#d9ccb2',
    defaultHair: '#5a3a26',
    defaultSkin: '#f0c7a8',
    defaultVoice: 'Charon',
    defaultScale: 1.12,
    scriptKind: 'skin',
    tags: ['desa', 'profesi', 'repo'],
  },
  {
    archetype: 'captain',
    category: 'human',
    displayName: 'Captain',
    labelId: 'Captain (Kapten Laut)',
    description: 'Kapten laut tua berjanggut putih, jas biru dongker berkancing emas, topi & tongkat.',
    isRepoNative: true,
    defaultPrimary: '#233b5d',
    defaultAccent: '#e3b852',
    defaultHair: '#ebeae6',
    defaultSkin: '#e8bfa0',
    defaultVoice: 'Fenrir',
    defaultScale: 1.1,
    scriptKind: 'skin',
    tags: ['pantai', 'tetua', 'repo'],
  },
  {
    archetype: 'duchess',
    category: 'human',
    displayName: 'Duchess',
    labelId: 'Duchess (Nyonya Elegan)',
    description: 'Wanita tua tinggi dengan sanggul abu-abu, gaun plum panjang & topi lilac lebar.',
    isRepoNative: true,
    defaultPrimary: '#6d3e66',
    defaultAccent: '#b996c9',
    defaultHair: '#9fa1a6',
    defaultSkin: '#f2d3be',
    defaultVoice: 'Kore',
    defaultScale: 1.14,
    scriptKind: 'skin',
    tags: ['desa', 'bangsawan', 'repo'],
  },
  {
    archetype: 'athlete',
    category: 'human',
    displayName: 'Athlete',
    labelId: 'Athlete (Atlet Pelari)',
    description: 'Atlet tinggi berotot (proporsi 7.6 kepala) berkulit gelap dengan singlet merah & celana pendek.',
    isRepoNative: true,
    defaultPrimary: '#cf3e3b',
    defaultAccent: '#f2ece1',
    defaultHair: '#1e1b1f',
    defaultSkin: '#7b4f34',
    defaultVoice: 'Fenrir',
    defaultScale: 1.18,
    scriptKind: 'skin',
    tags: ['olahraga', 'kuat', 'repo'],
  },
  {
    archetype: 'titan',
    category: 'human',
    displayName: 'Titan',
    labelId: 'Titan (Pemain Basket)',
    description: 'Pemain basket jangkung berjersey merah #7, celana hitam, ikat kepala & kaus kaki putih.',
    isRepoNative: true,
    defaultPrimary: '#c63636',
    defaultAccent: '#f4f4f6',
    defaultHair: '#1b191d',
    defaultSkin: '#8e5e3f',
    defaultVoice: 'Fenrir',
    defaultScale: 1.24,
    scriptKind: 'skin',
    tags: ['olahraga', 'tinggi', 'repo'],
  },
  // 11 Complementary storybook human skins to complete the 20-human catalogue
  {
    archetype: 'explorer',
    category: 'human',
    displayName: 'Explorer',
    labelId: 'Penjelajah Rimba',
    description: 'Penjelajah cilik bertopi rimba lebar, rompi khaki, dan ransel petualangan.',
    isRepoNative: false,
    defaultPrimary: '#7d8c4f',
    defaultAccent: '#c48e48',
    defaultHair: '#4a3222',
    defaultSkin: '#e6b893',
    defaultVoice: 'Puck',
    defaultScale: 1.0,
    scriptKind: 'skin',
    tags: ['hutan', 'petualang'],
  },
  {
    archetype: 'wizard',
    category: 'human',
    displayName: 'Wizard',
    labelId: 'Penyihir Dongeng',
    description: 'Penyihir bijak berjubah biru malam, topi kerucut berbintang, dan janggut perak.',
    isRepoNative: false,
    defaultPrimary: '#364178',
    defaultAccent: '#f2c85b',
    defaultHair: '#e6e8ec',
    defaultSkin: '#f0cdb0',
    defaultVoice: 'Charon',
    defaultScale: 1.12,
    scriptKind: 'skin',
    tags: ['ajaib', 'malam'],
  },
  {
    archetype: 'knight',
    category: 'human',
    displayName: 'Knight',
    labelId: 'Ksatria Cilik',
    description: 'Ksatria pemberani berzirah perak, jambul helm merah, dan jubah gagah.',
    isRepoNative: false,
    defaultPrimary: '#98a6b5',
    defaultAccent: '#c9433d',
    defaultHair: '#4b3326',
    defaultSkin: '#f1c7a5',
    defaultVoice: 'Puck',
    defaultScale: 1.04,
    scriptKind: 'skin',
    tags: ['dongeng', 'berani'],
  },
  {
    archetype: 'farmer',
    category: 'human',
    displayName: 'Farmer',
    labelId: 'Petani Ladang',
    description: 'Petani ramah bertopi jerami lebar, baju kotak flanel, dan overall biru.',
    isRepoNative: false,
    defaultPrimary: '#4a6f9c',
    defaultAccent: '#d9a441',
    defaultHair: '#694329',
    defaultSkin: '#e4b38c',
    defaultVoice: 'Charon',
    defaultScale: 1.08,
    scriptKind: 'skin',
    tags: ['ladang', 'desa'],
  },
  {
    archetype: 'teacher',
    category: 'human',
    displayName: 'Teacher',
    labelId: 'Guru Sekolah',
    description: 'Guru penyabar berkacamata bulat, kardigan zaitun hangat, dan buku catatan.',
    isRepoNative: false,
    defaultPrimary: '#5e7855',
    defaultAccent: '#d87a4a',
    defaultHair: '#332420',
    defaultSkin: '#f2cfb2',
    defaultVoice: 'Kore',
    defaultScale: 1.08,
    scriptKind: 'skin',
    tags: ['edukasi', 'desa'],
  },
  {
    archetype: 'doctor',
    category: 'human',
    displayName: 'Doctor',
    labelId: 'Dokter Baik',
    description: 'Dokter ramah berjas putih rapi, stetoskop leher, dan senyum menenangkan.',
    isRepoNative: false,
    defaultPrimary: '#f2f5f7',
    defaultAccent: '#3c9a92',
    defaultHair: '#2b2428',
    defaultSkin: '#eac1a0',
    defaultVoice: 'Zephyr',
    defaultScale: 1.08,
    scriptKind: 'skin',
    tags: ['edukasi', 'profesi'],
  },
  {
    archetype: 'artist',
    category: 'human',
    displayName: 'Artist',
    labelId: 'Pelukis Kota',
    description: 'Pelukis kreatif bertopi baret merah, celemek bernoda cat warna, dan syal panjang.',
    isRepoNative: false,
    defaultPrimary: '#58627a',
    defaultAccent: '#cf484e',
    defaultHair: '#6b3e2e',
    defaultSkin: '#f5d2b8',
    defaultVoice: 'Zephyr',
    defaultScale: 1.02,
    scriptKind: 'skin',
    tags: ['seni', 'desa'],
  },
  {
    archetype: 'pilot',
    category: 'human',
    displayName: 'Pilot',
    labelId: 'Pilot Langit',
    description: 'Pilot ceria berjaket kulit cokelat, kacamata terbang di dahi, dan syal putih.',
    isRepoNative: false,
    defaultPrimary: '#784b31',
    defaultAccent: '#e9ecef',
    defaultHair: '#2d2321',
    defaultSkin: '#e6be9c',
    defaultVoice: 'Puck',
    defaultScale: 1.04,
    scriptKind: 'skin',
    tags: ['petualang', 'udara'],
  },
  {
    archetype: 'scientist',
    category: 'human',
    displayName: 'Scientist',
    labelId: 'Ilmuwan Cilik',
    description: 'Penemu muda berkacamata besar, jas lab biru muda, dan rambut mengembang.',
    isRepoNative: false,
    defaultPrimary: '#dce7ef',
    defaultAccent: '#3c7eb8',
    defaultHair: '#4a3f3a',
    defaultSkin: '#d9ac89',
    defaultVoice: 'Zephyr',
    defaultScale: 1.0,
    scriptKind: 'skin',
    tags: ['edukasi', 'sains'],
  },
  {
    archetype: 'gardener',
    category: 'human',
    displayName: 'Gardener',
    labelId: 'Penjaga Taman',
    description: 'Penjaga kebun bunga bertopi sunhat lebar, celemek hijau daun, dan syal kuning.',
    isRepoNative: false,
    defaultPrimary: '#4d8a55',
    defaultAccent: '#e8b948',
    defaultHair: '#7c4829',
    defaultSkin: '#f1caa8',
    defaultVoice: 'Kore',
    defaultScale: 1.04,
    scriptKind: 'skin',
    tags: ['ladang', 'alam'],
  },
  {
    archetype: 'musician',
    category: 'human',
    displayName: 'Musician',
    labelId: 'Pemusik Jalanan',
    description: 'Pemusik riang berompi burgundy, topi fedora kecil, dan kecapi kayu di bahu.',
    isRepoNative: false,
    defaultPrimary: '#8c3b4a',
    defaultAccent: '#e3b85a',
    defaultHair: '#2c2224',
    defaultSkin: '#c9936c',
    defaultVoice: 'Puck',
    defaultScale: 1.06,
    scriptKind: 'skin',
    tags: ['seni', 'desa'],
  },

  // =========================================================================
  // 15 ANIMAL PUPPETS (100% exact riponcm/CharAI extras/puppets roster)
  // =========================================================================
  {
    archetype: 'dog',
    category: 'animal',
    displayName: 'Dog',
    labelId: 'Anjing (Dog)',
    description: 'Anjing setia bertelinga jatuh, kalung merah, dan ekor yang selalu bergoyang.',
    isRepoNative: true,
    defaultPrimary: '#c68a52',
    defaultAccent: '#c9433d',
    defaultVoice: 'Puck',
    defaultScale: 0.84,
    scriptKind: 'puppet',
    tags: ['hewan', 'desa', 'repo'],
  },
  {
    archetype: 'cat',
    category: 'animal',
    displayName: 'Cat',
    labelId: 'Kucing (Cat)',
    description: 'Kucing lincah berbulu halus, kumis tipis, lonceng emas, dan ekor lentik.',
    isRepoNative: true,
    defaultPrimary: '#7d828c',
    defaultAccent: '#e6b852',
    defaultVoice: 'Kore',
    defaultScale: 0.78,
    scriptKind: 'puppet',
    tags: ['hewan', 'desa', 'repo'],
  },
  {
    archetype: 'tiger',
    category: 'animal',
    displayName: 'Tiger',
    labelId: 'Harimau (Tiger)',
    description: 'Harimau gagah berbulu jingga dengan loreng gelap tegas di tubuh dan ekor.',
    isRepoNative: true,
    defaultPrimary: '#de7c33',
    defaultAccent: '#2b201c',
    defaultVoice: 'Fenrir',
    defaultScale: 0.96,
    scriptKind: 'puppet',
    tags: ['hewan', 'hutan', 'repo'],
  },
  {
    archetype: 'lion',
    category: 'animal',
    displayName: 'Lion',
    labelId: 'Singa (Lion)',
    description: 'Singa pemberani bersurai lebat cokelat keemasan dan ekor berjumbai.',
    isRepoNative: true,
    defaultPrimary: '#d9a44b',
    defaultAccent: '#7d4d25',
    defaultVoice: 'Fenrir',
    defaultScale: 1.0,
    scriptKind: 'puppet',
    tags: ['hewan', 'gagah', 'repo'],
  },
  {
    archetype: 'deer',
    category: 'animal',
    displayName: 'Deer',
    labelId: 'Rusa (Deer)',
    description: 'Rusa anggun bertanduk bercabang, bintik putih lembut, dan kaki jenjang.',
    isRepoNative: true,
    defaultPrimary: '#b57b4a',
    defaultAccent: '#f5efe2',
    defaultVoice: 'Zephyr',
    defaultScale: 0.98,
    scriptKind: 'puppet',
    tags: ['hewan', 'hutan', 'repo'],
  },
  {
    archetype: 'zebra',
    category: 'animal',
    displayName: 'Zebra',
    labelId: 'Zebra',
    description: 'Zebra dataran berkulit krem dengan belang hitam tegas dan surai tegak.',
    isRepoNative: true,
    defaultPrimary: '#f0ece1',
    defaultAccent: '#222126',
    defaultVoice: 'Puck',
    defaultScale: 1.02,
    scriptKind: 'puppet',
    tags: ['hewan', 'ladang', 'repo'],
  },
  {
    archetype: 'camel',
    category: 'animal',
    displayName: 'Camel',
    labelId: 'Unta (Camel)',
    description: 'Unta berpunuk satu warna pasir, berleher lengkung panjang dan gagah.',
    isRepoNative: true,
    defaultPrimary: '#d4ab74',
    defaultAccent: '#8e5b34',
    defaultVoice: 'Charon',
    defaultScale: 1.12,
    scriptKind: 'puppet',
    tags: ['hewan', 'petualang', 'repo'],
  },
  {
    archetype: 'elephant',
    category: 'animal',
    displayName: 'Elephant',
    labelId: 'Gajah (Elephant)',
    description: 'Gajah besar ramah bertelinga lebar, gading putih kecil, dan belalai bergerak.',
    isRepoNative: true,
    defaultPrimary: '#869099',
    defaultAccent: '#c95c50',
    defaultVoice: 'Charon',
    defaultScale: 1.18,
    scriptKind: 'puppet',
    tags: ['hewan', 'besar', 'repo'],
  },
  {
    archetype: 'bear',
    category: 'animal',
    displayName: 'Bear',
    labelId: 'Beruang (Bear)',
    description: 'Beruang cokelat tua besar bermata lembut dari pustaka CharAI.',
    isRepoNative: true,
    defaultPrimary: '#5e4030',
    defaultAccent: '#3f7d6c',
    defaultVoice: 'Charon',
    defaultScale: 1.12,
    scriptKind: 'puppet',
    tags: ['hewan', 'hutan', 'repo'],
  },
  {
    archetype: 'lamb',
    category: 'animal',
    displayName: 'Lamb',
    labelId: 'Domba Kecil (Lamb)',
    description: 'Domba kecil berbulu putih awan, wajah hitam, kalung merah & lonceng mungil.',
    isRepoNative: true,
    defaultPrimary: '#f6f3eb',
    defaultAccent: '#c9433d',
    defaultVoice: 'Kore',
    defaultScale: 0.72,
    scriptKind: 'puppet',
    tags: ['hewan', 'ladang', 'repo'],
  },
  {
    archetype: 'bird',
    category: 'animal',
    displayName: 'Songbird',
    labelId: 'Burung Penyanyi (Bird)',
    description: 'Burung kecil berbulu punggung biru dan dada jingga hangat yang suka berkicau.',
    isRepoNative: true,
    defaultPrimary: '#3f84bf',
    defaultAccent: '#e68443',
    defaultVoice: 'Kore',
    defaultScale: 0.68,
    scriptKind: 'puppet',
    tags: ['hewan', 'udara', 'repo'],
  },
  {
    archetype: 'snake',
    category: 'animal',
    displayName: 'Snake',
    labelId: 'Ular (Snake)',
    description: 'Ular tanah warna pasir bermotif cokelat yang melata lentur dan menjulurkan lidah.',
    isRepoNative: true,
    defaultPrimary: '#c7aa74',
    defaultAccent: '#694a30',
    defaultVoice: 'Zephyr',
    defaultScale: 0.78,
    scriptKind: 'puppet',
    tags: ['hewan', 'hutan', 'repo'],
  },
  {
    archetype: 'frog',
    category: 'animal',
    displayName: 'Frog',
    labelId: 'Katak (Frog)',
    description: 'Katak kolam hijau daun bermata emas dengan bintik zaitun & tenggorokan mengembung.',
    isRepoNative: true,
    defaultPrimary: '#5b9e49',
    defaultAccent: '#e6bd42',
    defaultVoice: 'Puck',
    defaultScale: 0.68,
    scriptKind: 'puppet',
    tags: ['hewan', 'air', 'repo'],
  },
  {
    archetype: 'monkey',
    category: 'animal',
    displayName: 'Monkey',
    labelId: 'Monyet (Monkey)',
    description: 'Monyet lincah berbulu cokelat, ekor melengkung panjang, dan suka melompat.',
    isRepoNative: true,
    defaultPrimary: '#8d5b36',
    defaultAccent: '#e6b852',
    defaultVoice: 'Puck',
    defaultScale: 0.84,
    scriptKind: 'puppet',
    tags: ['hewan', 'hutan', 'repo'],
  },
  {
    archetype: 'eagle',
    category: 'animal',
    displayName: 'Sea Eagle',
    labelId: 'Elang Laut (Eagle)',
    description: 'Elang laut gagah berkepala putih, sayap lebar cokelat gelap, dan paruh emas.',
    isRepoNative: true,
    defaultPrimary: '#5b4333',
    defaultAccent: '#f5f0e6',
    defaultVoice: 'Fenrir',
    defaultScale: 0.94,
    scriptKind: 'puppet',
    tags: ['hewan', 'pantai', 'repo'],
  },
];

export const CHARAI_BY_ARCHETYPE: Record<CharacterArchetype, CharAICatalogEntry> =
  CHARAI_CATALOG.reduce(
    (acc, entry) => {
      acc[entry.archetype] = entry;
      return acc;
    },
    {} as Record<CharacterArchetype, CharAICatalogEntry>
  );

export const ALL_CHARACTER_ARCHETYPES: CharacterArchetype[] = CHARAI_CATALOG.map(
  (c) => c.archetype
);

export function createCharacterFromCatalog(
  archetype: CharacterArchetype,
  customName?: string
): StoryCharacter {
  const entry = CHARAI_BY_ARCHETYPE[archetype] ?? CHARAI_BY_ARCHETYPE.tess;
  return {
    id: `${entry.archetype}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: customName || entry.displayName,
    archetype: entry.archetype,
    category: entry.category,
    primaryColor: entry.defaultPrimary,
    accentColor: entry.defaultAccent,
    hairColor: entry.defaultHair,
    skinTone: entry.defaultSkin,
    voice: entry.defaultVoice,
    personality: entry.description,
    source: entry.isRepoNative ? 'repo' : 'custom',
  };
}

/**
 * Automatically distributes N actors evenly across the 3D stage ground plane
 * with subtle depth stagger so unlimited characters remain clearly readable.
 */
export function computeAutoStageLayout(
  count: number,
  index: number
): { x: number; z: number; facing: 1 | -1 } {
  if (count <= 1) return { x: 0, z: 0.3, facing: 1 };
  const maxSpan = Math.min(6.4, 2.2 + (count - 2) * 1.15);
  const t = index / (count - 1);
  const x = Number((-maxSpan / 2 + t * maxSpan).toFixed(2));
  const z = Number((index % 2 === 0 ? 0.36 : 0.08).toFixed(2));
  const facing: 1 | -1 = x <= 0 ? 1 : -1;
  return { x, z, facing };
}

export function pickAutoMusicMood(
  env: StoryScene['environment'],
  timeOfDay: StoryScene['timeOfDay'],
  isLastScene = false
): StoryScene['musicMood'] {
  if (isLastScene) return 'celebration';
  if (env === 'night_sky' || timeOfDay === 'night') return 'mystery';
  if (timeOfDay === 'sunset' || env === 'forest') return 'magical';
  if (env === 'beach' || env === 'meadow') return 'adventure';
  return 'cheerful';
}

export function pickAutoTransition(index: number): StoryScene['transition'] {
  const order: Array<StoryScene['transition']> = ['iris', 'whip', 'fade', 'iris'];
  return order[index % order.length];
}

/**
 * Normalizes projects loaded from older localStorage versions (2-character / narrator schema)
 * into the new narrator-free multi-dialogue cinema schema.
 */
const LEGACY_NAME_MAP: Record<string, string> = {
  tess: 'Ijeh',
  kai: 'Ihsan',
  ren: 'Zidan',
};

export function normalizeStoryProject(raw: StoryProject): StoryProject {
  const safeChars: StoryCharacter[] = (raw.characters || []).map((c, idx) => {
    const fallbackArch: CharacterArchetype =
      CHARAI_BY_ARCHETYPE[c.archetype] ? c.archetype : idx === 0 ? 'tess' : 'kai';
    const entry = CHARAI_BY_ARCHETYPE[fallbackArch];
    const mappedName = LEGACY_NAME_MAP[(c.name || '').trim().toLowerCase()];
    return {
      ...c,
      name: mappedName ?? c.name,
      archetype: fallbackArch,
      category: entry.category,
      hairColor: c.hairColor || entry.defaultHair,
      skinTone: c.skinTone || entry.defaultSkin,
      source: entry.isRepoNative ? 'repo' : 'custom',
    };
  });

  if (safeChars.length === 0) {
    safeChars.push(
      createCharacterFromCatalog('tess', 'Ijeh'),
      createCharacterFromCatalog('kai', 'Ihsan')
    );
  }

  const totalScenes = (raw.scenes || []).length;
  const safeScenes: StoryScene[] = (raw.scenes || []).map((sc, idx) => {
    let cast: SceneActorState[] = Array.isArray(sc.cast) ? sc.cast : [];
    if (cast.length === 0) {
      cast = safeChars.slice(0, Math.min(2, safeChars.length)).map((ch, cIdx) => {
        const layout = computeAutoStageLayout(Math.min(2, safeChars.length), cIdx);
        return {
          characterId: ch.id,
          x: layout.x,
          z: layout.z,
          scale: CHARAI_BY_ARCHETYPE[ch.archetype]?.defaultScale ?? 1.0,
          facing: layout.facing,
          action: cIdx === 0 ? sc.leftAction || 'wave' : sc.rightAction || 'nod',
          mood: cIdx === 0 ? sc.leftMood || 'happy' : sc.rightMood || 'curious',
        };
      });
    } else {
      cast = cast.filter((a) => safeChars.some((c) => c.id === a.characterId));
    }

    let dialogues = Array.isArray(sc.dialogues) ? sc.dialogues : [];
    if (dialogues.length === 0) {
      const primaryChar =
        safeChars.find(
          (c) => sc.speakerName && c.name.toLowerCase() === sc.speakerName.toLowerCase()
        ) ?? safeChars[0];
      const fallbackText =
        sc.dialogueLine?.trim() ||
        sc.narration?.trim() ||
        'Ayo teman-teman, seru sekali di sini!';
      dialogues = [
        {
          id: `${sc.id || `scene-${idx}`}-t1`,
          characterId: primaryChar.id,
          speakerName: primaryChar.name,
          text: fallbackText,
          emotion: 'excited',
          action: 'talk',
          sfx: 'pop',
        },
      ];
    } else {
      dialogues = dialogues.map((t, tIdx) => {
        const matched =
          safeChars.find((c) => c.id === t.characterId) ??
          safeChars.find((c) => c.name.toLowerCase() === (t.speakerName || '').toLowerCase()) ??
          safeChars[0];
        return {
          ...t,
          id: t.id || `${sc.id || `scene-${idx}`}-t${tIdx + 1}`,
          characterId: matched.id,
          speakerName: matched.name,
          emotion: t.emotion || 'happy',
          sfx: t.sfx || 'none',
        };
      });
    }

    return {
      ...sc,
      index: idx,
      cast,
      dialogues,
      musicMood:
        sc.musicMood || pickAutoMusicMood(sc.environment, sc.timeOfDay, idx === totalScenes - 1),
      transition: sc.transition || pickAutoTransition(idx),
      introSfx: sc.introSfx || (idx === totalScenes - 1 ? 'fanfare' : 'whoosh'),
    };
  });

  return {
    ...raw,
    characters: safeChars,
    scenes: safeScenes,
  };
}

