/**
 * The fixed list of teachable speaking skills. Every analyser tags its findings with one of these ids, so issues can
 * be counted across recordings, tracked over time and turned into a path.
 *
 * Ids are stable: never rename one (stored observations refer to it). Add new skills instead.
 *
 * Two kinds of evidence:
 * - "rate": errors out of opportunities (e.g. unclear /ɪ/ sounds out of all /ɪ/ sounds). Lower is better.
 * - "score": a 0-100 judgement per recording (e.g. how well structured the answers were). Higher is better.
 *
 * Impact says how much a problem gets in the way of being understood (not how far it is from a native accent):
 * 3 = high, 2 = medium, 1 = low. Based on comprehensibility research (Saito, Trofimovich & Isaacs; functional load).
 */

export type Axis = "pronunciation" | "fluency" | "grammar" | "vocabulary" | "structure";
export type EvidenceKind = "rate" | "score";

export interface Skill {
  id: string;
  axis: Axis;
  /** Short name the user sees, e.g. "Ship or sheep". */
  label: string;
  /** What a chapter on it asks the user to do, as its title on the path: at most 6 words, e.g. "Answer first, then explain". */
  action: string;
  /** One plain sentence on what it is. */
  description: string;
  kind: EvidenceKind;
  impact: 1 | 2 | 3;
  /** Azure (SAPI-style) phoneme symbols this skill covers, for pronunciation contrasts. */
  phonemes?: string[];
  /**
   * When it counts as a problem.
   * rate: flag when clearly above `flagAt`, clear when clearly below `clearAt` (two thresholds so it doesn't flip).
   * score: flag when clearly below `flagAt`, clear when clearly above `clearAt`.
   */
  flagAt: number;
  clearAt: number;
  /** Minimum raw opportunities (rate) or recordings (score) before it can be flagged. */
  minEvidence: number;
  /** Skills that should be solid before this one is taught (light ordering, not a strict tree). */
  after?: string[];
  /** False when no analyser produces evidence for it yet; it's listed so the path can include it later. */
  measured: boolean;
}

// Pronunciation rates are "share of this sound's occurrences scored below 60 by Azure".
const pron = (id: string, label: string, description: string, phonemes: string[], impact: 1 | 2 | 3): Omit<Skill, "action"> => ({
  id,
  axis: "pronunciation",
  label,
  description,
  kind: "rate",
  impact,
  phonemes,
  flagAt: 0.25,
  clearAt: 0.12,
  minEvidence: 15,
  measured: true,
});

// Grammar rates are "mistakes per clause" (about 8 words), so the thresholds are small.
const gram = (id: string, label: string, description: string, impact: 1 | 2 | 3, after?: string[]): Omit<Skill, "action"> => ({
  id,
  axis: "grammar",
  label,
  description,
  kind: "rate",
  impact,
  flagAt: 0.03,
  clearAt: 0.015,
  minEvidence: 60,
  after,
  measured: true,
});

