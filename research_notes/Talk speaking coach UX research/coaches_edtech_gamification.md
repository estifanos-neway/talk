# Speaking coaches, interactive learning platforms and gamification evidence: UI/UX teardown

Research date: 2026-11-20. Scope: adults and professionals. Source quality varies a lot: Microsoft and Gong help docs and the peer-reviewed meta-analyses are primary sources. Most of the Yoodli, Orai, Speeko, Read.ai, VirtualSpeech and Ummo detail comes from vendor blogs or third-party comparison sites, often written by competitors, and is marked as such. The researcher ran about 21 search and fetch calls. Several pages could not be fetched (a 404 on a Microsoft URL, a Springer login wall, a 403 on Europe PMC), so some detail is missing and is listed under Gaps.

## Q1. How do speaking and meeting coaches show pace, filler words, pauses, eye contact, talk time, pitch and progress, and how do they turn recordings into coaching?

### Takeaway
The category has settled on a common pattern. There are two layers:
- **Live nudges:** short, glanceable cues during practice or a meeting (pace, filler words, reading the slides).
- **Post-session "report card":** feedback grouped by category (Delivery, Word choice, Eye contact). Each metric is a number checked against a recommended range (for example 100–165 wpm, talk ratio of 65% or less, longest monologue of 2m30s or less), shown with good / needs-work colours, and split into "what went well" and "what could have gone better."

Meeting tools (Teams, Read.ai, Gong, Zoom) add per-participant talk time and conversation-dynamics metrics (monologue length, interactivity, patience), and keep reports private to the speaker.

### Cited Findings

