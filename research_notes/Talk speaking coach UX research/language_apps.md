# UI/UX Teardown: How Language-Learning and Pronunciation Apps Teach Speaking and Show Feedback and Progress (as of late 2026)

Scope: Duolingo (incl. Max: Video Call with Lily, Roleplay, Explain My Answer, path/Duolingo Score), Speak, ELSA Speak, BoldVoice, Babbel (Babbel Speak), Busuu, Praktika, Loora, Cambly, Google (Search speaking practice, Translate practice), Pimsleur, Say It (Oxford), Langua, Talkpal.

Source-quality caveat for the report writer: official primary sources were available for Duolingo (blog), Google (blog, TechCrunch), Babbel (press, heise, Bloomberg), Busuu (press release), ELSA (help centre and efficacy page, vendor-authored), BoldVoice (home page). Detailed UI descriptions for Speak, Praktika, Loora, Talkpal and Langua come mostly from third-party review blogs, and many of those are written by competing apps (LanguaTalk/Langua, practiceme, SpeakShark, EnglishTalky, Makeheadway). Treat their judgments with care. The best hands-on UI descriptions are the Lingtuitive Speak review (209 days of use) and the LanguaTalk Praktika review.

---

## 1. How does each app show "where you are" on a scale at a glance? (level and progress displays, onboarding and placement)

### Takeaway
The dominant metaphor is a **vertical path or map of nodes** (Duolingo, copied by many), increasingly paired with a **CEFR-anchored number** (Duolingo Score; ELSA's score mapped to CEFR/IELTS/TOEFL bands; Praktika's self-selected A1 to C1). Speak uses **concept mastery percentages**, and pronunciation-only apps (ELSA, BoldVoice) use **per-sound and overall scores**. Onboarding is usually a short self-report of goal, level and daily time (Praktika, Google Translate, ELSA daily goal), sometimes plus a speaking assessment (ELSA).

### Cited Findings