const SKILL_DEFS: Omit<Skill, "action">[] = [
  // --- Pronunciation: vowel and consonant contrasts --------------------------------------------------------------
  pron("pron.vowel.ih_iy", "Ship or sheep", "The short 'i' in sit and the long 'ee' in seat.", ["ih", "iy"], 3),
  pron("pron.vowel.ae_eh", "Bad or bed", "The open 'a' in cat and the 'e' in bed.", ["ae", "eh"], 3),
  pron("pron.vowel.uh_uw", "Full or fool", "The short 'oo' in good and the long 'oo' in food.", ["uh", "uw"], 2),
  pron("pron.vowel.ah_aa_ao", "Cut, cot or caught", "The 'u' in but, the 'a' in father and the 'aw' in thought.", ["ah", "aa", "ao"], 2),
  pron("pron.vowel.weak", "Weak vowels", "The short, relaxed 'uh' in about and the 'er' in her, which give English its rhythm.", ["ax", "er"], 2),
  pron("pron.vowel.glides", "Gliding vowels", "Vowels that move, like 'ay' in day, 'oh' in go, 'eye' in my and 'ow' in now.", ["ey", "ow", "ay", "aw", "oy"], 1),
  pron("pron.cons.l_r", "L and R", "The 'l' in light and the 'r' in right.", ["l", "r"], 3),
  pron("pron.cons.v_w_b", "V, W and B", "The 'v' in very, the 'w' in we and the 'b' in but.", ["v", "w", "b"], 2),
  pron("pron.cons.s_z_sh", "S, Z and SH", "The hissing and buzzing sounds in see, is, she and measure.", ["s", "z", "sh", "zh"], 2),
  pron("pron.cons.ch_j_y", "CH, J and Y", "The 'ch' in check, the 'j' in job and the 'y' in yes.", ["ch", "jh", "y"], 2),
  pron("pron.cons.stops", "P, T, K, B, D, G", "The popping sounds at the start and middle of words.", ["p", "t", "k", "d", "g"], 2),
  pron("pron.cons.nasals", "M, N and NG", "The humming sounds in me, no and sing.", ["m", "n", "ng"], 1),
  pron("pron.cons.f_h", "F and H", "The 'f' in five and the 'h' in how.", ["f", "h", "hh"], 1),
  pron("pron.cons.th", "TH", "The 'th' in think and this. Easy to understand even when it isn't perfect.", ["th", "dh"], 1),
  {
    id: "pron.final_consonants",
    axis: "pronunciation",
    label: "Word endings",
    description: "Saying the last sound of a word, like the 't' in 'want' or the 's' in 'needs'. Dropped endings can change meaning.",
    kind: "rate",
    impact: 3,
    flagAt: 0.25,
    clearAt: 0.12,
    minEvidence: 20,
    measured: true,
  },
  {
    id: "pron.word_stress",
    axis: "pronunciation",
    label: "Word stress",
    description: "Putting the beat on the right syllable, like deVELopment, not develOPment.",
    kind: "rate",
    impact: 3,
    flagAt: 0.15,
    clearAt: 0.07,
    minEvidence: 20,
    measured: false,
  },
  // --- Pronunciation: rhythm and melody --------------------------------------------------------------------------
  {
    id: "pron.phrasing",
    axis: "pronunciation",
    label: "Pausing in the right places",
    description: "Keeping phrases together and pausing between ideas, not in the middle of them.",
    kind: "rate",
    impact: 2,
    flagAt: 0.08,
    clearAt: 0.04,
    minEvidence: 60,
    measured: true,
  },
  {
    id: "pron.intonation",
    axis: "pronunciation",
    label: "Lively voice",
    description: "Letting your voice rise and fall to show what matters, instead of staying flat.",
    kind: "rate",
    impact: 2,
    flagAt: 0.1,
    clearAt: 0.05,
    minEvidence: 60,
    after: ["pron.phrasing"],
    measured: true,
  },
  // --- Fluency --------------------------------------------------------------------------------------------------
  {
    id: "flu.fillers",
    axis: "fluency",
    label: "Fewer filler words",
    description: "Replacing 'um', 'like' and 'you know' with a short, calm pause.",
    kind: "rate",
    impact: 2,
    flagAt: 0.03, // about 4 a minute at a normal pace
    clearAt: 0.015,
    minEvidence: 150,
    measured: true,
  },
  {
    id: "flu.pausing",
    axis: "fluency",
    label: "Fewer long hesitations",
    description: "Keeping going without long silences while you search for words.",
    kind: "rate",
    impact: 2,
    flagAt: 0.02,
    clearAt: 0.008,
    minEvidence: 150,
    measured: true,
  },
  {
    id: "flu.pace",
    axis: "fluency",
    label: "Comfortable pace",
    description: "Speaking at a pace listeners can follow: not rushed, not dragging.",
    kind: "score",
    impact: 2,
    flagAt: 65,
    clearAt: 80,
    minEvidence: 3,
    measured: true,
  },
  {
    id: "flu.smoothness",
    axis: "fluency",
    label: "Smooth delivery",
    description: "Speaking in smooth runs of words rather than stopping and starting.",
    kind: "score",
    impact: 2,
    flagAt: 60,
    clearAt: 75,
    minEvidence: 3,
    measured: true,
  },
  // --- Grammar --------------------------------------------------------------------------------------------------
  gram("gram.tense", "Verb tenses", "Using the right tense to show when something happened: did, have done, will do.", 3),
  gram("gram.agreement", "Subject and verb agree", "He goes, they go; the team is, the people are.", 1),
  gram("gram.articles", "A, an and the", "Choosing between a, an, the or nothing before a noun.", 1),
  gram("gram.prepositions", "Small linking words", "Words like in, on, at, for and to.", 1),
  gram("gram.plurals", "Plurals and amounts", "One file, two files; much time, many people.", 1),
  gram("gram.word_order", "Word order", "Putting words in the order English expects.", 2),
  gram("gram.questions", "Asking questions", "Question forms like 'Can you…?', 'Why did…?' and 'Do you know where it is?'.", 3, ["gram.word_order"]),
  gram("gram.verb_patterns", "Verb patterns", "Which form follows a verb: want to go, enjoy going, can go, should have gone.", 2, ["gram.tense"]),
  gram("gram.word_forms", "Word forms", "Choosing the right form of a word: quick or quickly, decide or decision.", 1),
  gram("gram.missing_words", "Complete sentences", "Including words a sentence needs, like 'it' in 'it is ready' or 'is' in 'she is busy'.", 2),
  gram("gram.pronouns", "He, she, it and they", "Using the right pronoun and making clear who it refers to.", 2),
  gram("gram.conditionals", "If sentences", "If we ship today, we'll…; if we had known, we would have….", 2, ["gram.tense"]),
  // --- Vocabulary -----------------------------------------------------------------------------------------------
  {
    id: "voc.word_choice",
    axis: "vocabulary",
    label: "Precise words",
    description: "Choosing the word that says exactly what you mean, and natural word pairs like 'make a decision'.",
    kind: "rate",
    impact: 1,
    flagAt: 0.05,
    clearAt: 0.02,
    minEvidence: 60,
    measured: true,
  },
  {
    id: "voc.range",
    axis: "vocabulary",
    label: "Varied words",
    description: "Using a range of words instead of repeating the same few.",
    kind: "score",
    impact: 1,
    flagAt: 45,
    clearAt: 60,
    minEvidence: 3,
    measured: true,
  },
  // --- Structure: explaining ideas and answering questions --------------------------------------------------------
  {
    id: "disc.structure",
    axis: "structure",
    label: "Clear structure",
    description: "Organising what you say so listeners can follow: point, reasons, example.",
    kind: "score",
    impact: 3,
    flagAt: 60,
    clearAt: 75,
    minEvidence: 3,
    measured: true,
  },
  {
    id: "disc.main_point_first",
    axis: "structure",
    label: "Main point first",
    description: "Starting with your answer or main point, then the details.",
    kind: "rate",
    impact: 3,
    flagAt: 0.4,
    clearAt: 0.2,
    minEvidence: 6,
    measured: true,
  },
  {
    id: "disc.concise",
    axis: "structure",
    label: "Concise",
    description: "Saying it in fewer words, without repeating or drifting off.",
    kind: "rate",
    impact: 2,
    flagAt: 0.4,
    clearAt: 0.2,
    minEvidence: 6,
    after: ["disc.main_point_first"],
    measured: true,
  },
  {
    id: "int.answered",
    axis: "structure",
    label: "Answering the question",
    description: "Answering what was actually asked, directly.",
    kind: "rate",
    impact: 3,
    flagAt: 0.35,
    clearAt: 0.15,
    minEvidence: 6,
    measured: true,
  },
  {
    id: "int.listener_fit",
    axis: "structure",
    label: "Right for your listeners",
    description: "Giving the information your listeners need, at their level (for example, no jargon for non-experts).",
    kind: "score",
    impact: 2,
    flagAt: 60,
    clearAt: 75,
    minEvidence: 3,
    after: ["int.answered"],
    measured: true,
  },
];

