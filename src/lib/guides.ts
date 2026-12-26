import { MINIMAL_PAIRS } from "./curriculum/minimal-pairs";
import { SKILLS_BY_ID } from "./curriculum/skills";
import { describePhoneme } from "./phonemes";

/**
 * The speaking guides at /guides: public pages that answer what people search for, then lead into the normal start.
 * They are reading, not lessons: learning stays on the one path. Keep them few and useful. Say only what is true of
 * Talk today, and no promised results, reviews or numbers. The sounds come from what the lessons use, so the two agree.
 */
export type Block =
  | { kind: "text"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "steps"; items: string[] }
  | { kind: "compare"; before: string; after: string; why: string }
  | { kind: "sounds"; rows: { name: string; pairs: [string, string][]; tips: { sound: string; tip: string }[] }[] };

export interface Guide {
  slug: string;
  /** The page's heading. */
  heading: string;
  /** The title in search results: under 60 characters. */
  title: string;
  /** Under search results: 160 characters at most. */
  description: string;
  /** One line on the list of guides. */
  line: string;
  intro: string;
  sections: { title: string; blocks: Block[] }[];
  /** What Talk does about it, beside the button. */
  talk: string;
  /** The day the words last changed, for the sitemap. */
  updated: string;
}

const UPDATED = "2026-12-26";

const sounds = (skill: string, phonemes: string[]) => ({
  name: SKILLS_BY_ID.get(skill)!.label,
  pairs: MINIMAL_PAIRS[skill].slice(0, 4),
  tips: phonemes.map(describePhoneme),
});

/** Talk points filler words out from about this many in every 100 words. */
const FILLERS_PER_100 = Math.round(SKILLS_BY_ID.get("flu.fillers")!.flagAt * 100);

