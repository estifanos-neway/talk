/**
 * "Getting to know you": the reasons a new learner can pick, and the warm-up topics. Plain data, safe for the browser.
 *
 * A reason becomes the learner's first goal without an AI call: each one names the speaking skills it relies on and
 * the situations to set practice in, the same shape a goal in their own words gets (curriculum/goals.ts). The path
 * gives those skills extra weight; the learner can remove the goal later like any other.
 */

export type ReasonId = "meetings" | "interviews" | "presentations" | "studying" | "exams" | "travel" | "friends" | "everyday" | "other";

export interface Reason {
  id: ReasonId;
  label: string;
  /** Drawn icon name (see the start screens). */
  icon: "laptop" | "briefcase" | "screen" | "cap" | "pen" | "plane" | "people" | "home" | "more";
  /** The goal kept for it. Null for "Something else": no goal, the path follows what Talk hears. */
  goal: { text: string; skills: Record<string, 1 | 2 | 3>; situations: string[] } | null;
  /** Warm-up topics that suit it, shown after "Anything you like". */
  topics: string[];
}

export const REASONS: Reason[] = [
  {
    id: "meetings",
    label: "Meetings at work",
    icon: "laptop",
    goal: {
      text: "Speak up in meetings",
      skills: { "disc.main_point_first": 3, "int.answered": 3, "disc.concise": 2, "flu.fillers": 2, "flu.pausing": 1 },
      situations: ["Give a quick update in a stand-up", "Answer a question from your manager", "Disagree politely with a colleague", "Explain a delay to your team"],
    },
    topics: ["What you worked on this week", "A tool you couldn't work without", "A meeting that went well"],
  },
  {
    id: "interviews",
    label: "Job interviews",
    icon: "briefcase",
    goal: {
      text: "Do well in job interviews",
      skills: { "int.answered": 3, "disc.structure": 3, "disc.main_point_first": 2, "gram.tense": 2, "flu.fillers": 1 },
      situations: ["Tell me about yourself", "Describe a challenge you overcame", "Why do you want this job", "Ask the interviewer a question"],
    },
    topics: ["A job you enjoyed and why", "Something you're proud of", "Where you'd like to be in five years"],
  },
  {
    id: "presentations",
    label: "Presentations",
    icon: "screen",
    goal: {
      text: "Give clear presentations",
      skills: { "disc.structure": 3, "flu.pace": 2, "flu.pausing": 2, "pron.phrasing": 2, "flu.fillers": 2 },
      situations: ["Open a talk with a strong first line", "Walk through a chart", "Take a question from the audience", "Sum up the main point at the end"],
    },
    topics: ["Something you could teach in five minutes", "An idea you'd like people to try", "A book or talk that changed your mind"],
  },
  {
    id: "studying",
    label: "Studying",
    icon: "cap",
    goal: {
      text: "Speak well in class",
      skills: { "disc.structure": 2, "voc.word_choice": 2, "gram.tense": 2, "int.answered": 2, "flu.smoothness": 1 },
      situations: ["Answer a question in a seminar", "Explain your project to a teacher", "Discuss a reading with classmates", "Present a short report"],
    },
    topics: ["A subject you love", "What you're studying and why", "A teacher who made a difference"],
  },
  {
    id: "exams",
    label: "Speaking exams",
    icon: "pen",
    goal: {
      text: "Pass a speaking exam",
      skills: { "flu.smoothness": 3, "voc.range": 2, "gram.tense": 2, "disc.structure": 2, "pron.intonation": 1 },
      situations: ["Talk about yourself for two minutes", "Describe a picture", "Give your opinion and a reason", "Compare two options"],
    },
    topics: ["A person who inspired you", "A change you'd like to see in the world", "Your favourite way to relax"],
  },
  {
    id: "travel",
    label: "Travel",
    icon: "plane",
    goal: {
      text: "Get around when travelling",
      skills: { "gram.questions": 3, "flu.smoothness": 2, "voc.word_choice": 1 },
      situations: ["Ask for directions", "Check in at a hotel", "Order at a restaurant", "Sort out a problem at the airport"],
    },
    topics: ["A trip you'll never forget", "A place you would like to visit", "The best meal you had abroad"],
  },
  {
    id: "friends",
    label: "Making friends",
    icon: "people",
    goal: {
      text: "Chat easily with new people",
      skills: { "flu.smoothness": 3, "gram.questions": 2, "int.listener_fit": 2, "voc.range": 1, "flu.fillers": 1 },
      situations: ["Introduce yourself at a party", "Keep a conversation going", "Invite someone for coffee", "Tell a funny story"],
    },
    topics: ["How you spend your weekends", "A hobby you could talk about for hours", "A friend who means a lot to you"],
  },
  {
    id: "everyday",
    label: "Everyday life",
    icon: "home",
    goal: {
      text: "Feel at ease every day",
      skills: { "flu.smoothness": 2, "gram.tense": 2, "voc.word_choice": 2, "gram.questions": 1 },
      situations: ["Talk to a neighbour", "Call to make an appointment", "Explain a problem at a shop", "Chat with someone at the doctor's"],
    },
    topics: ["Your morning routine", "A meal you love", "Your neighbourhood"],
  },
  { id: "other", label: "Something else", icon: "more", goal: null, topics: [] },
];

export const reasonById = (id: unknown): Reason | null => REASONS.find((r) => r.id === id) ?? null;

/** Topics for every reason: relaxed, from all of life, never a test. */
const EVERYONE = [
  "A meal you love",
  "A place you would like to visit",
  "How you spend your weekends",
  "A film or show you enjoyed",
  "Your morning routine",
  "Something you learned recently",
  "A small thing that made you happy this week",
  "The best advice you were ever given",
  "A skill you'd like to learn",
  "Your favourite time of year",
  "A city you know well",
  "Something you'd change about your town",
];

export const ANYTHING = "Anything you like";

/**
 * Three topics after "Anything you like": the reason's own first, then everyday ones. `round` moves through the
 * rest ("Other topics"). Never repeats one already shown in the same round.
 */
export function warmUpTopics(reason: ReasonId | null, round = 0): string[] {
  const own = reasonById(reason)?.topics ?? [];
  const all = [...new Set([...own.slice(0, 1), ...EVERYONE, ...own.slice(1)])];
  const start = (round * 3) % all.length;
  return [0, 1, 2].map((i) => all[(start + i) % all.length]);
}

/** For the polite second ask: keep going on the same topic, or pick another. */
export const SECOND_TOPICS = ["A film or show you enjoyed", "Your morning routine", "A trip you'll never forget", "Something you learned recently"];