/** Chapter titles: what the user will do. Kept short on purpose; a test checks the length. */
const ACTIONS: Record<string, string> = {
  "pron.vowel.ih_iy": "Tell “ship” from “sheep”",
  "pron.vowel.ae_eh": "Tell “bad” from “bed”",
  "pron.vowel.uh_uw": "Tell “full” from “fool”",
  "pron.vowel.ah_aa_ao": "Tell “cut” from “cot”",
  "pron.vowel.weak": "Relax the small vowels",
  "pron.vowel.glides": "Let long vowels glide",
  "pron.cons.l_r": "Make L and R distinct",
  "pron.cons.v_w_b": "Keep V, W and B apart",
  "pron.cons.s_z_sh": "Sharpen S, Z and SH",
  "pron.cons.ch_j_y": "Sharpen CH, J and Y",
  "pron.cons.stops": "Pop your P, T and K",
  "pron.cons.nasals": "Hum your M, N and NG",
  "pron.cons.f_h": "Breathe out F and H",
  "pron.cons.th": "Soften your TH",
  "pron.final_consonants": "Finish your words",
  "pron.word_stress": "Stress the right syllable",
  "pron.phrasing": "Pause between ideas",
  "pron.intonation": "Let your voice rise and fall",
  "flu.fillers": "Pause instead of saying “um”",
  "flu.pausing": "Keep going through the gaps",
  "flu.pace": "Slow down so people can follow",
  "flu.smoothness": "Speak in smooth runs",
  "gram.tense": "Get the timing right",
  "gram.agreement": "Match the verb to the subject",
  "gram.articles": "Pick a, an or the",
  "gram.prepositions": "Choose the right small word",
  "gram.plurals": "Get one and many right",
  "gram.word_order": "Put words in order",
  "gram.questions": "Ask questions the English way",
  "gram.verb_patterns": "Use the right verb form",
  "gram.word_forms": "Pick the right word form",
  "gram.missing_words": "Say the whole sentence",
  "gram.pronouns": "Make clear who you mean",
  "gram.conditionals": "Get your “if” sentences right",
  "voc.word_choice": "Find the precise word",
  "voc.range": "Vary your words",
  "disc.structure": "Give it a clear shape",
  "disc.main_point_first": "Lead with your main point",
  "disc.concise": "Say it in fewer words",
  "int.answered": "Answer first, then explain",
  "int.listener_fit": "Speak to your listeners",
};

export const SKILL_LIST: Skill[] = SKILL_DEFS.map((s) => ({ ...s, action: ACTIONS[s.id] ?? s.label }));

export const SKILLS_BY_ID = new Map(SKILL_LIST.map((s) => [s.id, s]));

export function skill(id: string): Skill {
  const s = SKILLS_BY_ID.get(id);
  if (!s) throw new Error(`Unknown skill: ${id}`);
  return s;
}

export const GRAMMAR_SKILL_IDS = SKILL_LIST.filter((s) => s.axis === "grammar").map((s) => s.id) as [string, ...string[]];

/** Which pronunciation contrast a phoneme belongs to. */
export const SKILL_FOR_PHONEME = new Map<string, string>(SKILL_LIST.flatMap((s) => (s.phonemes ?? []).map((p) => [p, s.id] as const)));

export const AXIS_LABEL: Record<Axis, string> = {
  pronunciation: "Pronunciation",
  fluency: "Fluency",
  grammar: "Grammar",
  vocabulary: "Vocabulary",
  structure: "Structure and answers",
};
