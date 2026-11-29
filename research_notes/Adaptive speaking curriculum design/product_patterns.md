# How learning products build personalised curricula and let users choose focus areas (2025–2026)

Scope note: about 16 searches. Most sources are vendor blogs, help centres, App Store listings and a few third-party reviews. The peer-reviewed sources are Settles & Meeder 2016 and, in part, IEEE Spectrum's reporting on Birdbrain. Vendor outcome numbers are flagged as unverified.

## 1. Duolingo: diagnosis → plan → re-plan (Birdbrain, Session Generator, HLR, Path, Max/Video Call)

### Takeaway
Duolingo separates two jobs. A model predicts how likely the learner is to get each candidate exercise right (Birdbrain), and a session generator uses those predictions to choose and order the exercises inside a lesson. The *order of units* stays a fixed, linear Path that everyone follows. So personalisation happens inside each step, not in which steps exist. Spaced-repetition modelling (half-life regression) produced a measured engagement gain. Mistakes come back through practice sessions and spaced review rather than by reshaping the path.

### Cited Findings
- Session Generator builds lessons from a large pool of possible exercises. Birdbrain adds a difficulty prediction that picks exercises at the right level for each learner. Duolingo reported that more than 20% of lessons were personalised this way — [Duolingo blog: Introducing Birdbrain](https://blog.duolingo.com/learning-how-to-help-you-learn-introducing-birdbrain)
- Division of labour: Birdbrain returns a probability for each candidate challenge, and Session Generator "picks which challenges go in the lesson and sequences them". An earlier interview gave personalised-lesson coverage as 12%, so the coverage figure changed over time — [VentureBeat](https://venturebeat.com/ai/how-duolingo-uses-ai-in-every-part-of-its-app)
- Birdbrain first ran in "shadow mode": its predictions were logged for analysis but not yet used by Session Generator. This is a safe way to roll out an adaptive model — [IEEE Spectrum](https://spectrum.ieee.org/duolingo)
- Half-life regression (HLR) cut recall-prediction error by more than 45% compared with baselines. In an operational user study it "improve[d] Duolingo daily student engagement by 12%" — [Settles & Meeder, ACL 2016](https://preview.aclanthology.org/landing_page/P16-1174)
- Duolingo compared algorithms through hidden A/B tests. HLR's error rate was about half that of the Leitner system used in Duolingo's first version — [Duolingo blog: How we learn how you learn](https://blog.duolingo.com/how-we-learn-how-you-learn)
- The 2022 Path redesign replaced the skill tree with a single linear path and removed the choice of which lesson to take next. Stories became gated behind points on the path — [NBC News](https://www.nbcnews.com/tech/tech-news/duolingos-update-redesign-luis-von-ahn-interview-rcna44655)
- Duolingo's stated reason: "We often heard from learners that they're not sure whether they're using Duolingo in the 'correct' or 'best' way." The company says the lesson order follows spaced repetition — [NBC News](https://www.nbcnews.com/tech/tech-news/duolingos-update-redesign-luis-von-ahn-interview-rcna44655)
- The backlash was loud: petitions to restore the non-linear tree, and complaints that losing crowns reduced the motivation to practise specific skills — [change.org petition](https://www.change.org/p/no-you-are-not-an-apple-reinstate-the-non-linear-learning-path-on-duolingo); [PiunikaWeb](https://piunikaweb.com/2022/10/13/duolingo-app-update-with-path-ui-faces-backlash-from-users/)
- A critic's argument: "for experienced learners, lesson choice isn't a 'nice-to-have,' it's how you steer practice toward weak spots" — [Medium: Duo's Cage](https://medium.com/design-bootcamp/duos-cage-part-i-80ec44f4ab45)
- In 2026, course updates moved some users' positions on the path and left learners "stranded" — [Android Authority](https://androidauthority.com/duolingo-course-upgrade-complaints-3685447); [poll results](https://www.androidauthority.com/duolingo-course-updates-poll-results-3690803/)
- Practice is built into the path. The Practice Hub, where personalised review lives, is a Super (paid) feature. Free users get a practice session through the hearts button — [new home screen design (Duolingo blog)](https://blog.duolingo.com/new-duolingo-home-screen-design/)
- Video Call (Max): Lily "will remember what you discussed the next time you call". Her memory covers topics and interests, not errors. There is no feedback during the call. Constructive feedback and a transcript follow afterwards — [Duolingo blog: Video Call](https://blog.duolingo.com/video-call); [Duolingo blog: AI and Video Call](https://blog.duolingo.com/ai-and-video-call)
- The January 2025 expansion added more languages, and Lily now "will call you occasionally to encourage regular practice" — [Nasdaq press release](https://www.nasdaq.com/press-release/duolingo-launches-ai-powered-video-call-android-2025-01-16)

### Inferences
- For Talk: keep a stable, readable path of goals and units, and personalise the exercises inside each step from diagnosed weaknesses. This gives users the "am I doing it right?" reassurance without making the path feel random.
- Duolingo's backlash suggests that removing all user steering upsets advanced or motivated learners. An optional focus picker is the remedy, and Talk's brief already calls for one.
- Shadow mode is a cheap way to validate a new re-planning model on real recordings before it changes what users see.
- Feedback after the conversation rather than during it (Video Call) fits Talk's meeting capture: don't interrupt, summarise afterwards.

### Gaps
- No primary Duolingo source on exactly how mistakes are stored and re-surfaced in "Personalized practice". I did not verify the current Practice Hub contents for 2025–26 (reports disagree on where it sits in the app).
- No public outcome data on the Path redesign beyond Duolingo's stated rationale. Session-Generator latency claims (750ms→14ms) come only from a Substack post and are unverified.

## 2. Language and speaking apps: ELSA, Speak, BoldVoice, Praktika, Busuu (plus Babbel, Cambly, Memrise, Loora)

### Takeaway
The common pattern is a short diagnostic, often a read-aloud assessment, plus a goal or level questionnaire. These produce a plan that targets specific weak skills or sounds. The plan is then refreshed from ongoing recordings or mistakes. Goal choice usually happens at onboarding and can be edited later from a plan banner. Reviewers' main complaints: content runs out and repeats, mistake-based review is thin or doesn't build up over time, and onboarding is long.

### Cited Findings
- **ELSA**: the initial assessment covers pronunciation, fluency and intonation, but not listening or word stress. A customised lesson plan is created from the results — [ELSA blog: Where to start](https://blog.elsaspeak.com/en/where-to-start)
- ELSA claims it "constantly reassesses your English to customize daily learning plans". Users select learning goals at sign-up — [ELSA FAQ: generate your learning path](https://elsaspeak.com/en/faqs/generate-your-learning-path); [ELSA](https://elsaspeak.com/)
- Conflict: one ELSA FAQ says "we do not have an assessment test… we have a self-declaration process for selecting your level". The flow may vary by version or region — [ELSA FAQ: assessment test](https://elsaspeak.com/faqs/assessment-test)
- ELSA's vendor claim: AI scoring agrees with expert raters 93.88% of the time within ±1 CEFR band. ELSA also has an "ELSA Score" visualisation of proficiency — [ELSA efficacy](https://elsaspeak.com/en/efficacy); [Medium: ELSA Score](https://medium.com/@elsaspeak/discover-your-elsa-score-an-ai-powered-visualization-of-your-english-speaking-proficiency-in-369f46dba6bc)
- **Speak**: "Smart review" builds lesson sets around your most frequent mistakes. "Made for You" lessons and custom review from mistakes are Premium Plus features — [Speak](https://www.speak.com/); [Languatalk review](https://languatalk.com/blog/speak-app-review/)
- A critical review: mistake-based lessons are "just more Speaking Drills", with "no cumulative tracking of recurring mistakes" and little variety in review. Smart review only unlocks after a Free Talk session — [Languatalk review](https://languatalk.com/blog/speak-app-review/)
- Speak's 2026 AI Tutor Call (Premium Plus) is "designed to watch out for frequently recurring mistakes" — [Android Authority](https://androidauthority.com/speak-ai-tutor-call-3725246)
- **BoldVoice**: onboarding asks for your native language and runs a speech assessment, then builds "a personalized training plan that targets the specific sounds you struggle with". After each exercise you get instant scores per sound, with tips — [BoldVoice FAQ](https://boldvoice.com/faq)
- BoldVoice's plan prioritises the parts of American pronunciation that are hard for speakers of your first language. SpeechScan, a free accent assessment, refines the plan — [App Store](https://apps.apple.com/us/app/wellocution/id1567841142)
- BoldVoice complaints from reviews: lessons "ended after 2 months at most, the app now just cycles through them", and onboarding asks a lot of questions before login — [App Store](https://apps.apple.com/ca/app/id1567841142)
- **Praktika**: onboarding (level, goals, preferences, minutes per day) generates a study plan. Example goals: career, travel, job interview. Users change goals through the study-plan banner at the top of the Lessons tab — [Praktika help: learning process](https://intercom.help/praktika-ai/en/articles/10707916-learning-process); [Praktika blog](https://praktika.ai/blog/learning-english-with-an-ai-tutor-how-it-works)
- Praktika uses a separate agent that "continuously adapts the learning plan" to the learner's desired outcome — [OpenAI customer story](https://openai.com/index/praktika)
- Praktika criticism (one reviewer): switching goals partway through can reset progress, and onboarding runs to more than 30 screens — [Skywork review](https://skywork.ai/skypage/en/Praktika-AI-An-In-Depth-2025-Review-for-the-AI-Curious-Learner/1976119164671815680)
- **Busuu** Study Plan (Premium): choose a target level, study days, time, reminders and 5–30 minutes a day (10 recommended). You get an estimated completion date and progress tracking. Only one plan is allowed per account, and a new plan deletes the old one. Goal options depend on the course levels available — [Busuu help](https://help.busuu.com/hc/en-us/articles/16097312171153-What-s-a-Study-Plan-How-do-I-make-one); [Busuu blog](https://blog.busuu.com/new-feature-study-plan-achieve-language-learning-goals/)

### Inferences
- Talk already has richer diagnosis than these apps: real meetings and per-phoneme scores. BoldVoice's "plan targets the sounds you struggle with" is the closest analogue for the pronunciation track. Adding first-language priors could help seed it before enough data exists.
- Busuu's "goal + minutes/day → estimated date" is a simple, motivating frame. Talk could show "at ~10 min/day you'll reach B2 fluency markers by <date>". Treat that estimate as a heuristic, not a promise.
- Avoid the reviewed failures: let a focus change re-weight the plan *without* wiping progress (Praktika complaint), track recurring mistakes cumulatively and show them (Speak complaint), and generate fresh content so the path never visibly loops (BoldVoice complaint). Talk's LLM-generated drills from the user's own recordings directly address the "content runs out" problem.

### Gaps
- I did not research Babbel (placement, Everyday Conversations), Cambly, Memrise or Loora. No sources were collected on them.
- No independent outcome or retention data for ELSA, Speak, BoldVoice or Praktika personalisation. All claims are from vendors.

## 3. Public-speaking and communication coaches: Yoodli, Poised, Orai, Speeko, Microsoft Speaker Coach, Gong

### Takeaway
These tools mostly analyse a session and report a fixed set of delivery metrics: pace, fillers, pitch/monotone, conciseness, inclusiveness. Few offer a real long-term curriculum. Where they do (Orai, Speeko), lessons are recommended from measured weaknesses. Sales call-coaching tools (Gong) avoid automated "fix everything" coaching. Instead, a manager picks a small number of behaviours on a scorecard, AI surfaces the relevant moments, and coaching follows a weekly cadence with human review.

### Cited Findings
- **Yoodli** gives private, real-time nudges in live calls (calendar-connected) and post-meeting analytics on pacing, fillers, clarity, content and delivery. Users can tailor speaking goals and focus areas (for sales: openers, closes, objection handling) — [Yoodli: online meetings](https://yoodli.ai/use-cases/online-meetings); [aitoolsbakery review](https://aitoolsbakery.com/blog/yoodli-review/)
- Yoodli for managers: review AI highlights and "automatically summarize strengths and growth areas" — [Yoodli blog: sales teams](https://yoodli.ai/blog/why-top-sales-teams-are-using-data-driven-conversation-insights)
- **Microsoft Speaker Coach** reports on pace, pitch/monotone, filler words, speech refinements, originality, repetitive language (web) and inclusiveness. It recommends 100–165 wpm while noting that people differ. The report disappears when closed unless you screenshot it, so there is no long-term plan — [Microsoft support: Rehearse with Speaker Coach](https://support.microsoft.com/en-us/office/rehearse-your-slide-show-with-speaker-coach-cd7fc941-5c3b-498c-a225-83ef3f64f07b); [Suggestions from Speaker Coach](https://support.microsoft.com/en-us/powerpoint/suggestions-from-speaker-coach)
- Microsoft education adds "Speaker Progress" for students, which tracks progress across rehearsals — [Microsoft support: Speaker Progress](https://support.microsoft.com/en-us/education/learning-accelerators/getting-started-with-speaker-progress-for-students)
- **Speeko** "intelligently recommends tailored lessons and exercises" and matches users to exercises, courses and vocal warm-ups based on speaking style. It gives feedback on pace, fillers, conciseness and enunciation — [App Store: Speeko](https://apps.apple.com/us/app/-/id1071468459)
- **Orai** tracks confidence, clarity, pace, voice and fillers. Its lessons cover storytelling, warmth, introductions and conciseness, with tailored suggestions — [App Store: Orai](https://apps.apple.com/us/app/-/id1203178170); [Yoodli: Orai vs Speeko](https://yoodli.ai/blog/orai-vs-speeko-what-to-know)
- **Poised** gives real-time and post-meeting feedback on virtual meetings. Its curriculum element is thin ("personalized lesson plans from Poised-approved experts") — [AppSumo: Poised](https://appsumo.com/products/poised)
- **Gong**: scorecard questions are answered mostly from the transcript. AI Spotlight surfaces coachable moments. "Initiatives" track adoption of specific behaviours across calls. Gong recommends starting with one call per direct report per week and checking the coaching inbox weekly — [Gong help: scoring](https://help.gong.io/docs/gong-ai-for-scoring.md); [Gong help: intro to coaching](https://help.gong.io/docs/intro-to-coaching); [Gong help: scorecards](https://help.gong.io/docs/all-about-scorecards.md)
- Gong positions coaching as: find winning behaviours, uncover skill gaps, build targeted enablement around the gaps — [Gong blog](https://www.gong.io/blog/improve-sales-coaching-rep-readiness)
- GitLab's handbook workflow: Gong AI pre-scores calls, then managers review and adjust the scores — [GitLab handbook](https://handbook.gitlab.com/handbook/solutions-architects/sa-manager/gong-scorecards)

### Inferences
- Talk's meeting-content signals ("did you answer the question", clarity of explanations) resemble Gong scorecard questions. Treating a chosen focus area as a small scorecard of 2–3 transcript-checkable questions, tracked across meetings, would make "more structured speech" measurable.
- The weekly cadence and the "one behaviour at a time" focus suggest that re-planning weekly (and re-scoring per recording) is a sensible rhythm.
- Microsoft Speaker Coach's lack of history is a gap Talk fills by design. Showing trends across recordings is a differentiator.

### Gaps
- No official Yoodli documentation on "coaching plans" or a long-term curriculum was found. I don't know if Yoodli builds multi-week plans.
- Chorus (ZoomInfo) was not researched.

## 4. Beyond language: Khan Academy mastery, fitness adaptive plans (Fitbod, Freeletics)

### Takeaway
Khan Academy uses explicit per-skill mastery levels that move up *and down*, with mixed tests (unit tests, course challenges) that can promote many skills at once. Fitness apps regenerate the next session from goals, measured performance, recovery state and quick post-session feedback, often daily. Both show progress per component (skill or muscle group) rolled up into one overall score.

### Cited Findings
- **Khan Academy**: four levels (Attempted, Familiar, Proficient, Mastered). Familiar takes 70–85% on an exercise. Proficient and Mastered require all of a skill's questions correct, and Mastered can only be reached on a Unit Test or Course Challenge. A Mastered skill drops to Proficient on 70–99% and to Familiar below 70% — [Khan help: mastery levels](https://support.khanacademy.org/hc/en-us/articles/115002552631); [Khan help (alt)](https://support.khanacademy.org/hc/tr/articles/5548760867853)
- Mastery % is the share of skills at Proficient or above, for example 5 of 20 skills = 25%. The Course Challenge no longer counts as a separate 20% — [Khan help: mastery percentage](https://support.khanacademy.org/hc/en-us/articles/48411237993357-How-is-my-mastery-percentage-calculated)
- Khan uses "skills to proficient" as its learning-outcome metric — [Khan Academy blog](https://blog.khanacademy.org/?p=13201)
- **Fitbod** scores and ranks all 800+ exercises each time it builds a workout. Inputs are goal, history, estimated strength, per-muscle recovery % (0–100) and equipment. External activity (Apple Health) updates recovery — [Fitbod blog: algorithm](https://fitbod.me/blog/fitbod-algorithm); [Fitbod blog: personalisation](https://fitbod.me/blog/how-fitbod-personalizes-your-workout-plan-using-smart-training-algorithms/)
- Fitbod shows a per-muscle "mStrength" plus an overall strength score. Flat or declining metrics prompt recovery or programming changes — [Fitbod blog: tracking](https://fitbod.me/blog/tracking-volume-intensity-and-recovery-with-fitbod/)
- Fitbod's outcome claims conflict with each other: +10.7% strength in 8 weeks in one post, and "~27% faster" 1RM gains vs manual plans in another. Both are unverified vendor numbers — [Fitbod blog](https://fitbod.me/blog/how-fitbods-ai-knows-exactly-when-you-should-lift-heavier-and-when-to-recover/); [Fitbod blog 2026](https://fitbod.me/blog/whats-the-best-app-for-building-muscle-in-2026-why-fitbod-tops-the-list/)
- **Freeletics** generates sessions daily rather than weekly so it can respond faster. It uses post-session feedback (rated intensity, per-exercise ratings, times, technique, limitations) for the next session, and claims 90% accuracy after week one (vendor) — [Freeletics blog: coach feedback](https://www.freeletics.com/en/blog/posts/coach-feedback/); [Freeletics blog: how Coach gets you](https://www.freeletics.com/en/blog/posts/how-freeletics-coach-gets-you/); [Freeletics help: reset Coach](https://help.freeletics.com/hc/en-us/articles/360011919479-Can-I-reset-my-Training-Coach)
- Freeletics failure mode: after a break, the Coach overshot (a user got 75 reps after two weeks off). Users on the forum also raised concerns about lack of personalisation — [Freeletics forum: long break](https://forum.freeletics.com/t/when-you-haven%E2%80%99t-trained-for-a-really-long-time-freeletics-is-off/9086); [Freeletics forum: personalisation](https://forum.freeletics.com/t/concern-regarding-lack-of-personalization/14825)

### Inferences
- A per-area level (e.g. Familiar / Proficient / Mastered for "th sound", "filler control", "answer-first structure") that can go down again when a real meeting shows regression maps well onto Talk. Real meetings act as Talk's "unit test", while practice only gets you to the middle levels.
- Like Fitbod's per-muscle recovery, each weakness area could carry a "recency/strength" value that decays. The planner then ranks candidate drills by expected benefit, and each recording updates the values.
- A one-tap "too easy / right / too hard" after a drill (the Freeletics pattern) is cheap and improves re-planning. Handle long gaps by easing back in.

### Gaps
- Brilliant, Duolingo Math, Noom, Whoop and Strava coaching were not researched within the tool budget.

## 5. UX patterns, what works and what fails

### Takeaway
Recurring patterns: a short goal or level picker at onboarding (often with minutes per day), a plan banner where goals can be edited later, a linear path of completed and upcoming steps, a skill or score breakdown, and review built from the user's mistakes. Recurring failures: rigid paths that remove steering, content that repeats or runs out, mistake review that doesn't build up over time, goal changes that wipe progress, long onboarding, and over-aggressive plans after breaks. Hard public outcome data is scarce. The best-evidenced number is HLR's +12% daily engagement.

### Cited Findings
- Goal and time pickers at onboarding: Busuu (level, days, 5–30 min/day, estimated completion date) — [Busuu help](https://help.busuu.com/hc/en-us/articles/16097312171153-What-s-a-Study-Plan-How-do-I-make-one); Praktika (level, goals, minutes per day; edit later via the plan banner) — [Praktika help](https://intercom.help/praktika-ai/en/articles/10707916-learning-process); ELSA (goal selection) — [ELSA FAQ](https://elsaspeak.com/en/faqs/generate-your-learning-path)
- Re-plan frequency: Freeletics regenerates daily after each session — [Freeletics blog](https://www.freeletics.com/en/blog/posts/coach-feedback/); Fitbod re-ranks at every workout — [Fitbod blog](https://fitbod.me/blog/fitbod-algorithm); ELSA claims "daily learning plans" with constant reassessment — [ELSA FAQ](https://elsaspeak.com/en/faqs/generate-your-learning-path); Gong coaches on a weekly cadence — [Gong help](https://help.gong.io/docs/intro-to-coaching)
- A single linear path reduces confusion ("not sure whether they're using Duolingo in the 'correct' way") but frustrates people who want to target weak spots — [NBC News](https://www.nbcnews.com/tech/tech-news/duolingos-update-redesign-luis-von-ahn-interview-rcna44655); [Medium: Duo's Cage](https://medium.com/design-bootcamp/duos-cage-part-i-80ec44f4ab45)
- Complaints that the path feels repetitive, generic or not adaptive: BoldVoice "cycles through" lessons — [App Store](https://apps.apple.com/ca/app/id1567841142); Speak review lacks variety and cumulative tracking — [Languatalk](https://languatalk.com/blog/speak-app-review/); Freeletics "lack of personalization" thread — [forum](https://forum.freeletics.com/t/concern-regarding-lack-of-personalization/14825)
- Outcome data: HLR spaced-repetition personalisation raised daily engagement by 12% in an operational study — [Settles & Meeder 2016](https://preview.aclanthology.org/landing_page/P16-1174). The other outcome numbers found (ELSA 93.88% rater agreement, Fitbod +10.7%/27%, Freeletics 90% accuracy) are vendor-reported and unverified — sources above.

### Inferences
- Suggested shape for Talk, based on the patterns above:
  - A default path generated from the diagnosis, showing the top three weaknesses with evidence from the user's own recordings.
  - An optional focus chip ("Grammar", "Structured speech") that re-weights upcoming steps but keeps completed progress and the overall level.
  - Re-plan after each recording at the exercise level (inside steps), and weekly at the step level, so the visible path doesn't jump around after every call.
- Prevent overwhelm by limiting active focus areas to about three (Gong: a few behaviours at a time; the "top 3" framing) and parking the rest as "later".
- Show completed steps with the evidence that unlocked them (e.g. "fillers down from 9/min to 4/min in Tuesday's meeting"). This shows the path is adaptive, which is what reviewers say generic paths lack.

### Gaps
- I found no public A/B data on goal pickers or user-chosen focus vs an algorithmic default path, and no retention data for Duolingo's Path redesign.
- No sources were collected on "top 3 areas" presentation in specific products. That recommendation is inference.
- App-store review sentiment was sampled only anecdotally (a few reviews per app), not systematically.