**Duolingo: path, units, Duolingo Score**
- Path UI (launched to all learners on 1 Nov 2022): a vertical, swirling line of pebble-shaped circles, one per level. Grey circles are not yet done, colourful circles are spread along the path, and completed levels turn gold. Lessons are grouped into units whose headers state the can-do goal, e.g. "get directions" instead of "City 3." Stories appear as a pebble with a book icon. Tips moved into a guidebook icon at the top right of each unit. "Quirky characters cheer learners along the path." A floating arrow (bottom right) jumps back to your current spot. Tapping a circle shows a popup about its topic. A chest icon opens Quests, and a barbell icon opens Practice Hub (Super subscribers) — [Duolingo blog, 6 May 2022](https://blog.duolingo.com/new-duolingo-home-screen-design/)
- Rationale for the path: lessons are ordered by spaced repetition and mix new and review lessons, so "review feels like forward progress." It was also meant to answer learners' uncertainty about using the app "the correct way." The post gives no outcome data — [Duolingo blog](https://blog.duolingo.com/new-duolingo-home-screen-design/)
- Path vs old skill tree: learners on the new path had higher reading and listening scores than those on the old tree, and path learners scored above the expected A2 level — [Duolingo efficacy summary, 26 Sep 2024](https://blog.duolingo.com/results-duolingo-efficacy-studies)
- Duolingo Score: "a granular measure of progress through a CEFR-aligned course." It rises as you complete lessons and units, and unlocks after Unit 1. It is shown for Spanish, French and English courses — [Duolingo blog](https://blog.duolingo.com/duolingo-score/). Third-party guides say it runs 0 to 160 and that ~130 corresponds to B2 — [duoplanet](https://duoplanet.com/duolingo-score/); [duolingoguides](https://duolingoguides.com/what-are-the-levels-in-duolingo/). This range is not confirmed by the official post.
- All new Duolingo courses are aligned to CEFR. Aligning an existing course "often means totally restructuring it from the ground up" — [Duolingo blog](https://blog.duolingo.com/the-nuts-and-bolts-of-course-creation-at-duolingo/)
- Video Call nodes appear on the path with a video-camera icon. The hover popup reads "Video call: Lily" with the Max logo and Call or Skip buttons — [Duolingo blog, Sep 2024](https://blog.duolingo.com/video-call)

**Speak**
- Progress is shown as concept mastery. Concepts are sentence patterns (e.g. "me gusta el [noun]"), each with a mastery percentage. The Mastery Score screen showed "140 total concepts at 39% mastery," broken down by level. Smart Review (5 to 25 min, in speaking or listening mode) prioritises the weakest concepts — [Lingtuitive 209-day review](https://lingtuitive.com/blog/speak-review)
- Leaderboards are tiered with a promotion zone, showing rank and XP (e.g. "rank 6, 192 XP") and a countdown to promotion — [Lingtuitive](https://lingtuitive.com/blog/speak-review)
- Unit structure: video lesson, then speaking drill, then vocab builder, then roleplay or AI Q&A. An AI tutor replaces the human video host from pre-intermediate — [LanguaTalk](https://languatalk.com/blog/speak-app-review/); [Lingtuitive](https://lingtuitive.com/blog/speak-review)

**ELSA Speak**
- An initial assessment test on first install builds a personalised Learning Path and a daily "Today's Task." The dashboard shows progress, streaks, leaderboards and badges. The daily goal is selectable from 5 to 40 minutes — [ELSA official review page](https://elsaspeak.com/en/news-events/elsa-speak-review)
- Each recording gets an overall ELSA speaking score plus benchmark estimates against IELTS, CEFR, TOEFL, PTE and TOEIC — [ELSA help centre](https://elsanow.freshdesk.com/en/support/solutions/articles/31000177480-feedback)
- The Speech Analyzer home screen shows estimated IELTS band and TOEFL scores, with five categories that each get a score and a tip — [ELSA](https://elsaspeak.com/?p=16114); launch coverage [TechCrunch, 27 Oct 2022](https://techcrunch.com/2022/10/27/english-learning-startup-elsa-launches-speech-analyzer-to-help-people-gain-conversational-confidence)
- The overall score is built from five metrics weighted 20% each: Pronunciation, Stress, Intonation, Fluency, Listening (per a summary of ELSA's FAQ). The FAQ also maps score ranges to CEFR and IELTS bands and recommends 1 to 2 minute recordings for accuracy — [ELSA school FAQ via search snippet](https://elsaschool-support.freshdesk.com/en/support/solutions/articles/31000177613-faq-about-elsa-s-speech-analysis-technology) (page returned 404 on direct fetch, so the mapping table could not be verified); [ELSA review citing FAQ](https://makeheadway.com/blog/elsa-speak-review/)

**Praktika**
- Onboarding asks for daily study time, a goal (Travel, Living Abroad, Career Growth), related skills, a self-selected CEFR level (A1 to C1) and interests. The reviewer saw no placement test. Changing goals resets progress. The Practice tab has ~140 conversation topics — [LanguaTalk, updated 23 Jun 2026](https://languatalk.com/blog/praktika-review/)

**Google Translate practice (beta, launched 26 Aug 2025)**
- You tap "practice," set your skill level and goals, and Translate generates scenarios on the fly. Exercises "track your daily progress" — [Google blog](https://blog.google/products-and-platforms/products/translate/language-learning-live-translate/)
- Google Search speaking practice (Oct 2023) let users "advance to harder difficulty stages" and sign up for daily reminders — [TechCrunch](https://techcrunch.com/2023/10/19/google-takes-aim-at-duolingo-with-new-english-tutoring-tool)

**BoldVoice**
- Personalised learning paths, daily practice exercises, progress tracking, and "scores that track their progress." The home page describes no named levels or single accent score — [BoldVoice](https://boldvoice.com/)

### Inferences
- The patterns that converge across apps are: (a) one forward-moving path, where review counts as progress, (b) one CEFR-linked number for credibility, and (c) granular sub-scores (per concept or per sound) for actionability. A speaking coach could combine a path or map with a CEFR-anchored score and a per-skill breakdown (pronunciation, fluency, grammar, vocabulary), as ELSA does.
- Duolingo's unit headers phrased as can-do goals ("get directions") are a cheap way to make progress meaningful without reading lists of grammar.

### Gaps
- Exact Duolingo Score range and CEFR cut-offs are not stated in official sources found.
- ELSA's EPS-to-CEFR/IELTS mapping table could not be retrieved directly.
- No concrete level display found for Loora, Cambly, Babbel Speak, Busuu Conversations or Pimsleur's AI coach.

---

## 2. How does each app present pronunciation errors so a non-expert understands and can fix them?

### Takeaway
The standard is **traffic-light colour on words, then drill down to the sound**: green (correct), yellow or orange (close), red (wrong) at word and phoneme level (ELSA; similar in BoldVoice). Tapping a word typically reveals the faulty sound, a native model, your own recording and a tip. Lighter-weight apps (Speak, Duolingo) only mark words as recognised or not. Speak deliberately avoids "wrong" messaging: correct words turn green and misses simply stay uncoloured. Video or animated articulation guidance (dialect-coach videos in BoldVoice, tongue/mouth guidance in ELSA) is the main way apps explain *how* to fix a sound. Waveform and stress displays survive mainly in reference tools (Oxford Say It).

### Cited Findings

**ELSA Speak**
- Colour-coded feedback on words and sounds: green is correct, yellow is close but needs work, red is incorrect. Regular mode highlights the specific mispronounced phoneme. Tapping a highlighted word shows the sound at fault, an example pronunciation, your recording, a comparison with the correct one, and suggestions. The 2026 Advanced mode (Premium) adds full-word accuracy, rhythm and overall quality — [EnglishTalky (competitor blog), Jul 2026](https://englishtalky.com/official-elsa-speak-pronunciation-feedback-features-2026/)
- Multiple reviewers describe green, yellow/orange and red at the sound level — [Makeheadway](https://makeheadway.com/blog/elsa-speak-review/); [The Learning Standard](https://thelearningstandard.org/apps/elsa-speak)
- The Pronunciation Coach gives colour-coded feedback "plus guidance on tongue position, mouth shape, and breath control." The Dictionary lets you look up any word, record yourself and get an instant score. Shadowing Practice targets rhythm, word stress and intonation — [ELSA official](https://elsaspeak.com/en/news-events/elsa-speak-review)
- An example of feedback naming a confusion: a word "was heard as" a different word — [aitools-directory](https://www.aitools-directory.com/tools/elsa-speak-speaking-pronunciation-coach/)
- Accuracy caveat: "the raw score may be noisy while the feedback pattern remains useful" — [The Learning Standard](https://thelearningstandard.org/apps/elsa-speak). Users report the recogniser sometimes marks correct speech as wrong — [Makeheadway](https://makeheadway.com/blog/elsa-speak-review/)

**BoldVoice**
- "Instant pronunciation feedback as you speak." Mistakes are analysed at the sound level with personalised tips, and the app also shows separate "Sound feedback" and "Stress feedback" screens. Video lessons come from "Hollywood dialect coaches" — [BoldVoice](https://boldvoice.com/)
- Reviewers report "a detailed score on each sound and specific suggestions for improvement for every word" and phoneme-level feedback, which they contrast with the word-level-only scoring of most apps — [Medium review](https://medium.com/@emmamillerw1990/boldvoice-review-can-it-improve-your-accent-3f1d8308138d); [practiceme (competitor)](https://practiceme.app/vs/boldvoice)
- Feedback targets a standardised American pronunciation rather than regional US accents (developer statement) — [App Store reviews](https://apps.apple.com/us/app/boldvoice-accent-training/id1567841142?see-all=reviews&platform=iphone)
- US App Store rating ~4.8 from ~54k ratings — [App Store](https://apps.apple.com/us/app/boldvoice-accent-training/id1567841142?see-all=reviews&platform=iphone)

**Speak**
- Video lessons use "blue karaoke-style highlighting" that tracks your speech as you say a phrase, plus a "Can't speak now" toggle. In speaking drills, correct words turn green and an incorrect word stays unhighlighted, "so you see what to fix without a 'wrong, try again' message." Two play buttons compare the AI voice with your own recording. Brief grammar callouts appear inline — [Lingtuitive](https://lingtuitive.com/blog/speak-review)
- Recognition is lenient: it accepts close-enough pronunciation, sometimes too much so (it accepted "frijol" for "frijero") — [Lingtuitive](https://lingtuitive.com/blog/speak-review)
- Reviewers disagree on feedback depth. One says it highlights sounds, stress and pacing. Others call Spanish pronunciation feedback "basic" and post-session feedback a "brief summary of errors" — [Makeheadway](https://makeheadway.com/blog/speak-app-review/); [LanguaTalk](https://languatalk.com/blog/speak-app-review/)

**Duolingo**
- Pronunciation practice is mostly via the microphone icon on translation exercises: your speech is transcribed into the answer box, and you can edit it before submitting — [Duolingo blog, Jun 2023](https://blog.duolingo.com/sneaky-pronunciation-practice)
- Video Call does not correct grammar during the call, and mistakes carry no penalty — [Duolingo blog](https://blog.duolingo.com/video-call)
- After a call, a transcript is available. One reviewer says it shows what the microphone heard without correcting pronunciation, while another describes written feedback — [practiceme](https://practiceme.app/vs/duolingo-max); [Duolingo blog](https://blog.duolingo.com/duolingo-max) (conflicting accounts)

**Oxford "Say It" (Phona Ltd with OUP)**
- Users compare their recording against the Oxford model. They see the soundwave, the syllables and which are stressed, and can tap IPA phoneme symbols. It has 70,000+ Oxford recordings, but users complain the content is mostly British; the developer cites 36,000+ American pronunciations — [App Store listing](https://apps.apple.com/us/app/-/id919978521); [Medium review](https://medium.com/@emmamillerw1990/say-it-app-review-does-it-meet-your-english-learning-needs-afe54b94af26)

**Google**
- Translate added pronunciation practice around Apr 2026 (20th anniversary). It scores pronunciation in English, Spanish and Hindi (US and India), and tapping "Pronounce" shows phonetic spelling to say aloud — [Digital Trends](https://www.digitaltrends.com/phones/you-can-now-practice-your-pronunciation-in-google-translate/); [Technology.org](https://www.technology.org/2026/04/30/google-adds-speech-practice-feature-to-translate-app/)
- Search speaking practice (2023) gave feedback on meaning rather than sounds: semantic feedback (was the answer relevant and understandable to a hypothetical partner?), grammar suggestions, and example answers at several complexity levels. Grammar-correction models were adapted to speech transcripts, including accented speech — [TechCrunch, Oct 2023](https://techcrunch.com/2023/10/19/google-takes-aim-at-duolingo-with-new-english-tutoring-tool)

**Pimsleur Voice Coach**
- Records your pronunciation, compares it with a native speaker and gives a numeric score. A reviewer says it is "not always precise enough to correct one specific sound." It is included in All Access — [Makeheadway](https://makeheadway.com/blog/pimsleur-review/); [Pimsleur App Store](https://apps.apple.com/app/id1405735469)

**Talkpal / Loora**
- Talkpal: word-level scoring with no phoneme feedback, per a competitor — [SpeakShark](https://speakshark.com/blog/talkpal-review-2026). Another reviewer calls its scoring the app's strongest feature — [Makeheadway](https://makeheadway.com/blog/talkpal-review/)
- Loora: Common Sense Media (2024) found that "even as fluent English speakers, our reviewers received surprisingly low pronunciation scores" — [Common Sense Media](https://www.commonsensemedia.org/ai-ratings/loora)

### Inferences
- What helps non-experts most is a layered design: colour at word level first, tap for sound level, then a fix (native audio, own audio, a mouth or tongue tip or video). Raw IPA and waveforms appear mainly in expert or reference tools (Say It), not in mainstream coaches.
- Speak's "green for right, nothing for wrong" choice and Duolingo's "no corrections during the call" both show a deliberate trade: less correction in exchange for less speaking anxiety.
- Scoring accuracy is the main credibility risk. Fluent and native speakers getting low scores (Loora, ELSA complaints) erodes trust, so a coach should show uncertainty or focus on patterns rather than absolute numbers.

### Gaps
- No reliable source found describing pitch or intonation curve visualisations in any current mainstream app. Mouth/tongue animation specifics in ELSA (video vs diagram) are not confirmed by a primary source.
- BoldVoice screen layout (colours, score format) is not described in accessible sources.
- No independent validation of ELSA or BoldVoice scoring was found (see Q4).

---

## 3. How do AI conversation and role-play features work in the UI (avatars, video calls, hints, transcripts, end-of-call feedback)? Including lesson formats and design that reduces reading

### Takeaway
Three UI archetypes have emerged:
1. **Phone or video call with an animated character.** Duolingo Lily, Praktika avatars and Loora are full-screen, voice-only, short (1 to 3 min), and correct little or nothing during the call.
2. **Chat-style roleplay with a feedback button per turn** (Praktika, Langua, ELSA Role Play), or an end-of-session feedback card (Duolingo Roleplay: accuracy and complexity plus tips).
3. **Scaffolded scenario with tasks**, for example Speak Free Talk (scenario, avatar, background and three optional tasks), Google Translate practice (scenario with hints), and Babbel Speak (calm, voice-led, visual cues for when to speak).

Reading is reduced through audio-first lessons (Pimsleur), karaoke highlighting, voice-only calls, "say it in English and we'll translate" fallbacks (Speak), and calm visual speak cues (Babbel Speak).

### Cited Findings

**Duolingo Video Call with Lily (Max; announced Sep 2024; architecture post Apr 2025)**
- UI: a "Calling Lily…" screen with a red hang-up button, then Lily's animated avatar fills the screen while she speaks. Early calls last about 1 minute and later ones up to 3 minutes. Lily pauses while "thinking," adapts to level and does not correct grammar. Learners can ask her to repeat, slow down, or say they don't understand, and they can skip the node if they can't speak right now. Lily is "sassy," and her sarcasm increases as learners advance — [Duolingo blog](https://blog.duolingo.com/video-call)
- A cover image shows Lily waiting for the learner to press a green accept button — [Duolingo blog, 22 Apr 2025](https://blog.duolingo.com/ai-and-video-call/)
- Call structure: (1) an opener drawn from greetings set per CEFR level, (2) a first question written while the phone is "ringing" (e.g. "What kind of music do you like listening to?"), (3) free conversation, (4) a closer, where after N exchanges the system prompts Lily with "Psst! Say it's time to go." The learner's CEFR level (e.g. A2) is in the prompt. Mid-call checks make Lily rephrase if the learner seems confused, react with excitement to shared interests, end the call on inappropriate content, and drop her topic if the learner wants to lead. After the call an LLM extracts a "List of Facts" (e.g. has two dogs, studies architecture, likes tacos) that Lily uses in later calls — [Duolingo blog](https://blog.duolingo.com/ai-and-video-call/); [ZenML summary](https://www.zenml.io/llmops-database/structured-llm-conversations-for-language-learning-video-calls)
- Reviewers mention an in-call XP counter, tap-to-speak, and a reviewable transcript in which you can replay Lily's lines — [practiceme](https://practiceme.app/vs/duolingo-max); [Duolingo blog](https://blog.duolingo.com/duolingo-max)
- Duolingo published a 2025 whitepaper, "Video Call improves Japanese English learners' speaking skills" — [Duolingo papers PDF](https://duolingo-papers.s3.amazonaws.com/reports/Duolingo_whitepaper_language_video_call_improves_speaking_2025.pdf) (returned 403; contents not verified).

**Duolingo Roleplay and Explain My Answer (Max, launched 14 Mar 2023)**
- Roleplay: learners tap a character in "Side Quests" off the path, for scenarios such as ordering coffee in Paris, shopping for furniture with Eddy, or planning a vacation with Lin. It earns XP, and humans write the starting prompts to match course position. "After the interaction, learners get AI-powered feedback on the accuracy and complexity of their responses," plus tips for future conversations, delivered by an avatar that pops up — [Duolingo blog](https://blog.duolingo.com/duolingo-max)
- Explain My Answer: a chat that explains the grammar behind an answer after an exercise, with thumbs-up or thumbs-down rating — [Duolingo blog](https://blog.duolingo.com/duolingo-max). Secondary sources say it became free to all learners on 1 Jan 2026 — [search summary of copycatcafe/aitoolsatlas](https://copycatcafe.com/duolingo-max/) (not confirmed by an official source)

**Speak**
- AI Q&A: the screen shows "Say: …" or "Answer on your own," and a green checkmark marks correct answers. You can say unknown words in English and Speak transcribes them into the target language (this failed for Japanese) — [Lingtuitive](https://lingtuitive.com/blog/speak-review)
- A "Pocket AI Tutor" icon is available throughout the app and knows the current phrase on screen — [Lingtuitive](https://lingtuitive.com/blog/speak-review)
- Free Talk: a scenario (e.g. "At a Coffee Shop") of 3 to 5 min with an avatar and background, three optional tasks (e.g. "Order three tacos"), and "Create your own" scenarios. Premium Plus turns mistakes from chats into custom lessons. The AI sometimes lost track — [Lingtuitive](https://lingtuitive.com/blog/speak-review)

**Praktika**
- You pick from seven animated avatars per language, each with a distinct voice and personality. The avatar sits at the top of each chat and can be minimised to a floating box but not turned off. Each spoken line gets a small "Feedback" button that reveals corrections; it appears even when there's no error. Tapping any word shows a definition and lets you save it. A transcript is available afterwards. There is no end-of-lesson summary. If you hesitate, the tutor may interrupt. Facial expressions are sometimes uncanny and lip sync imperfect — [LanguaTalk](https://languatalk.com/blog/praktika-review/); [search summary](https://learn.kotoenglish.com/blog/praktika-ai-review/)
- One reviewer finds the avatar "cheesy" but says it reduces self-consciousness — [search summary of review](https://oxfordenglishglobal.com/blog/praktika-ai-review/)

**Loora**
- A video-call-style AI tutor interface — [Loora](https://www.loora.com/). Feedback timing splits users: some complain corrections appear only afterwards, others value instant feedback, and some say it responds before they finish sentences. Vocabulary is not auto-saved, and prompts can recycle — [Trustpilot](https://www.trustpilot.com/review/loora.com); [midoo review](https://www.midoo.ai/reviews/loora-review)

**Babbel Speak (open beta, Sep 2025)**
- A voice-led AI speaking trainer for beginners, reached via a "Speak" tab (iOS and Android). It covers EN to ES/DE/FR/IT and FR/DE to EN — [heise](https://www.heise.de/en/news/Language-learning-Babbel-relies-even-more-heavily-on-AI-10647158.html); [Bloomberg, 16 Sep 2025](https://www.bloomberg.com/news/videos/2025-09-16/babbel-announces-ai-powered-features-video)
- Calm animations to lower anxiety, visual cues show when to speak, and personalised feedback. Reportedly 28 everyday scenarios (single source) — [Silicon Canals](https://siliconcanals.com/ai-tool-of-the-week-babbel-speak/); [NewsBytes](https://www.newsbytesapp.com/news/science/babbels-new-ai-tool-helps-you-practice-speaking-without-the-stress/tldr)

**Busuu**
- "Conversations" (Oct 2024): AI-simulated two-way dialogues in everyday scenarios with real-time AI feedback, inside the Complete English and Spanish courses. Busuu's older social feature has native speakers correct your speaking and writing submissions — [Business Wire](https://businesswire.com/news/home/20241018047666/en/Busuu-Launches-New-AI-Conversation-Practice-Feature)

**ELSA**
- Role Play is scripted on the free plan. Premium unlocks free-flowing conversation with ELSA AI, plus an Interview Coach and Meeting Coach — [ELSA official](https://elsaspeak.com/en/news-events/elsa-speak-review)

**Langua**
- Written corrections with explanations, spoken corrections inside the AI's replies, and a post-conversation feedback report (per Langua's own blog). Independent reviewers call the post-conversation feedback "quite surface-level" — [Lingrow](https://lingrow.io/blog/langua-review); [Lingtuitive](https://lingtuitive.com/blog/langua-ai-tutor-review)

**Google**
- Translate practice: a listening mode where you tap the words you hear, and a speaking mode with hints, in AI-generated scenarios — [Google blog](https://blog.google/products-and-platforms/products/translate/language-learning-live-translate/)
- Search speaking practice: 3 to 5 min sessions. You answer a prompt by speaking with given "focus" vocabulary words and can tap any word for a contextual translation. It began as single-prompt practice in Oct 2023, became back-and-forth conversation in Apr 2024 (Search Labs; AR, CO, IN, ID, MX, VE), and Google calls it a complement to tutors — [TechCrunch](https://techcrunch.com/2023/10/19/google-takes-aim-at-duolingo-with-new-english-tutoring-tool); [9to5Google](https://9to5google.com/2024/04/29/google-search-english-speaking-practice/). Current status is unknown.

**Pimsleur**
- Audio-first 30-minute lessons. The AI Conversation Coach (Beta) is listed in the App Store for All Access Latin American Spanish learners — [Pimsleur App Store](https://apps.apple.com/app/id1405735469); [pimsleur.com](https://pimsleur.com/)

**Cambly**
- The core product is human 1-on-1 video tutoring. A 2026 roundup mentions AI feedback on speaking speed, vocabulary range and clarity — [HelloTalk blog](https://www.hellotalk.com/en/blog/best-english-speaking-apps-2026) (low-confidence secondary source)

### Inferences
- Effective call UIs share these traits: a character face, very short calls, voice-only input, clear turn-taking cues (tap-to-speak, visual "your turn" cues), escape hatches ("repeat," "slower," "I don't understand," skip), no interruption mid-call, and feedback deferred to the end. The most common user complaint is a missing or weak end-of-session summary (Praktika, Loora, Langua, Speak). That makes a clear post-call feedback card (a few prioritised fixes, replayable turns, a "try again" drill) an opportunity.
- Duolingo's hidden structure (opener, first question, free talk, closer, plus mid-call checks and a memory list) is a well-documented, replicable pattern for keeping LLM calls level-appropriate and bounded.
- Ways to reduce reading: voice-only calls, karaoke highlighting, an L1 fallback where you say the word in your own language, tap-to-translate only on demand, audio-only review modes (Speak Smart Review listening mode), and Pimsleur's purely audio format.

### Gaps
- Duolingo Video Call's current post-call feedback screen (beyond the transcript) is not described in official sources found.
- Babbel Speak's feedback UI and current status (still beta?) are unknown.
- No primary UI description was found for Busuu Conversations, Cambly AI features or Pimsleur's AI coach.
- The Duolingo Video Call whitepaper results could not be retrieved.

---

## 4. What interaction loops keep users practising, and what published data exists on retention or learning?

### Takeaway
Streaks, daily goals, leagues and leaderboards with promotion zones, XP, quests and celebrations are near-universal (Duolingo, Speak, ELSA). Duolingo is the only company with substantial published A/B data, almost all about streaks. Learning-efficacy evidence is mostly company-run (Duolingo efficacy studies, ELSA validation claims).

### Cited Findings

**Duolingo retention experiments (company-published)**
- Streak Wager (spend gems, double them if you keep a 7-day streak): statistically significant gains in D1, D7 and D14 retention, with D7 up 14% — [Duolingo blog, 10 May 2017](https://blog.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals)
- Weekend Amulet: learners offered it were 4% more likely to return a week later and 5% less likely to lose their streak. DAU drops 5 to 10% on weekends. Internal research found "learners who binge lessons are much more likely to quit than those who pace themselves" — [Duolingo blog, 2017](https://blog.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals)
- Separating the streak from the daily goal (so any lesson keeps the streak): +3.3% D14 retention, +1% daily active learners, +10.5% share of daily learners on a streak (relative changes). A later follow-up notes just over half of daily learners have a 7+ day streak, versus about a third a year earlier — [Duolingo blog "Improving the streak"](https://blog.duolingo.com/improving-the-streak)
- Secondary claims (not verified in primary sources): +0.38% DAU from doubling streak freezes, +1.7% 7-day retention from streak animations, "600+ streak experiments in four years" — [batlab substack](https://batlab.substack.com/p/the-billion-dollar-feature-how-duolingo); [lazyweb summary](https://lazyweb.com/research/duolingo-retention-experiments)

**Duolingo learning-efficacy claims (company-run)**
- After five sections (~half of B1), French and Spanish learners knew as much as university students with five semesters. English learners finishing A2 content scored above the expected A2 level (reading >560 vs 540 expected; listening ~540 vs 534). Beginners reached 90% accuracy on a short spoken and written conversation test after 4 to 6 weeks. In a Colombia study, Duolingo learners improved in all four skills while university English students showed no significant gains — [Duolingo blog, Sep 2024](https://blog.duolingo.com/results-duolingo-efficacy-studies)
- AI tools (2025): over 90% of learners using the AI conversation and grammar tools for a month felt prepared for real-life use, and over 60% reported using what they learned outside the app (self-report) — [Duolingo blog](https://blog.duolingo.com/results-duolingo-efficacy-studies)

**Other apps' loops and data**
- Speak: tiered leaderboards with a promotion zone and countdown, XP earned only from practice, and streaks — [Lingtuitive](https://lingtuitive.com/blog/speak-review)
- ELSA: daily goal (5 to 40 min), streaks, leaderboards, badges, and a daily "Today's Task." Vendor surveys report 90% clearer pronunciation, 68% improved fluency and 95% more confident, with no methodology — [ELSA](https://elsaspeak.com/en/news-events/elsa-speak-review)
- ELSA efficacy page: "93.88% agreement with expert human raters within ±1 CEFR band," with no sample, design or date. It also mentions internal studies showing "statistically significant improvements" without numbers — [ELSA efficacy](https://elsaspeak.com/en/efficacy). A vendor-authored SLaTE 2023 paper compared the ELSA score (0 to 100) against manual IELTS ratings on 50 mock IELTS exams from YouTube — [ISCA archive](https://www.isca-archive.org/slate_2023/anguera23_slate.html)
- Google Search practice: opt-in daily reminders — [TechCrunch](https://techcrunch.com/2023/10/19/google-takes-aim-at-duolingo-with-new-english-tutoring-tool). Translate practice: daily progress tracking — [Google blog](https://blog.google/products-and-platforms/products/translate/language-learning-live-translate/)
- Duolingo is adding an Undo button for accidentally skipped speaking exercises (Aug 2026) — [Android Authority](https://www.androidauthority.com/duolingo-undo-skip-speaking-button-3696590/)

### Inferences
- The best-evidenced retention lever is making the streak easy to keep (any single lesson counts, plus freezes and weekend protection) rather than demanding more. Duolingo's own data favours pacing over bingeing.
- For a speaking coach, "one short call or drill keeps your streak" fits this evidence. Explicit commitment devices (wager-style) showed the largest single effect (+14% D7).
- Learning-outcome evidence across the category is mostly vendor-run, so independent validation is a differentiator.

### Gaps
- No primary Duolingo data found on leagues, Video Call retention or speaking-specific outcomes, and the Video Call whitepaper could not be accessed.
- No published retention data was found for Speak, Praktika, Loora, BoldVoice or Babbel Speak.

---

## 5. Common criticisms (gamification over learning, shallow feedback, accuracy issues)

### Takeaway
Criticisms cluster into four groups: (1) speech recognition that is either too lenient (accepts wrong answers) or too harsh (low scores for fluent speakers); (2) thin or missing post-conversation feedback; (3) gamification and streak pressure that may measure habit rather than learning; (4) avatars and AI behaviour that feel uncanny, interrupt, drift off topic or plateau beyond intermediate.

### Cited Findings
- **Duolingo speaking is too lenient or unreliable:** a Reddit user says it passed them when they "failed the sentence completely," and an r/languagelearning poster calls the speaking exercises "laughable." Others report the mic auto-failing or not working outside Chrome — [r/languagelearning mirror](https://lr.in.psf.lt/r/languagelearning/comments/1fzqscw/is_duolingo_effective_an_analysis_of_an); [Vivaldi forum](https://forum.vivaldi.net/topic/13803/microphone-problems-in-duolingo?page=1); [Brave community](https://community.brave.com/t/duolingo-microphone-not-working/118532)
- **Users dislike Video Call pushes:** a Substack essay, "No, Duolingo, I don't want to video call Lily" — [The Language of Being](https://thelanguageofbeing.substack.com/p/no-duolinguo-i-dont-want-to-video)
- **Streaks are not learning:** commentators argue that correlations like "7-day streak learners return more" are confounded by motivation — [Marissa Harcourt Substack](https://marissaharcourt.substack.com/p/streaks-arent-learning). An audit criticises guilt-driven mechanics — [shahzebspeaks](https://www.shahzebspeaks.com/brand-psychology-audits/duolingo-psychology-audit-the-owl-the-streak-and-the-price-of-guilt/)
- **Explain My Answer can be wrong or vague:** AI explanations "sometimes get grammar wrong," and some responses are vague — [Highline student newspaper](https://thunderword.highline.edu/2024/11/07/duolingos-ai-revolution-making-language-learning-fun-and-accessible/); [aitoolsatlas](https://aitoolsatlas.ai/tools/duolingo-max/pros-cons)
- **Speak:** shallow feedback for advanced learners, a ceiling at intermediate, occasional failure to register attempts, Free Talk drift, no manual flashcards, and over-lenient recognition — [LanguaTalk](https://languatalk.com/blog/speak-app-review/); [Lingtuitive](https://lingtuitive.com/blog/speak-review)
- **ELSA:** misgrading correct speech, a noisy raw score, and limits as a substitute for a human coach — [Makeheadway](https://makeheadway.com/blog/elsa-speak-review/); [The Learning Standard](https://thelearningstandard.org/apps/elsa-speak); [Medium](https://medium.com/@emmamillerw1990/elsa-speak-review-can-it-perfect-your-pronunciation-8c737d8ffdd1)
- **Praktika:** the avatar can't be disabled, uncanny expressions, an easy-to-miss feedback button, no end summary, no spaced repetition, the AI steering back to the script, too forgiving of grammar, and interruptions on hesitation — [LanguaTalk](https://languatalk.com/blog/praktika-review/)
- **Loora:** low pronunciation scores for fluent speakers, responding before the user finishes, recycled prompts, and less useful above B2 — [Common Sense Media](https://www.commonsensemedia.org/ai-ratings/loora); [Trustpilot](https://www.trustpilot.com/review/loora.com); [midoo](https://www.midoo.ai/reviews/loora-review)
- **Langua:** expensive, light structure beyond beginner, surface-level post-conversation feedback, and admittedly unreliable Korean formality feedback — [Lingrow](https://lingrow.io/blog/langua-review)
- **Talkpal:** word-level-only scoring, and billing complaints after cancellation — [SpeakShark](https://speakshark.com/blog/talkpal-review-2026); [Trustpilot](https://ca.trustpilot.com/review/talkpal.ai?page=10)
- **BoldVoice:** not live coaching, pronunciation only (no conversation depth), and an aggressive paywall after a short trial — [practiceme](https://practiceme.app/vs/boldvoice); [Google Play](https://play.google.com/store/apps/details?id=com.wellocution.androidapp&hl=en_US)
- **Pimsleur Voice Coach:** a score that is not precise enough to correct a specific sound — [Makeheadway](https://makeheadway.com/blog/pimsleur-review/)
- **Say It:** mostly British content, and good for single words but not fluency — [Medium](https://medium.com/@emmamillerw1990/say-it-app-review-does-it-meet-your-english-learning-needs-afe54b94af26)

### Inferences
- Recognition calibration is a two-sided trust problem: too lenient feels pointless, too harsh feels unfair. Showing what the system heard (a transcript) next to the target, and grading on intelligibility rather than native-likeness (Google's "understandable to a partner" semantic feedback, Duolingo's "being understood over perfect grammar"), is a defensible middle ground.
- The most repeated gap across AI-conversation apps is actionable post-session feedback that feeds back into practice. Speak Premium Plus (mistakes become custom lessons) and Duolingo Roleplay (accuracy and complexity plus tips) are the clearest examples of closing that loop.
- Avatars help lower anxiety for some users and distract others, so an audio-only option is frequently requested.

### Gaps
- Few large-sample user studies exist; sentiment is drawn from reviews, Trustpilot and Reddit anecdotes.
- No reliable independent accuracy benchmarks exist for any app's pronunciation scorer.