export const GUIDES: Guide[] = [
  {
    slug: "speak-clearly-in-meetings",
    heading: "How to speak clearly in meetings",
    title: "How to speak clearly in meetings: Talk",
    description: "Say the main point first, pause between ideas and finish your words. Examples to copy, and a two-minute practice before your next meeting.",
    line: "Main point first, then a pause",
    intro: "Being clear is mostly about order and pauses, not accent. Four habits do most of the work.",
    sections: [
      {
        title: "Say the main point first",
        blocks: [
          { kind: "text", text: "People listen best when they know where you are going. Give the answer, then the reason." },
          {
            kind: "compare",
            before: "So we looked at the numbers, and there were some problems with the supplier, and then the tests took longer, so we might be late.",
            after: "The launch moves to Thursday. The supplier was late, so the tests need two more days.",
            why: "The news comes first. The details now explain something people already know.",
          },
        ],
      },
      {
        title: "Pause between ideas, not inside them",
        blocks: [
          { kind: "text", text: "Keep the words of one idea together, then stop for a breath. Each line here is one breath:" },
          { kind: "list", items: ["We finished the design on Monday.", "The team is testing it now.", "I need one decision from you."] },
          { kind: "text", text: "A pause feels long to you and normal to everyone else. It gives them time to catch up." },
        ],
      },
      {
        title: "Finish your words",
        blocks: [
          { kind: "text", text: "Small endings carry meaning. “We need” and “we needed” are different plans. “Can” and “can't” are opposite answers. Slow down on the last sound of the words that matter." },
        ],
      },
      {
        title: "Answer the question you were asked",
        blocks: [
          {
            kind: "compare",
            before: "Is it ready? “Well, we have been working on the login page and the emails…”",
            after: "Is it ready? “Almost. The login page works. The emails need one more day.”",
            why: "A yes, a no or an “almost” comes first. Then one or two facts.",
          },
          { kind: "text", text: "If you need time, say so: “Let me think for a second.” It sounds calmer than starting before you know the answer." },
        ],
      },
      {
        title: "Two minutes before your next meeting",
        blocks: [
          {
            kind: "steps",
            items: [
              "Write the one thing people should remember, in one sentence.",
              "Say it out loud, then add two short reasons.",
              "Record yourself on your phone and listen once.",
              "Say it again, shorter.",
            ],
          },
        ],
      },
    ],
    talk: "Talk about your week for a minute. Talk plays back a moment that was hard to follow and shows a clearer way to say it.",
    updated: UPDATED,
  },
  {
    slug: "stop-saying-um",
    heading: "How to stop saying “um”",
    title: "How to stop saying “um” and “like” when you speak: Talk",
    description: "Filler words fill the gap while you think. Learn where yours come from, how to put a short pause there instead, and three exercises to try today.",
    line: "Put a short pause there instead",
    intro: "Everyone says “um”. A few are fine. When there are many, people notice them instead of your point. The fix is a pause, not perfect speech.",
    sections: [
      {
        title: "Why it happens",
        blocks: [
          { kind: "text", text: "Your mouth is ready before your next idea is. “Um”, “like” and “you know” hold your place while you think. They often come at the start of an answer, between two ideas, and just before a word you are looking for." },
        ],
      },
      {
        title: "Swap the sound for silence",
        blocks: [
          { kind: "text", text: "You don't have to think faster. Close your lips at the end of an idea, breathe, then start the next one." },
          {
            kind: "compare",
            before: "Um, so, I think, like, we should, um, wait for the, you know, the test results.",
            after: "I think we should wait. (pause) The test results come on Friday.",
            why: "The same thinking time, used as a pause between two short sentences.",
          },
        ],
      },
      {
        title: "Three exercises",
        blocks: [
          {
            kind: "steps",
            items: [
              "Find yours. Record one minute about your day. Listen once and count each filler. Most people have one or two favourites.",
              "One idea, one breath. Tell the same story again in short sentences. Close your lips after each one.",
              "Same story, shorter. Tell it in 60 seconds, then 45, then 30. When you know the words, there is less to fill.",
            ],
          },
        ],
      },
      {
        title: "Know your first sentence",
        blocks: [
          { kind: "text", text: "The first words are the hardest. Before a call or a presentation, decide your opening sentence and say it out loud twice. Leave the rest free." },
        ],
      },
      {
        title: "How many is too many?",
        blocks: [
          { kind: "text", text: `There is no official number. Talk starts to point them out at around ${FILLERS_PER_100} in every 100 words. Below that, spend your practice on something else.` },
        ],
      },
    ],
    talk: "Talk counts your filler words from a normal minute of speaking, so you don't have to. It then shows whether they matter for you.",
    updated: UPDATED,
  },
  {
    slug: "english-pronunciation-practice",
    heading: "English sounds worth practising first",
    title: "English pronunciation practice: sounds to fix first: Talk",
    description: "Ship or sheep, light or right, seat or sea: the English sounds that turn one word into another, how to make each one, and word pairs to practise.",
    line: "The ones that turn one word into another",
    intro: "You don't need to lose your accent. Start with the sounds that turn one word into another, because those are the ones people mishear.",
    sections: [
      {
        title: "Sounds that change the word",
        blocks: [
          { kind: "text", text: "Say each pair out loud. If the two words sound the same, that sound is a good place to start." },
          {
            kind: "sounds",
            rows: [
              sounds("pron.vowel.ih_iy", ["ih", "iy"]),
              sounds("pron.vowel.ae_eh", ["ae", "eh"]),
              sounds("pron.cons.l_r", ["l", "r"]),
              sounds("pron.cons.v_w_b", ["v", "w", "b"]),
              sounds("pron.cons.s_z_sh", ["s", "z", "sh"]),
            ],
          },
        ],
      },
      {
        title: "The ends of words",
        blocks: [
          { kind: "text", text: `Dropping the last sound can make a different word: ${MINIMAL_PAIRS["pron.final_consonants"].slice(0, 4).map(([a, b]) => `“${a}” becomes “${b}”`).join(", ")}. It also hides “-ed” and “-s”, which tell people when something happened and how many there are.` },
        ],
      },
      {
        title: "What about TH?",
        blocks: [
          { kind: "text", text: "It is the famous one, but people usually understand you even when it isn't perfect. Fix the sounds above first." },
          { kind: "text", text: `When you are ready: ${describePhoneme("th").tip}` },
        ],
      },
      {
        title: "How to practise a sound",
        blocks: [
          {
            kind: "steps",
            items: [
              "Hear the difference first. Listen to both words of a pair in an online dictionary until you can tell them apart.",
              "Say the pair slowly, and feel what your tongue and lips do differently.",
              "Put the word in a sentence you would really say at work.",
              "Record it and listen. Your ears catch more when you aren't speaking.",
            ],
          },
        ],
      },
    ],
    talk: "Talk listens to you speaking normally, finds which sounds were unclear, and lets you hear them in your own voice. A sound that is just your accent can stay.",
    updated: UPDATED,
  },
  {
    slug: "job-interview-speaking-practice",
    heading: "Practise speaking for a job interview",
    title: "Job interview speaking practice, out loud: Talk",
    description: "Five questions to answer out loud, a simple shape for every answer, and how to sound calm when your mind goes blank.",
    line: "Five questions to answer out loud",
    intro: "Reading answers in your head is not practice. Saying them is. You need a simple shape, a few stories, and a voice that has already said the words once.",
    sections: [
      {
        title: "A shape for every answer",
        blocks: [
          { kind: "steps", items: ["Answer in one sentence.", "Give one real example: what happened, what you did, how it ended.", "Link it back to the job, then stop."] },
          {
            kind: "compare",
            before: "I have done many things with customers in different companies, and also some projects, and I am a hard worker.",
            after: "I'm good at calming down unhappy customers. Last year a client wanted to leave. I called them every week until the problem was fixed, and they stayed.",
            why: "One clear claim, then one story that proves it.",
          },
        ],
      },
      {
        title: "Answer these out loud",
        blocks: [
          { kind: "text", text: "Give yourself about a minute for each. Don't write a script. Three key words are enough." },
          {
            kind: "list",
            items: [
              "Tell me about yourself.",
              "Describe a challenge you overcame.",
              "Why do you want this job?",
              "Tell me about a decision you disagreed with.",
              "What would you like to ask us?",
            ],
          },
        ],
      },
      {
        title: "Watch your tenses",
        blocks: [
          { kind: "text", text: "Stories about past work need past verbs all the way through: “I led”, “we changed”, “it worked”. Use “I have” for what is still true: “I have worked here for three years.”" },
        ],
      },
      {
        title: "When your mind goes blank",
        blocks: [
          { kind: "text", text: "Buy a moment with words you already know:" },
          { kind: "list", items: ["“That's a good question. Let me think for a second.”", "“Do you mean in my current job, or in general?”", "“Let me start again, more simply.”"] },
        ],
      },
    ],
    talk: "Choose “Job interviews” when you start. Answer out loud, hear what to fix in your own voice, then say it better.",
    updated: UPDATED,
  },
];

export const guideBySlug = (slug: string): Guide | null => GUIDES.find((g) => g.slug === slug) ?? null;