**Microsoft Speaker Coach (PowerPoint)**
- Rehearsal opens full screen, like Slide Show. Windows shows a "Listening..." prompt, and live guidance appears only if the "Show real-time feedback" checkbox is ticked. On the web, guidance appears in a side panel. On iOS the prompt reads "Start talking and we'll show feedback here." — [Microsoft Support: Rehearse with Speaker Coach](https://support.microsoft.com/en-us/office/rehearse-your-slide-show-with-speaker-coach-cd7fc941-5c3b-498c-a225-83ef3f64f07b)
- Live guidance covers pacing, inclusive language, profanity, filler words and reading slide text aloud. Coach also flags overly wordy phrasing and culturally sensitive terms, and suggests replacements. — [Microsoft Support](https://support.microsoft.com/en-us/office/rehearse-your-slide-show-with-speaker-coach-cd7fc941-5c3b-498c-a225-83ef3f64f07b)
- The post-rehearsal "report card" appears after you exit full screen.
  - Desktop sections: Pace, Monotone, Filler words, Speech refinement, Originality (reading slides), Inclusiveness.
  - Mobile adds Pitch and Repetitive language.
  - Each section has a "Learn more" link, and the report has a "Rehearse Again" button.
  - The report disappears when closed, and Microsoft tells users to take a screenshot to keep it. In effect there is no history or progress view in PowerPoint. — [Microsoft Support](https://support.microsoft.com/en-us/office/rehearse-your-slide-show-with-speaker-coach-cd7fc941-5c3b-498c-a225-83ef3f64f07b)
- The recommended pace is 100–165 words per minute, "based on field study and past academic research." Live pace is calculated over the most recent few seconds of speech, not as a session average. — [Microsoft Support: Suggestions from Speaker Coach](https://support.microsoft.com/en-us/powerpoint/suggestions-from-speaker-coach); same range in [Microsoft Learn: Speaker Progress](https://learn.microsoft.com/en-us/training/modules/develop-confident-presenters-speaker-progress/navigate-speaker-progress-dynamic-presentations)
- Pronunciation feedback is US English only. Microsoft's page contradicts itself: it calls mobile pronunciation "coming soon" in one place and available in the FAQ. — [Microsoft Support](https://support.microsoft.com/en-us/office/rehearse-your-slide-show-with-speaker-coach-cd7fc941-5c3b-498c-a225-83ef3f64f07b)
- Microsoft notes that body-language critiques assume a stationary, seated speaker giving a visual presentation. — [Microsoft Learn](https://learn.microsoft.com/en-us/training/modules/develop-confident-presenters-speaker-progress/navigate-speaker-progress-dynamic-presentations)

**Microsoft Teams Speaker Coach**
- You turn it on from the meeting's "..." menu with "Turn On Speaker Coach." It works only in scheduled meetings, not "Meet now" or channel meetings.
- The report opens from a post-meeting notification or from the Activity tab.
- A past report has a toggle: "Automatically start Speaker Coach in meetings." — [UT Dallas KB](https://atlas.utdallas.edu/TDClient/30/Portal/KB/ArticleDet?ID=882); [Cornell IT](https://it.cornell.edu/teams/speaker-coach-helps-you-improve-your-presentations)
- The report covers total speaking time, pace, filler words, repetitive language and inclusive language.
- It is private to the user and cannot be shared. Cornell: "viewable only by you." — [Cornell IT](https://it.cornell.edu/teams/speaker-coach-helps-you-improve-your-presentations); [UT Dallas KB](https://atlas.utdallas.edu/TDClient/30/Portal/KB/ArticleDet?ID=882)
- For education there is a separate "Speaker Progress" tool that tracks results across practice sessions. — [Microsoft Support: Speaker Progress for educators](https://support.microsoft.com/en-us/education/learning-accelerators/getting-started-with-speaker-progress-for-educators)

**Yoodli** (from Yoodli's own blog plus aggregators)
- The report is framed as two groups: "What could have gone better?" and "What went well?"
- Eye contact is a percentage: Jobs at 29%, compared with Obama at 72% in another report.
- Delivery is described in words ("relaxed, a bit faster than average"; "varied pacing and effective pauses").
- The Word choice section includes:
  - repetition flags
  - a filler-word count ("uh" ×3)
  - a non-inclusiveness score with profanity flags
  - top keywords (themes)
  - weak words, given as a count (41), a share of the speech (about 2%) and the most common one ("so")
  — [Yoodli blog: Steve Jobs speech analysis](https://yoodli.ai/blog/using-ai-for-an-analysis-of-steve-jobs-commencement-speech)
- Aggregators list six dimensions: filler words, pacing (wpm against ideal ranges), eye contact (% of time looking at the camera), vocabulary diversity, talk-to-listen ratio and conciseness. They also describe a progress dashboard that tracks filler-word reduction and pacing across sessions. — [Stork.ai listing](https://www.stork.ai/en/yoodli); [Leadr review](https://leadr.co/?p=52594)
- Yoodli also produces an analytics report after each roleplay or meeting. — [Stork.ai](https://www.stork.ai/en/yoodli)

**Orai, Speeko, Poised, VirtualSpeech, Ummo** (mostly comparison blogs, often written by competitors)
- **Orai** is a rehearsal tool, not a live coach. Each session is scored on filler words, pace, clarity, energy, confidence and conciseness, with a transcript and playback. It is rated 4.6 from about 3.7k US App Store ratings. — [Orai blog (vendor)](https://orai.com/blog/best-ai-speech-coach-apps/); [Apple App Store](https://apps.apple.com/us/app/orai-improve-public-speaking/id1203178170?l=vi); [The Orator App comparison](https://theoratorapp.com/blog/speeko-vs-orai/)
- **Speeko** focuses on guided lessons and daily exercises. It scores six measures: pace, eloquence, intonation, sentiment, talk time and word choice. — [The Orator App comparison](https://theoratorapp.com/blog/speeko-vs-orai/)
- **Poised** ran in the background of video calls with real-time nudges on filler words, pace, energy and share of speaking time. A 2026 guide reports it has shut down, but other listings still describe it as active. Status is unverified. — [EasyGrader: Poised AI shutdown](https://www.easygrader.net/blog/poised-ai)
- **VirtualSpeech** offers VR rehearsal with simulated audiences and voice analysis of pace, pitch and volume. Duarte's review criticises the feedback as generic: delivery content about eye contact and pausing rather than personalised tips. — [Duarte review of AI platforms](https://www.duarte.com/blog/review-of-public-speaking-ai-platforms/); [VirtualSpeech](https://virtualspeech.com/learn/public-speaking-apps)
- **Ummo** tracks user-chosen filler words and phrases ("umm," "uhh," "like," "you know") plus pace and clarity. One comparison says it has no real-time mode. — [Duarte review](https://www.duarte.com/blog/review-of-public-speaking-ai-platforms/); [Echopitch comparison](https://echopitch.io/best-public-speaking-app)

**Meeting intelligence: Read.ai, Otter, Zoom, Gong**
- **Read.ai**'s Meeting Report includes per-participant Speaker Coach metrics: talk time, sentiment (positive / neutral / negative) and engagement. A Speaker Coach scorecard tracks clarity, inclusion and impact across meetings. — [Read.ai: AI meeting coach](https://www.read.ai/articles/ai-meeting-coach); [Read.ai meeting tools](https://www.read.ai/meeting-tools)
- Reviewers say Read.ai's talk time and question rate are mechanically accurate. Sentiment and engagement, by contrast, are inferences from voice tone, response timing and video signals. — [HireKai review](https://hirekai.ai/blog/read-ai-review); [Unite.ai review](https://www.unite.ai/read-ai-review/)
- A third-party table lists **Otter** with talk-ratio analytics but no sentiment or engagement score. This is unverified against Otter's own docs. — [Fritz.ai review](https://fritz.ai/read-ai-review/)
- **Zoom Revenue Accelerator** (conversation intelligence) gives seller guidance with highlights, talk-listen ratio, filler words, call review and next-step reminders. — [Zoom conversation intelligence](https://www.zoom.com/en/products/conversation-intelligence/); [Zoom blog](https://www.zoom.com/en/blog/master-the-art-of-selling/)
- **Gong** publishes clear metric definitions with recommended ranges:
  - Talk ratio: 65% or less.
  - Longest monologue: 2m30s or less.
  - Longest customer story: 1–2 minutes.
  - Interactivity: 0–10 score of speaker switches, averaged over 5-minute blocks, with short "yes/right" interjections excluded. Target is 5 or more.
  - Patience: median pause before the rep speaks after the customer stops. Target is 0.6–1.0 s.
  - Green and yellow indicators show whether each stat is in range. — [Gong Help: Coaching for AEs](https://help.gong.io/docs/coaching-for-account-executives); [Gong Help: Analyze team performance](https://help.gong.io/docs/analyze-team-performance)
- Fullcast documents a separate metric definition for Gong "Longest Monologue." — [Fullcast docs](https://support.fullcast.com/performance/docs/gong-longest-monologue)

### Inferences
- The common grammar of a report card is a metric tile with a value, a target band and a status colour, grouped into Delivery, Language and Presence, plus a strengths and improvements split. Gong's explicit ranges and status colours are the clearest, most defensible model. Microsoft's 100–165 wpm band is a citable default for pace.
- Live pace that uses a rolling window of a few seconds (Microsoft) suits live nudges. A session average belongs in the report.
- Microsoft's report vanishing on close is a known weakness. Yoodli, Orai and Read.ai keep history and cross-session trends. Persistent history is table stakes.
- Conversation metrics (monologue length, interactivity, patience, talk share) are well defined for meetings and sales calls. They carry over well to "communication practice" beyond solo speeches.
- Keeping reports private by default (Teams) is a precedent that helps adults trust a tool that analyses their speech.

### Gaps
- **No primary documentation on timeline UI.** None of the sources I could fetch describe clickable timeline markers, filler-word tick marks on a waveform, or auto-generated clips for any of these coaches. The one claim that Yoodli lets you "replay the exact moments" of filler words comes from a competitor's blog ([Final Round AI](https://www.finalroundai.com/blog/yoodli-review-pros-cons)) and is unverified.
- **Pitch and monotone display:** no source showed how Microsoft or Speeko visualise pitch variation (a chart versus a text verdict).
- **Zoom and Teams consumer meeting insights:** I found no current Zoom documentation on talk time or filler words for individual (non-sales) users.
- **Chorus:** no Chorus-specific details were gathered.
- **Otter coaching:** not confirmed from Otter's own pages.
- **Screenshots:** none were reviewed directly. App Store screenshots would confirm layouts.

## Q2. How do they handle playback of the user's own audio and video with annotations?

### Takeaway
Evidence is thin. Primary sources confirm transcripts and playback (Orai) and highlights and call review (Zoom), but none describe in concrete detail how annotations sit on top of playback. Microsoft Speaker Coach has no replay at all, only a disposable report.

### Cited Findings
- Orai provides a transcript and playback with each scored session. — [The Orator App comparison](https://theoratorapp.com/blog/speeko-vs-orai/); [Orai blog](https://orai.com/blog/best-ai-speech-coach-apps/)
- Zoom Revenue Accelerator offers highlights and call review for coaching. — [Hyperbound](https://www.hyperbound.ai/blog/speech-coach-app); [Zoom](https://www.zoom.com/en/products/conversation-intelligence/)
- Speaker Coach has no replay. The report disappears when closed, and Microsoft's page doesn't cover replay or time per slide. — [Microsoft Support](https://support.microsoft.com/en-us/office/rehearse-your-slide-show-with-speaker-coach-cd7fc941-5c3b-498c-a225-83ef3f64f07b)
- Yoodli's report flags repetitions and filler words "so you can see whether they were intentional," which implies a transcript with flagged words. The blog itself doesn't show a highlighted transcript or video player. — [Yoodli blog](https://yoodli.ai/blog/using-ai-for-an-analysis-of-steve-jobs-commencement-speech)
- Replaying the moments where filler words occurred is claimed only by a competitor. — [Final Round AI](https://www.finalroundai.com/blog/yoodli-review-pros-cons) (low reliability)

### Inferences
- A synchronised transcript (flagged words that seek the playback when tapped) plus a timeline of markers is the likely best-practice pattern, but it is not confirmed in the sources I could fetch. Treat it as a design hypothesis, not a documented industry standard.
- No coach is documented as making the user's own recording a central learning object. The space between Microsoft (no replay) and the transcript-plus-playback tools is open for "replay this moment and retry" loops.

### Gaps
- No primary help-centre pages were found for Yoodli, Orai or Read.ai playback UIs. A follow-up should check help.yoodli.ai, App Store screenshots and Read.ai's "Highlights/clips" docs.

## Q3. How do Brilliant, Khan and Elevate teach through interaction instead of text, and how do audio-first apps like Headspace guide users with voice?

### Takeaway
Brilliant is the clearest model. It has no videos: every concept is introduced through a small visual puzzle you manipulate. Wrong answers lead to interactive explanations. Satisfying micro-animations (built in Rive) and XP mark success, and a branching path map shows progress.

Khanmigo shows that withholding answers in favour of Socratic hints is good teaching but causes many learners to drop off.

Headspace guides with one consistent, trusted narrator, deliberate silence, slow transitions and breathing visuals timed to the voice. It also has a "guided → semi-guided → unguided" ladder that fades out support over time.

### Cited Findings

**Brilliant**
- Brilliant's VP of Design: "there are no videos, and everything is interactive." Lessons build intuition through "visual explanations, hands-on manipulation, and concrete computation." Brilliant also predicts the best next problem to ask. — [uxdesign.cc: interactive play](https://uxdesign.cc/the-key-to-learning-math-and-science-online-is-interactive-play-6ea68ce167fe?gi=408e9a6d43e4); [Brilliant careers (Wellfound)](https://wellfound.com/company/brilliant)
- UI breakdown:
  - "Understanding Variables" uses visual weight-scale (balance) puzzles.
  - When you get a problem wrong, the explanation often includes interactive elements, so you work through the solution rather than reading it.
  - Tangram-style loading animations replace spinners.
  - A branching course path shows where you are and what comes next.
  - XP counters and "satisfying animations" play on completion.
  - Daily streaks and competitive leagues are included. — [ScreensDesign: Brilliant UI breakdown](https://screensdesign.com/showcase/brilliant-learn-by-doing)
- The ustwo engagement project added in-lesson "whimsical flourishes that celebrate success," a "Level Gameboard" for tracking lesson progress, and a learning companion that guides you to the next lesson. — [ustwo: Brilliant](https://ustwo.com/work/brilliant/)
- Brilliant's User Motivation team uses Rive for interactive animations that change state in response to user actions. They chose it over Lottie for interactivity, user-triggered transitions and file size. — [Rive blog: Brilliant](https://rive.app/blog/how-brilliant-org-motivates-learners-with-rive-animations)

**Khanmigo**
- It deliberately asks questions and offers hints instead of giving answers.
- Hechinger Report and KQED found that when Khanmigo refused and asked questions instead, many students stopped using it.
- One review also found the hints "a bit too obvious at times." — [Hechinger Report](https://hechingerreport.org/proof-points-khanmigo-math-ai-tutor/); [KQED MindShift](https://www.kqed.org/mindshift/66662/students-didnt-get-answers-from-khanmigo-they-didnt-want-its-questions-either); [FutureEd](https://www.future-ed.org/students-tried-khanmigos-ai-tutor-most-didnt-want-its-help/)

**Headspace**
- Most guided meditations are narrated by co-founder Andy Puddicombe: one consistent voice. — [Wikipedia: Headspace Guide to Meditation](https://en.wikipedia.org/wiki/Headspace_Guide_to_Meditation)
- Support fades in steps:
  - Semi-guided sessions are "the halfway house, encouraging you to sit that little bit longer in periods of silence."
  - Unguided sessions let you set any length from 5 minutes to 2 hours. — [Headspace: Semi-guided](https://www.headspace.com/content/meditation/semi-guided/337); [Headspace: Unguided](https://www.headspace.com/content/meditation/unguided/338)
- A design analysis says Headspace uses 400–600 ms transitions with pronounced easing (against a typical 250–300 ms), and breathing exercises use a circle synchronised with the guided instruction. — [Blake Crosley: Headspace design](https://blakecrosley.com/guides/design/headspace) (third-party analysis)
- An accessibility design concept added follow-along transcript text and adjustable narrator pitch and transcript speed. This is a portfolio concept, not the shipped product. — [Josh Adler: Headspace project](http://josh-adler.com/project/headspace)
- General meditation-script guidance on pauses: about 2–3 s after an instruction, 5–10 s to mark a shift, 15–60 s after guiding into a state. — [Elora: meditation pacing](https://elora.fm/articles/meditation-pacing-guide) (not Headspace-specific)

### Inferences
- **Brilliant-style lessons:** for a speaking coach, the equivalent would be short, tap-and-try micro-exercises: drag a pause marker into a sentence, then hear the result. Pair each with an instant animated response, and on a wrong attempt, let the learner try again inside the explanation rather than read text.
- **Fading support:** the Headspace guided-to-unguided ladder maps directly onto speaking drills. Start with full voice prompts, then lighter cues, then a solo run.
- **Answer withholding:** Khanmigo's drop-off suggests the coach should let users choose "show me" versus "hint," not force Socratic friction on adults.

### Gaps
- **Duolingo Math, Elevate, Calm, MasterClass:** no usable sources were gathered on their lesson UIs, so they are not covered here.
- **Khan Academy's non-AI exercises** (hints, step-by-step solutions) are not documented here.
- **Brilliant's exact input types** (sliders versus drag, and so on) and its correct/wrong colour and sound cues were not specified by the sources I could fetch.

## Q4. What does the evidence say about which gamification elements help learning versus just engagement, especially for adults?

### Takeaway
Meta-analyses find positive average effects:
- **Sailer & Homner 2020:** cognitive g = .49 (the only effect that held up in high-rigour studies), motivational g = .36, behavioral g = .25.
- **Zeng et al. 2024:** academic performance g = 0.78.

Effects depend heavily on design. Game fiction and social interaction (especially competition combined with collaboration) moderate behavioral outcomes. The evidence for adults specifically is inconclusive.

Documented risks:
- Public leaderboards raise anxiety for weaker learners.
- Controlling rewards can undermine intrinsic motivation (overjustification).
- Streak mechanics reward "showing up" more than learning. The streak evidence comes mostly from Duolingo's own reporting and critics.

### Cited Findings

**Meta-analyses**
- **Sailer & Homner (2020)**, *Educational Psychology Review* 32(1), 77–112. Random-effects meta-analysis:
  - Cognitive: g = .49, 95% CI [.30, .69], k = 19, N = 1,686.
  - Motivational: g = .36, 95% CI [.18, .54], k = 16, N = 2,246.
  - Behavioral: g = .25, 95% CI [.04, .46], k = 9, N = 951.
  - The cognitive effect was stable among high-rigour studies. Motivational and behavioral effects were less stable.
  - Game fiction and social interaction significantly moderated behavioral outcomes, and combining competition with collaboration was especially effective. — [Augsburg OPUS (open-access record and PDF)](https://opus.bibliothek.uni-augsburg.de/opus4/frontdoor/index/index/docId/109056); [Springer](https://link.springer.com/article/10.1007/s10648-019-09498-w); [gamification-research.org summary](https://gamification-research.org/2019/08/does-gamification-of-learning-work/)
- **Zeng, Sun, Looi & Fan (2024)**, "Exploring the impact of gamification on students' academic performance: A comprehensive meta-analysis of studies from the year 2008 to 2023," *BJET* 55(6), 2478–2502, DOI 10.1111/bjet.13471.
  - Random effects: moderately positive effect on academic performance, Hedges's g = 0.782 (p < .05).
  - Moderators examined: region, education level, learning environment, subject, game elements.
  - Subgroup values were not retrieved. — [CiteDrive record](https://www.citedrive.com/en/discovery/exploring-the-impact-of-gamification-on-students-academic-performance-a-comprehensive-metaanalysis-of-studies-from-the-year-2008-to-2023/); [researchr](https://researchr.org/publication/ZengSLF24)
- **Adults:** a systematic review of gamification in online adult learning concludes "it is not possible to definitively determine the effectiveness of gamification in adult education." Some studies report only low or short-term effects. — [JITE: Gamification in Online Adult Learning](https://www.jite.org/documents/Vol24/JITE-Rv24Art022Kostas11517.pdf)

**Harms and mechanisms**
- **Overjustification:** a self-determination-theory review of gamification warns that "poorly designed gamification that invokes the overjustification effect often leads to inferior learning outcomes." The SDT literature distinguishes controlling rewards (harmful) from informational feedback about competence (helpful). — [Rutledge, Walsh et al. 2018, Gamification in Action (SDT)](https://selfdeterminationtheory.org/wp-content/uploads/2020/10/2018_RutledgeWalshEtAl_Gamification.pdf)
- Deci, Koestner & Ryan's 1999 meta-analysis (128 studies) on rewards undermining intrinsic motivation is widely cited. I only saw it cited secondhand in blogs, not in the primary paper. — [StudyPulse summary](https://studypulse.education/blog/gamification-in-education-what-research-says/) (secondary)
- **Leaderboards and anxiety:**
  - A systematic review of gamification in English-language learning found competitive features like leaderboards motivated high achievers but heightened anxiety and stress among lower performers. It also notes gamification lowered anxiety for some learners. — [Open Psychology Journal systematic review](https://openpsychologyjournal.com/VOLUME/18/ELOCATOR/e18743501359379/FULLTEXT/)
  - A 2025 conference paper reports that leaderboard visibility affected behaviour and anxiety, not learning. It is a single conference paper of uncertain rigour. — [ICCMETS 2025 paper](https://iccmets.com/proceedings/2025/paper-21.pdf)
- **Streaks:**
  - Duolingo says Streak Freeze helps persistence. It cites UPenn/UCLA research that a little "slack" motivates more than rigid rules, and later allowed up to two equipped freezes.
  - Its Weekend Amulet test found learners who binge are much more likely to quit than those who pace themselves. This is internal data with no numbers published. — [Duolingo blog: how streaks build habit](https://blog.duolingo.com/how-duolingo-streak-builds-habit); [Duolingo engineering: streaks](https://making.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals)
  - Duolingo ran a limited-time restoration of lost streaks to win back lapsed users. This implies losing a streak drives churn (loss aversion cutting both ways). — [PocketGamer.biz](https://www.pocketgamer.biz/duolingo-is-restoring-lost-streaks-for-a-limited-time-aiming-to-recover-lapsed-users/)
  - Critics argue leagues and streaks push users to protect the number at the cost of careful engagement (opinion, not measured). — [DEV Community](https://dev.to/pocket_linguist/why-duolingos-gamification-works-and-when-it-doesnt-1d4); [uxdesign.cc: reframing streaks](https://uxdesign.cc/3-reframing-streaks-on-duolingo-5-ideas-for-a-more-healthy-and-flexible-approach-to-language-8fd89545771e)
  - A claimed "21% churn reduction" from streak freezes appears only in a portfolio case study with an unfilled source placeholder. Do not use it. — [portfolio case study](https://jiwonvyoo.github.io/portfolio/case/duolingo/duo.html)

### Inferences
- **Learning versus engagement:** the most defensible claim is that gamification gives a small-to-moderate average benefit, with the most robust evidence for cognitive outcomes (Sailer & Homner). Motivational and behavioral (engagement) gains are less stable.
- **Which elements look safer for adults:**
  - Informational, competence-focused feedback: personal bests, progress against your own baseline, mastery of skills.
  - Narrative framing (game fiction).
  - Cooperative social features.
  - Streaks with built-in slack (freezes, weekly goals).
- **Which elements look riskiest:**
  - Public leaderboards (anxiety for lower performers).
  - Rigid daily streaks (binge behaviour, churn when broken).
  - Points or XP that reward activity rather than demonstrated improvement (overjustification, shallow "protect the number" behaviour).
- For speaking practice, where anxiety is already the main barrier, the leaderboard-anxiety finding is especially relevant. Tie rewards to the user's own metric improvement (for example filler words per minute falling), not to rank.

### Gaps
- I did not retrieve the Zeng et al. subgroup results for specific game elements (badges versus leaderboards versus points), so I can't rank elements by effect from that study.
- **No peer-reviewed study isolates the learning effect of streaks or leagues in adult apps.** Duolingo's evidence is internal.
- **No primary text for Deci et al. 1999:** the 128-study figure is cited secondhand.
- **Missing studies:** no evidence was gathered on badges alone, or on loss-aversion framing in learning specifically. A follow-up could look up Hamari et al. 2014 and the Bai, Hew & Huang 2020 meta-analysis.
