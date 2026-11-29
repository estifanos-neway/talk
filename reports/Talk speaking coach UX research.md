# Redesign Talk to show, play and replay

**Talk should turn each recording into a few short, playable "moments": you hear yourself, see the problem marked on the exact word, try again, and only then hear the model.** That one loop is backed by the strongest evidence in speaking research. Explicit feedback that makes the learner self-correct beats simply showing the right answer ([Lyster & Saito 2010](https://www.cambridge.org/core/product/4999EE1C8379B2BF026B148EAF373CA1)). Explicit automated pronunciation feedback has nearly twice the effect of right/wrong signals (g = 0.86 vs 0.50) ([Ngo & Chen 2023](https://www.cambridge.org/core/journals/recall/article/effectiveness-of-automatic-speech-recognition-in-eslefl-pronunciation-a-metaanalysis/A915444CF252B61D14961D2FE733822D)). And spoken explanation over synced visuals beats walls of text ([Mayer, via Chartered College](https://my.chartered.college/impact_article/how-multimedia-can-improve-learning-and-instruction/)). Around that loop, Talk needs four things. First, a level view built as a ladder with plain-language workplace "can-do" goals and a fine-grained meter toward the next step. Second, a headline pronunciation measure framed as "how easy you are to understand", not accent. Third, a spaced daily review of your own mistakes. Fourth, audio that plays when you tap and never on its own, with silent modes for the office. The market leaves a clear opening. Duolingo, ELSA, Speak and the meeting coaches all score speech, but reviewers keep naming the same gap: thin end-of-session feedback that doesn't feed back into practice ([LanguaTalk on Praktika](https://languatalk.com/blog/praktika-review/); [Lingrow on Langua](https://lingrow.io/blog/langua-review)). Talk already analyses real meetings, which almost no competitor does, so a guided "replay and retry" experience built on the user's own speech is both its strongest evidence-backed feature and its differentiator. One honest warning: gains from pronunciation tools are negligible in the first four weeks and large after five ([Ngo & Chen 2023](https://www.cambridge.org/core/journals/recall/article/effectiveness-of-automatic-speech-recognition-in-eslefl-pronunciation-a-metaanalysis/A915444CF252B61D14961D2FE733822D)), so the design has to keep people coming back long enough to see results.

**How to read this report.** Sections 1 to 4 answer the four research questions. Section 5 gives a ranked list of patterns to adopt and to avoid. Section 6 sketches three mockup directions to choose between. Evidence strength is labelled throughout:

| Label | Meaning |
|---|---|
| **Strong** | Backed by one or more meta-analyses (pooled results from many studies) |
| **Moderate** | Several studies or systematic reviews agree, but with caveats |
| **Emerging** | Small studies, or theory that fits but hasn't been tested in speaking apps |
| **Practice** | Widely used by leading products, but no published outcome data |

---

## 1. The science says: make people self-correct, aim for clarity, and space it out

### Feedback that prompts a retry beats feedback that just shows the answer

The most common teaching habit is the weaker one. In classrooms, teachers mostly "recast": they say the correct form back. That makes up about 57% of corrections ([MetaTOC record](https://metatoc.com/papers/64759-the-type-and-linguistic-foci-of-oral-corrective-feedback-in-the-l2-classroom-a-meta-analysis)). Yet a meta-analysis of 15 studies (827 learners) found **prompts, which push the learner to fix the error themselves, produced larger and more durable gains than recasts**, especially in free speech ([Lyster & Saito 2010](https://www.cambridge.org/core/product/4999EE1C8379B2BF026B148EAF373CA1)). A review of word-choice errors found the same thing: recasts produced the lowest repair rate and prompts the highest ([Tan, Reynolds & Van Ha 2024](https://researchers.mq.edu.au/en/publications/oral-corrective-feedback-on-lexical-errors-a-systematic-review/)). Corrective feedback in general works, and gains *grew* over time (d = 0.57 right after, d = 0.76 at a later test) ([Russell & Spada 2006, via Cambridge Handbook](https://cambridge.org/core/books/cambridge-handbook-of-corrective-feedback-in-second-language-learning-and-teaching/corrective-feedback-and-language-skills/F1B465D3F0D13C1FAE84117E3AE3F967)). Timing matters less than you'd expect. **Both immediate and delayed feedback help** ([Cambridge Handbook, CF timing](https://resolve-he.cambridge.org/core/books/abs/cambridge-handbook-of-corrective-feedback-in-second-language-learning-and-teaching/corrective-feedback-timing-and-second-language-grammatical-development-research-theory-and-practice/B55C0024292324FBEC86F50C6375C669)). That is good news for Talk, because meeting feedback is always delayed.

For Talk, the order of events on screen matters. The weaker pattern is: show the correct version, play the model. The stronger pattern is: play the user's own clip, name the problem with one physical cue ("tongue between your teeth"), ask them to say it again, *then* play the model. A bare red/green score sits closer to the weak "indirect" feedback category (g = 0.50) than to explicit correction (g = 0.86) ([Ngo & Chen 2023](https://www.cambridge.org/core/journals/recall/article/effectiveness-of-automatic-speech-recognition-in-eslefl-pronunciation-a-metaanalysis/A915444CF252B61D14961D2FE733822D)). A colour alone is not enough.

### Pronunciation tools work best on specific sounds, for adults, over five-plus weeks

Pronunciation teaching works overall. Across 86 studies the effect was large (d = 0.80), and bigger when the treatment **included feedback** and **ran longer** ([Lee, Jang & Plonsky 2015](https://experts.nau.edu/en/publications/the-effectiveness-of-second-language-pronunciation-instruction-a-/)). The 2023 meta-analysis of speech-recognition feedback is the most directly relevant study for Talk. Its findings show where to invest:

| What the meta-analysis found | Effect (g) | What it means for Talk |
|---|---|---|
| Overall effect of speech-recognition feedback | 0.69 | Worth doing; medium effect |
| Individual sounds (vowels, consonants) | **0.82** | Lead with sound-level coaching |
| Rhythm, stress, intonation | 0.37 | Treat intonation scores as softer, more exploratory |
| Used 1 to 4 weeks | **0.07** | Expect nothing visible in month one |
| Used 5 to 8 weeks | **1.01** | Promise and design for a 5 to 8 week arc |
| Adults (18+) | **1.20** | Talk's audience gains the most |
| Practising with a peer vs alone | 0.89 vs 0.44 | A social element roughly doubles the effect |

Source: [Ngo & Chen 2023, ReCALL](https://www.cambridge.org/core/journals/recall/article/effectiveness-of-automatic-speech-recognition-in-eslefl-pronunciation-a-metaanalysis/A915444CF252B61D14961D2FE733822D). Note the high variation between studies and the small number of studies in some subgroups.

There is a catch that shapes Talk's whole progress design. A re-analysis of 77 studies found gains were **clear on specific trained sounds but much less clear on how understandable people sounded overall, especially in spontaneous speech**, and 57% of studies only tested scripted speech ([Saito & Plonsky 2019](https://experts.nau.edu/en/publications/effects-of-second-language-pronunciation-teaching-revisited-a-pro/)). Drill scores will rise faster than real-meeting scores. Talk should show both lines separately and say so up front. Talk also has something the research mostly lacks: evidence from real, unscripted meetings showing whether drill gains are carrying over.

### Listening drills with many voices are the best-proven way to train the ear

**High-variability phonetic training** (HVPT) means hearing a sound contrast spoken by several different voices and picking which word you heard, such as *ship* or *sheep*. It is the best-evidenced perception method. A 79-study meta-analysis found **g = 0.67 versus control groups, with gains retained at later tests** ([Uchihara, Karas & Thomson 2025](https://www.cambridge.org/core/product/6ABB8C1F32D88D53EA8D05A4565E76F6/core-reader)). Several details translate straight into interface choices. **"Which word did you hear?" (g = 0.95) beat "same or different?" (0.57).** **Word or spelling labels (about 0.90 to 1.03) beat picture labels (0.47).** Gains plateau around **400 minutes total per contrast**. Up to **six voices** helped advanced learners, but more voices didn't help beginners. Ear training carries over to speaking moderately (g = 0.49 to 0.66) ([same source](https://www.cambridge.org/core/product/6ABB8C1F32D88D53EA8D05A4565E76F6/core-reader); [Applied Psycholinguistics 2024](https://www.cambridge.org/core/services/aop-cambridge-core/content/view/E38D8F5CE65DC708137B0E95F97C6BC7/S0142716424000195a.pdf/does-perceptual-high-variability-phonetic-training-improve-l2-speech-production-a-meta-analysis-of-perception-production-connection.pdf)). Talk currently generates read-aloud drills only. A quick "listen and tap the word" game is a well-proven addition, and it suits a quiet office because it needs no speaking.

**Visual pitch lines** (the user's intonation curve drawn over a model curve) have supportive but small-sample evidence. One group with visual feedback increased pitch variation more than an audio-only group ([Hardison 2004, cited in eScholarship](https://escholarship.org/content/qt5qn7g49f/qt5qn7g49f.pdf?t=prk0jy)). Learners said visuals "made intonation tangible" and eased anxiety ([MDPI Languages 2026](https://www.mdpi.com/2226-471X/11/10/200)). Two cautions apply. People **need a short explanation to read pitch lines**, and **asking them to match a model curve exactly is frustrating and counterproductive**. Shape goals such as "rise at the end of a question" work better ([Hincks & Edlund, KTH](https://core.ac.uk/download/84321184.pdf)). No evidence was found that raw spectrograms or 3D mouth animations help non-expert adults. Shadowing (speaking along with a recording) has mixed, weak evidence and is best treated as a warm-up ([Whitworth 2024](https://ora.ox.ac.uk/objects/uuid:3104cae1-3a6b-400a-b173-de44384238d2)).

### Clarity, not accent, is the right target

Accent and understandability are **largely separate**. Strongly accented speech can be fully understood, a finding replicated many times since 1995 ([Munro & Derwing, redux](https://www.benjamins.com/catalog/bct.121.02mun)). Some errors matter far more than others. Mixing up sounds that distinguish many words (high "functional load", such as /l/ and /n/) hurt comprehension a lot, while swapping /ð/ for /d/ ("dis" for "this") barely affected it. The study behind this was small and its authors call it preliminary ([Munro & Derwing 2006, via Frontiers](https://www.frontiersin.org/articles/10.3389/fcomm.2021.627378)). The Council of Europe's 2020 update to the CEFR made the same shift: its pronunciation scale now **"foregrounds intelligibility"** and drops native-speaker standards ([Piccardo, CoE](https://rm.coe.int/the-new-scale-for-phonological-control-piccardo-/1680788b29)). For Talk this means three things. Call the headline measure "Clarity" or "How easy you are to understand". Pick the 1 to 3 sounds that cost the most understanding and appear most in the user's own vocabulary. Explicitly tell users when an error is low priority ("people will still understand you").

### Spaced, effortful practice beats one long session

Of ten common study techniques, only **practice testing (recalling or producing an answer) and spaced practice** earned "high utility" ([Dunlosky et al. 2013, APS](https://www.psychologicalscience.org/news/releases/which-study-strategies-make-the-grade.html)). In language learning specifically, spacing has a **medium-to-large effect**. Longer gaps beat short ones on delayed tests, and simple equal intervals work as well as fancy expanding ones ([Kim & Webb 2022, via SSLLT](https://pressto.amu.edu.pl/index.php/ssllt/article/view/35602)). Evidence specific to speaking is thinner, so this is extrapolated, but it fits the pronunciation dose findings above. In practice, each problem sound or phrase from a meeting goes into a review queue (day 1, 3, 7, 14, then monthly), and every drill asks the user to **say it first, then hear the model**. For fluency, the best-tested drill is "**4/3/2**": tell the same story three times in shrinking time. It improved speed and reduced pauses, and adding correction *after* the repetitions helped further ([Tran & Saito 2021](https://discovery.ucl.ac.uk/10156231/1/OASIS_Summary_Tran_and_Saito_2021.pdf)). Fluency and accuracy are separate tracks: fluency grows from time-pressured repetition, accuracy from focused feedback.

### Speak over pictures, sync everything, show one thing at a time

Mayer's multimedia principles give the strongest justification for going audio-first, with robust support and large effects ([Chartered College of Teaching](https://my.chartered.college/impact_article/how-multimedia-can-improve-learning-and-instruction/)):

| Principle | Effect (d) | Talk translation |
|---|---|---|
| **Temporal contiguity**: sound in sync with visuals | 1.22 | Karaoke-style highlighting of each word as audio plays |
| **Spatial contiguity**: labels on the thing itself | 1.10 | Put the flag on the word in the transcript, not in a side panel |
| **Coherence**: cut decoration | 0.86 | No decorative charts; don't show all seven scores at equal weight |
| **Redundancy**: don't caption narration word for word | 0.86 | Show the target word and the user's transcript, keep coach captions optional |
| **Personalisation**: conversational "you" tone | 0.79 | Coach speaks like a person |
| **Segmenting**: learner-paced chunks | 0.77 | Meeting review as one moment at a time, with a "next" button |
| **Modality**: spoken words with graphics | 0.76 (0.65 in a later review) | Short spoken coach explanation over an animated visual |
| **Pretraining**: teach key terms first | 0.75 | A 20-second explainer the first time a pitch line or colour code appears |
| **Voice**: human-sounding voice | 0.74 | Natural, warm voice; robotic speech works against learning |
| **Signalling**: highlight what matters | 0.41 | One or two highlighted issues, everything else muted |

Text still has a job in a language app. HVPT shows that **seeing the written word helps map sound to meaning better than pictures do** ([Uchihara et al. 2025](https://www.cambridge.org/core/product/6ABB8C1F32D88D53EA8D05A4565E76F6/core-reader)). So "low-reading" should mean cutting explanatory prose. It should not mean hiding the words being practised.

### Anxiety is a learning problem, not just a comfort problem

Across about 20,000 learners, language anxiety correlates moderately and negatively with achievement (r = −.36) ([Teimouri, Goetze & Plonsky 2019](https://experts.nau.edu/en/publications/second-language-anxiety-and-achievement/); similar r = −.39 in [Botes, Dewaele & Greiff 2020](https://orbilu.uni.lu/bitstream/10993/64129/1/FLCA_Meta_Analysis_Botes_Dewaele_Greiff_2020.pdf)). In a study of Duolingo users, app features raised motivation mainly through **feeling competent and feeling connected**, while feeling in control did not matter much ([CEUR-WS paper](https://ceur-ws.org/Vol-4043/paper14.pdf)). This makes anxiety-reducing design a learning feature. Keep recordings private by default. Lead with a strength before a fix. Never show more than three issues. Don't use public rankings on pronunciation. Show specific, personal progress ("your 'th' was clear 4 of 10 times last week, 7 of 10 this week").

Learning from your own recordings, Talk's core idea, has consistently positive but small-scale evidence. The key finding is that **guided review beats unguided replay**. In one preliminary study, 95% of students found self-correction from recordings useful, but guided versions were rated higher ([Ehime University](https://ehime-u.repo.nii.ac.jp/record/2002397/files/AA11873755_2022_21-1.pdf)). Self-assessment also becomes more accurate with practice ([Saito 2020](https://discovery-pp.ucl.ac.uk/10093540/3/Saito_LID2020.pdf)). This supports a "spot it before we show you" step in meeting review, and an occasional "How clear was that, 1 to 5?" before the score is revealed.

---

## 2. Competitors converge on paths, traffic lights and short calls, and all fall short on review

### Where-you-are displays: a path, a CEFR-linked number and per-skill detail

Three patterns now dominate. **Duolingo's vertical path** of nodes groups lessons under can-do headers such as "get directions" instead of "Unit 3". Review lessons are mixed in so "review feels like forward progress" ([Duolingo blog](https://blog.duolingo.com/new-duolingo-home-screen-design/)). Duolingo says learners on the new path scored higher than those on its old skill tree. That is company data, with no independent check ([Duolingo efficacy](https://blog.duolingo.com/results-duolingo-efficacy-studies)). **A single CEFR-linked number** adds credibility. The Duolingo Score is "a granular measure of progress through a CEFR-aligned course" ([Duolingo blog](https://blog.duolingo.com/duolingo-score/)). ELSA maps each recording to estimated IELTS, CEFR, TOEFL and other bands ([ELSA help centre](https://elsanow.freshdesk.com/en/support/solutions/articles/31000177480-feedback)). **Granular sub-scores** make the number actionable. Speak shows mastery percentages per sentence pattern ("140 concepts at 39% mastery") and a Smart Review that targets the weakest ones ([Lingtuitive](https://lingtuitive.com/blog/speak-review)). Talk can combine all three: a path or ladder, an anchored level, and a small set of skill meters.

### Pronunciation feedback: colour on the word, tap down to the sound

The standard is **traffic-light colour on words, then tap to see the faulty sound**. Green means correct, yellow means close, red means wrong. Tapping shows your recording, the model and a tip (ELSA) ([EnglishTalky](https://englishtalky.com/official-elsa-speak-pronunciation-feedback-features-2026/); [Makeheadway](https://makeheadway.com/blog/elsa-speak-review/)). BoldVoice scores every sound and adds dialect-coach videos for the fix ([BoldVoice](https://boldvoice.com/)). Speak made a notable anxiety-reducing choice. **Correct words turn green and misses simply stay uncoloured**, "so you see what to fix without a 'wrong, try again' message." Speak also uses blue karaoke highlighting that follows your voice, and two play buttons compare your recording with the model ([Lingtuitive](https://lingtuitive.com/blog/speak-review)). Waveforms and phonetic symbols survive mainly in reference tools such as Oxford's Say It ([App Store](https://apps.apple.com/us/app/-/id919978521)).

The biggest credibility risk is **scoring accuracy, in both directions**. Duolingo users say speaking exercises pass them when they "failed the sentence completely" ([r/languagelearning mirror](https://lr.in.psf.lt/r/languagelearning/comments/1fzqscw/is_duolingo_effective_an_analysis_of_an)). Common Sense Media's fluent reviewers got "surprisingly low pronunciation scores" from Loora ([Common Sense Media](https://www.commonsensemedia.org/ai-ratings/loora)). One ELSA review notes "the raw score may be noisy while the feedback pattern remains useful" ([The Learning Standard](https://thelearningstandard.org/apps/elsa-speak)). No independent accuracy benchmark exists for any app's scorer. Talk should show what it heard next to what was intended, put patterns ahead of single numbers, and smooth level movement across several recordings.

### Conversation practice: short calls, no mid-call correction, and a weak finish

AI conversation now comes in three UI shapes. The first is a **full-screen call with a character**, such as Duolingo's Lily: 1 to 3 minutes, no grammar correction during the call, with "repeat / slower / I don't understand" escape hatches. Behind the scenes it follows an opener, a first question, free talk and a closer, and keeps a memory list of facts about the learner ([Duolingo blog](https://blog.duolingo.com/video-call); [Duolingo engineering](https://blog.duolingo.com/ai-and-video-call/)). The second is **chat-style roleplay with a feedback button per line**, as in Praktika ([LanguaTalk](https://languatalk.com/blog/praktika-review/)). The third is a **scaffolded scenario with optional tasks**, such as Speak's Free Talk ("Order three tacos") ([Lingtuitive](https://lingtuitive.com/blog/speak-review)) and Babbel Speak, which uses calm animations and visual cues for when to speak in order to lower anxiety ([Silicon Canals](https://siliconcanals.com/ai-tool-of-the-week-babbel-speak/)). The repeated complaint across Praktika, Loora, Langua and Speak is a **missing or surface-level end-of-session summary** ([LanguaTalk](https://languatalk.com/blog/praktika-review/); [Lingrow](https://lingrow.io/blog/langua-review); [Trustpilot on Loora](https://www.trustpilot.com/review/loora.com)). The products that close the loop stand out. Speak's premium tier turns chat mistakes into custom lessons, and Duolingo's Roleplay gives accuracy and complexity feedback plus tips ([Duolingo Max](https://blog.duolingo.com/duolingo-max)). Avatars split users: they lower self-consciousness for some and feel "cheesy" or uncanny to others. Praktika's cannot be turned off, which reviewers criticise ([LanguaTalk](https://languatalk.com/blog/praktika-review/)).

### Meeting coaches: report cards with target ranges, and almost no replay

Speaking and meeting coaches have settled on a **report card of metric tiles**. Each tile shows a value, a recommended range and a status colour, split into "what went well" and "what could have gone better" ([Yoodli blog](https://yoodli.ai/blog/using-ai-for-an-analysis-of-steve-jobs-commencement-speech)). Gong publishes the clearest, most defensible ranges: **talk ratio 65% or less, longest monologue 2m30s or less, patience (pause before you reply) 0.6 to 1.0 s**, each with green or yellow indicators ([Gong Help](https://help.gong.io/docs/coaching-for-account-executives)). Microsoft recommends **100 to 165 words per minute** for pace ([Microsoft Support](https://support.microsoft.com/en-us/powerpoint/suggestions-from-speaker-coach)). Teams keeps Speaker Coach reports **"viewable only by you"**, a useful precedent for trust ([Cornell IT](https://it.cornell.edu/teams/speaker-coach-helps-you-improve-your-presentations)). Playback is the surprising gap. PowerPoint's Speaker Coach report **disappears when closed**, and Microsoft tells users to take a screenshot ([Microsoft Support](https://support.microsoft.com/en-us/office/rehearse-your-slide-show-with-speaker-coach-cd7fc941-5c3b-498c-a225-83ef3f64f07b)). No primary source documents any coach that lets you tap a flagged word and jump to that moment in your recording. The "replay this moment and retry" loop is open territory.

### Interactive and voice-led models from outside language learning

**Brilliant** teaches with "no videos, and everything is interactive." Wrong answers lead into explanations you work through rather than read, and small animations celebrate success ([uxdesign.cc](https://uxdesign.cc/the-key-to-learning-math-and-science-online-is-interactive-play-6ea68ce167fe?gi=408e9a6d43e4); [ScreensDesign](https://screensdesign.com/showcase/brilliant-learn-by-doing); [Rive blog](https://rive.app/blog/how-brilliant-org-motivates-learners-with-rive-animations)). **Headspace** guides with one consistent narrator. It fades support step by step, from guided to "semi-guided" (longer silences) to unguided ([Headspace semi-guided](https://www.headspace.com/content/meditation/semi-guided/337)). That guided-to-solo ladder maps neatly onto speaking drills. **Khanmigo** shows what not to do with adults: when it withheld answers and only asked questions, many students stopped using it ([Hechinger Report](https://hechingerreport.org/proof-points-khanmigo-math-ai-tutor/); [KQED](https://www.kqed.org/mindshift/66662/students-didnt-get-answers-from-khanmigo-they-didnt-want-its-questions-either)). Prompt-first feedback works, but there must always be a "just show me" exit.

### Gamification helps a little, and the wrong kind hurts nervous speakers

Meta-analyses find modest average benefits. **Learning outcomes g = 0.49 (the only effect that held in rigorous studies), motivation 0.36, behaviour 0.25** ([Sailer & Homner 2020](https://opus.bibliothek.uni-augsburg.de/opus4/frontdoor/index/index/docId/109056)). A later analysis found a larger effect on academic performance (g = 0.78) ([Zeng et al. 2024](https://www.citedrive.com/en/discovery/exploring-the-impact-of-gamification-on-students-academic-performance-a-comprehensive-metaanalysis-of-studies-from-the-year-2008-to-2023/)). For adults, a systematic review concludes effectiveness **cannot be definitively determined** ([JITE review](https://www.jite.org/documents/Vol24/JITE-Rv24Art022Kostas11517.pdf)). The risks are better documented. **Leaderboards motivated high achievers but raised anxiety among lower performers** in English learning ([Open Psychology Journal review](https://openpsychologyjournal.com/VOLUME/18/ELOCATOR/e18743501359379/FULLTEXT/)). Controlling rewards can crowd out intrinsic motivation, while informational feedback about competence helps ([Rutledge, Walsh et al. 2018](https://selfdeterminationtheory.org/wp-content/uploads/2020/10/2018_RutledgeWalshEtAl_Gamification.pdf)). Duolingo's own published streak experiments point to slack over pressure. **Letting any lesson keep the streak lifted 14-day retention 3.3%** ([Duolingo blog](https://blog.duolingo.com/improving-the-streak)). A weekend "amulet" made learners 4% more likely to return. And **"learners who binge lessons are much more likely to quit than those who pace themselves"** ([Duolingo blog](https://blog.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals)). All of this is engagement data from the company itself, not learning data. No peer-reviewed study isolates whether streaks improve learning.

---

## 3. Levels become intuitive as a ladder with workplace goals and a moving meter

### Every major scale pairs a number with a plain label and a "can do" sentence

All the big frameworks use the same recipe. **CEFR** groups its six levels into "Basic user" (A), "Independent user" (B) and "Proficient user" (C), described as "Can..." statements ([Wikipedia: CEFR](https://en.wikipedia.org/wiki/Common_European_Framework_of_Reference_for_Languages)). **IELTS** gives each band a label: Band 6 is "Competent user", with "effective command... despite some inaccuracies... particularly in familiar situations" ([British Council](https://takeielts.britishcouncil.org/find-out-about-results/understand-your-ielts-scores)). **Cambridge** reports every exam on one 80 to 230 scale drawn as a **vertical ladder** with CEFR bands alongside ([Cambridge English Scale](https://www.cambridgeenglish.org/Images/286293-cambridge-english-scale-full-range.pdf)). **Pearson's GSE** runs 10 to 90 and splits CEFR into "plus" sub-levels (for example B1 is 43 to 50, B1+ is 51 to 58) ([Pearson alignment](https://www.pearsoncanadaschool.com/content/dam/websites/pearson-canada-school/assets/documents/literacy/gse/aligning-2025-pisa-framework-and-GSE.pdf)). Pearson explains progress with a **mountain** ("100 metres near 5,000 m takes far more effort than 100 metres of gentle foothill") and a **GPS with mileage signs** ([Pearson blog](https://www.pearson.com/languages/zh-hk/community/blogs/does-english-get-harder-as-you-advance-5-25.html)).

The level card should read top to bottom like this:

| Layer | Example | Job |
|---|---|---|
| Plain label | "Independent speaker" | What a layperson remembers |
| Band | B1+ (CEFR) | Credibility and comparability |
| Can-do now | "You can give a clear status update in a routine meeting" | Makes the code concrete |
| Next goal | "Next: present a short proposal and handle follow-up questions" | The nearest milestone |
| Fine meter | 62% of the way to B2 | Shows week-to-week movement |
| Equivalents (tap to open) | "Roughly IELTS 6.0 / Cambridge 160s" | Maps to job ads and visas, clearly marked approximate |

IELTS-to-Cambridge mappings (for example IELTS 6.5 ≈ 176, 7.0 ≈ 185) come from [Cambridge](https://www.cambridgeenglish.org/Images/461626-cambridge-english-qualifications-comparing-scores-to-ielts.pdf). They are approximate and should be labelled that way.

### Six bands feel frozen; a fine meter and near goals keep adults moving

CEFR bands are too coarse to show short-term progress. Pearson notes a learner can finish a whole course "still B1" despite improving ([Pearson blog](https://www.pearson.com/languages/zh-hk/community/blogs/does-english-get-harder-as-you-advance-5-25.html)). Effort per band roughly doubles as you climb. Cambridge's estimates are about **350 to 400 cumulative guided hours to B1, 500 to 600 to B2 and 700 to 800 to C1** ([Wikipedia: CEFR](https://en.wikipedia.org/wiki/Common_European_Framework_of_Reference_for_Languages)). This drives the familiar "intermediate plateau". Behavioural research says nearness to a goal matters. In the **goal-gradient** studies, people sped up as they neared a reward. A 12-stamp card with 2 stamps pre-filled was completed faster than a plain 10-stamp card (median 10 vs 15 days) ([Kivetz, Urminsky & Zheng 2006](https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf)). A car-wash study reportedly found a similar "endowed progress" effect, with nearly twice the completion rate ([secondary summary of Nunes & Drèze 2006](https://www.renascence.io/us/behavioral-biases/endowed-progress-effect)). Talk can apply this honestly. Credit the placement assessment as real starting progress ("You're already 40% of the way to B2"). Always show the next workplace milestone rather than distant C1. And set expectations ("B2 to C1 takes most people a few hundred hours of practice") so slow movement isn't read as failure.

One risk the research does not address is **score noise**. Automated speaking scores fluctuate between recordings, and a finely graded meter that drops after one bad meeting will hurt trust and motivation. The meter should move on a rolling average of several recordings. A single meeting should show as "evidence added", not as a new level.

### Workplace scenarios turn CEFR codes into goals professionals recognise

The frameworks already describe functional situations. ACTFL's Advanced level covers "work and community topics", and its Superior speakers "explain complex subjects, defend opinions" ([University of Minnesota](https://cla.umn.edu/language-center/students/language-testing/actfl-testing/actfl-level-descriptions)). The CEFR Companion Volume adds online interaction and "mediation" (relaying information between people), both central to modern work ([Wikipedia: CEFR](https://en.wikipedia.org/wiki/Common_European_Framework_of_Reference_for_Languages)). **No authoritative band-to-workplace mapping exists**, so the ladder below is a product proposal inferred from the descriptors. It should be validated with users:

| Level | Workplace "you can" (proposal) |
|---|---|
| A2 | Introduce yourself and your role; make small talk before a call |
| B1 | Give a status update on familiar work; ask for clarification in a meeting |
| B1+ | Explain a process to a colleague; handle a routine customer call |
| B2 | Present a short proposal and answer follow-up questions; disagree politely |
| C1 | Lead a meeting, steer discussion, negotiate; handle unexpected questions |
| C2 | Persuade senior stakeholders; discuss abstract strategy spontaneously |

Talk's existing "did you answer what you were asked" analysis fits naturally here. Answering follow-up questions well is exactly the B2 to C1 boundary.

---

## 4. Audio-first means tap to hear, never surprise sound, and a full silent mode

### Voice and simple graphics beat text, but audio must not compete with visuals

Research on low-literacy users, the most extreme low-reading case, consistently favours **voice feedback, semi-abstract graphics, a consistent help button and linear navigation**. Non-text interfaces greatly outperformed text versions ([Medhi et al., TOCHI 2011](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ToCHI2711_Medhi.pdf); [Medhi, Sagar & Toyama 2007](https://ocw.mit.edu/courses/mas-965-nextlab-i-designing-mobile-technologies-for-the-next-billion-users-fall-2008/8ccecb3eacd514b7ea0255f5158de907_MITMAS_965F08_medhi2007.pdf)). Two cautions carry over to Talk. Combining audio and visuals that say *different* things **can confuse** people ([Medhi et al., CHI 2009](https://microsoft.com/en-us/research/wp-content/uploads/2016/02/medhi_chi2009.pdf)). And **deep menus hurt low-literacy users even when they are text-free** ([Medhi et al., CHI 2013](https://www.microsoft.com/en-us/research/?p=287)). Talk's users are literate professionals, so this evidence transfers only partly. Its lesson is that text should mirror the audio and navigation should be a straight line ("next moment", "next drill").

Plain language helps everyone. When NN/g rewrote a site at a simpler level, task success rose from **46% to 82% for lower-literacy users and from 68% to 93% for higher-literacy users** ([NN/g](https://www.nngroup.com/articles/writing-for-lower-literacy-users/)). Google's voice-first playbook adds points that fit non-native speakers closely. Make the mic button big and one tap. Keep spoken replies short. Allow pauses for thinking. Remember that **users blame themselves ("it couldn't understand my accent") and give up after a few failures**, and new users fear being overheard ([Google NBU](https://blog.google/technology/next-billion-users/voice-users-playbook/)). Recognition errors should therefore blame the system, as in "I didn't catch that, try a little closer to the mic."

### Autoplay is disliked, regulated, and blocked by browsers

Any audio that plays automatically for more than 3 seconds must have a pause or stop control. This is **WCAG 1.4.2, the most basic conformance level** ([Universal Design Ireland](https://universaldesign.ie/communications-digital/web-and-mobile-accessibility/web-accessibility-techniques/design-accessible-digital-content-introduction-and-index/ensure-images-video-and-audio-are-accessible-to-everyone/take-extreme-care-when-designing-for-video-audio-and-animati)). Autoplay also clashes with screen readers ([BOIA](https://boia.org/blog/why-autoplay-is-an-accessibility-no-no)), and since 2018 Chrome blocks sound until the user interacts with the page ([Blue Billywig](https://www.bluebillywig.com/blog/to-autoplay-or-not-to-autoplay/)). An older survey found 92% of web users find autoplay annoying ([BOIA](https://boia.org/blog/why-autoplay-is-an-accessibility-no-no)). Celebration animations should respect the operating system's "reduce motion" setting (WCAG 2.3.3), but they should **not switch off functional indicators like progress bars** ([W3C](https://w3c.github.io/wcag/understanding/animation-from-interactions.html); [Deque](https://dequeuniversity.com/resources/wcag2.1/2.3.3-animations-from-interactions)).

### The office problem needs explicit "can't listen" and "can't speak" modes

Professionals often can't play sound or speak aloud at their desks. Duolingo offers **"Can't listen now" and "Can't speak now"** skips with no penalty, and is adding an undo for accidental skips ([Duolingo blog](https://blog.duolingo.com/learning-with-hearing-aids/); [Android Authority](https://androidauthority.com/duolingo-undo-skip-speaking-button-3696590)). Speak has a "Hands-free mode" and an "I can't speak" mode ([Speak help](https://help.speak.com/en/articles/7969186-what-are-hands-free-mode-and-i-can-t-speak-mode)). Industry figures suggest most mobile video is watched muted ([Digiday](https://digiday.com/media/75-percent-of-people-watch-mobile-videos-on-mute)). Talk should offer three context modes that the user can switch with one tap:

| Mode | What changes |
|---|---|
| **Quiet** (can't listen) | Captions on, waveforms and pitch lines carry the feedback, listening games paused or switched to visual |
| **Silent** (can't speak) | Listening games, spot-the-error and self-rating only; speaking drills queued for later with no streak penalty |
| **Hands-free** (commute) | Coach voice leads, big targets, no reading required, auto-advance between items |

---

## 5. Talk should adopt these patterns, in this order

The ranking weighs evidence strength, fit with Talk's unique meeting data, and effort. "Priority 1" items form the core experience. Without them, the rest is decoration.

### Priority 1: the core loop

| # | Pattern | What the user does | Evidence | Real-world examples |
|---|---|---|---|---|
| 1 | **Moment cards for meeting review** | Each meeting becomes 3 short clips (5 to 15 s). Tap play, words light up karaoke-style, the flagged word is marked in place. "Spot it?" prompt, then reveal, retry and compare. "Next moment" button | **Moderate**: guided self-review ([Ehime](https://ehime-u.repo.nii.ac.jp/record/2002397/files/AA11873755_2022_21-1.pdf)); delayed feedback works ([Cambridge Handbook](https://resolve-he.cambridge.org/core/books/abs/cambridge-handbook-of-corrective-feedback-in-second-language-learning-and-teaching/corrective-feedback-timing-and-second-language-grammatical-development-research-theory-and-practice/B55C0024292324FBEC86F50C6375C669)); **Strong** for segmenting and sync (Mayer) | Speak karaoke highlighting; Orai transcript plus playback; Gong highlights. No competitor documents tap-to-jump replay, so this is the gap to own |
| 2 | **Retry-first pronunciation loop** | Hear your attempt, see one physical cue, say it again, then hear the model. Two play buttons (you vs model) side by side | **Strong**: prompts beat recasts; explicit beats indirect (g 0.86 vs 0.50) | ELSA tap-to-drill; Speak's two play buttons; BoldVoice per-sound feedback |
| 3 | **"Clarity" headline and 1 to 3 focus sounds** | One "Clarity" meter instead of "accent". Focus sounds chosen by impact and frequency in the user's own words. Low-impact errors labelled "fine, people understand you" | **Strong** that accent and intelligibility differ; **Emerging** for functional-load ranking | CEFR-CV 2020 intelligibility scale; Google's "understandable to a partner" feedback ([TechCrunch](https://techcrunch.com/2023/10/19/google-takes-aim-at-duolingo-with-new-english-tutoring-tool)) |
| 4 | **Level ladder with workplace can-dos and a fine meter** | Vertical ladder of CEFR "+" steps, "You are here" marker, "You can / Next" scenario card, meter to next step on a rolling average | **Moderate**: goal-gradient research; **Practice**: Cambridge, GSE, Duolingo | Cambridge Scale ladder; GSE 10 to 90; Duolingo can-do unit headers; ELSA CEFR/IELTS estimates |
| 5 | **Tap-to-hear everywhere, no autoplay, three context modes** | Every word, example and tip has a speaker icon. Quiet, Silent and Hands-free modes one tap away | **Strong** (WCAG requirement); **Practice** for modes | Duolingo "Can't listen/speak now"; Speak hands-free |

### Priority 2: make it stick

| # | Pattern | What the user does | Evidence | Real-world examples |
|---|---|---|---|---|
| 6 | **Daily 5-minute spaced review from your own mistakes** | "Today" stack of 5 to 8 items drawn from past meetings (day 1, 3, 7, 14...). Say first, then hear | **Strong**: spacing and retrieval | Speak Smart Review; Duolingo's path mixing review |
| 7 | **Listen-and-tap ear-training game** | Hear a word in one of several voices, tap which written word it was (*ship / sheep*). Works in Silent mode | **Strong**: HVPT g = 0.67, identification and word labels best | Google Translate's "tap the words you hear" ([Google blog](https://blog.google/products-and-platforms/products/translate/language-learning-live-translate/)); no mainstream speaking coach does true HVPT |
| 8 | **Personal-best progress, gentle streak** | Celebrate "your /θ/ went from 4/10 to 7/10". Any one drill keeps the streak; freezes included; no public leaderboard | **Moderate**: competence feedback helps; leaderboards raise anxiety; Duolingo's slack data | Duolingo streak freeze and weekend amulet; Teams private reports |
| 9 | **Meeting report tiles with target ranges** | Below the moment cards: pace, longest monologue, talk share and "answered the question?" as tiles with a green band | **Practice**; ranges from Microsoft and Gong | Gong ranges and status colours; Microsoft 100 to 165 wpm; Yoodli "went well / could be better" |
| 10 | **Pitch-line overlay with shape goals** | Your intonation curve drawn over the model's, cursor synced to audio. Goals like "rise at the end" rather than a match %. 20-second explainer on first use | **Emerging**: small studies; needs pretraining | Oxford Say It's waveform and stress view (reference tool) |
| 11 | **"Retell it faster" fluency drill** | Retell a meeting point in 90 s, then 60 s, then 45 s. Feedback only at the end | **Emerging/Moderate**: 4/3/2 studies | No major app found doing this, so it is a differentiator |

### Priority 3: deepen and differentiate

| # | Pattern | What the user does | Evidence | Real-world examples |
|---|---|---|---|---|
| 12 | **Short rehearsal calls for upcoming meetings** | 2 to 3 minute voice call with the coach role-playing ("your manager asks about the delay"). Escape hatches; no correction mid-call; ends in moment cards | **Practice** | Duolingo Lily structure; Speak Free Talk tasks; ELSA Meeting and Interview Coach |
| 13 | **"How clear was that?" self-rating** | Occasionally rate a clip 1 to 5 before seeing the score, and see your calibration improve | **Emerging** ([Saito 2020](https://discovery-pp.ucl.ac.uk/10093540/3/Saito_LID2020.pdf)) | Not found in apps |
| 14 | **Hands-on micro-interactions** | Drag a stress dot onto the right syllable or a pause marker into a sentence, then hear the result | **Emerging/Practice** | Brilliant's interactive explanations and Rive animations |
| 15 | **Share a clip with a buddy or coach** | Send a private moment to a trusted colleague or tutor for a reaction | **Moderate**: peer g 0.89 vs alone 0.44, few studies | Busuu's native-speaker corrections |
| 16 | **Fading support** | Drills move from full coach guidance to light cues to a solo run as accuracy rises | **Emerging/Practice** | Headspace guided, semi-guided and unguided |

### Avoid these

| Pattern to avoid | Why |
|---|---|
| An "accent score" or "native-like %" | Contradicts the intelligibility evidence and CEFR-CV 2020; raises anxiety |
| All seven scores shown at equal weight on one screen | Breaks the coherence and signalling principles; buries the one fix that matters |
| Showing the correct version first, or a red mark alone | That is the weaker recast/indirect feedback |
| Raw spectrograms by default | No evidence they help non-experts; pitch lines already need training |
| Autoplaying narration or celebration sounds | WCAG violation, blocked by browsers, widely disliked |
| Public leaderboards and XP for activity | Anxiety for weaker speakers; rewards "showing up" over improving |
| A level that jumps after one meeting | Scores are noisy; erodes trust with professionals |
| Forced Socratic questioning with no "show me" | Khanmigo's drop-off |
| An avatar that can't be turned off | A recurring complaint about Praktika |

**One product dependency to flag.** Talk's README says audio is deleted after analysis and only transcripts and scores are kept. Patterns 1, 2, 10 and 13 all depend on replaying the user's own voice. Talk will need to keep short clips around flagged moments. That should be opt-in, private by default, auto-expiring, and stated plainly, following the Teams "viewable only by you" model.

---

## 6. Three mockup directions to choose between

All three use the same core loop (patterns 1 to 5). They differ in what sits at the centre of the home screen and how the user is led through the day.

### Direction A: "The Climb"

**Core idea.** Progress is the hero. The user sees a mountain or ladder of workplace milestones and climbs it a few minutes a day. Meetings act as "evidence" that moves them up. Closest to Duolingo and Brilliant.

| Screen | Sketch |
|---|---|
| **Home / level** | A tall vertical ladder in soft illustration fills most of the screen. Steps are CEFR "+" levels, each with a workplace scenario icon (handshake, status board, presentation, gavel). A "You are here" marker sits on B1+, with a ring meter showing 62% to B2. Below it: "You can: explain a process to a colleague. Next: present a proposal." One big button: "Today's climb: 6 min". Equivalents ("about IELTS 6.0") open on tap |
| **Lesson** | A short path of 4 to 5 nodes (listen, tap, say, retell). Each node is a Brilliant-style interaction: drag the stress dot, tap the word you heard, say the line. A small celebration animation plays at the end, and the ladder marker nudges up |
| **Pronunciation drill** | The word is large in the centre, with a speaker icon and a mic button. After you speak, the word lights up sound by sound (green, plus amber for the weak sound). Tap amber to see a mouth tip and your clip vs the model. "Try again" sits beside it |
| **Meeting review** | "Your standup added evidence" card. Three moment cards are stacked. Completing them fills a segment of the meter. Report tiles are collapsed below |

**Trade-offs.** Best for habit and for visible motivation, using the goal-gradient effect and near milestones. Easiest to grasp at a glance. Risks: it can feel game-like or childish to senior professionals. It puts score noise front and centre, since a big meter that wobbles is worse than none. It also leans on the less-proven parts of gamification. The best fit is users preparing for a target level such as B2 for a job or visa.

### Direction B: "Replay Studio"

**Core idea.** Your own speech is the hero. Home is a feed of your recent meetings and practice, each shown as a waveform strip with coloured markers where something worth hearing happened. Learning is built from your clips. Closest to Gong and Yoodli, with ELSA-style sound drills, and the most "Talk-only" direction.

| Screen | Sketch |
|---|---|
| **Home / level** | Top: a compact level badge ("B1+ · Independent speaker", tap to open the ladder) and a Clarity meter with a 4-week trend line. Below: a feed of meetings ("Tue standup · 3 moments") as waveform strips with 2 to 3 coloured pins. A "Today" pill opens the 5-minute review stack |
| **Lesson** | Built from your own clips: "In Tuesday's standup you said *thought* three times." Play your three clips in a row, see the target sound highlighted, then do a short drill with the same words. Model audio comes from several voices |
| **Pronunciation drill** | Split view. Top shows your recording as a waveform with the transcript beneath and the weak sound underlined. Bottom shows the model. Two big play buttons, "You" and "Model", plus a mic for the retry. An optional "pitch" toggle overlays intonation lines with a shape goal ("drop at the end") |
| **Meeting review** | A full-width timeline of the meeting with your speaking turns as blocks and pins on flagged moments. Tapping a pin opens a moment card: clip, karaoke transcript, "Spot it?", reveal, retry. Underneath: tiles for pace, longest monologue, talk share and "answered the question?", each with a green target band. "What went well" comes first |

**Trade-offs.** Strongest evidence fit: guided self-review, delayed explicit feedback, real-speech transfer, and contiguity. Also the strongest differentiation, since no competitor centres replay of real meetings. Risks: it requires keeping audio clips, which is a privacy and storage change from today's "delete after analysis". It is denser and more analytical, so it suits detail-oriented users better than anxious beginners. It also has less built-in daily pull than A, because it depends on the user having meetings. The best fit is busy professionals who want feedback on the meetings they already attend.

### Direction C: "Coach in Your Ear"

**Core idea.** A warm voice is the hero. Talk works like a personal coach on a call. One button starts a short guided session in which the coach talks you through yesterday's highlights, drills you and fades support over time. Closest to Headspace, Pimsleur and Duolingo's Lily.

| Screen | Sketch |
|---|---|
| **Home / level** | A calm, near-empty screen. A coach portrait or soft animated orb sits above one large button: "Start today's session · 6 min". A one-line spoken-and-captioned brief reads "Your 'th' was clearer in yesterday's call. Today: questions that rise at the end." The level is a thin horizontal ladder at the bottom with a marker, and opens on tap |
| **Lesson** | Audio-led, like a guided session. The coach explains in one or two sentences over a single animated visual, such as a pitch line drawing itself in sync. Steps fade from guided ("repeat after me") to semi-guided (a cue only) to solo. Captions stay one tap away |
| **Pronunciation drill** | Mostly hands-free: "Listen... which did you hear, *ship* or *sheep*?" then "Now you say it." A large pulsing mic shows your turn, Babbel-style. Visual feedback is minimal (one coloured word), with the coach giving a short spoken cue |
| **Meeting review** | A 2-minute spoken "debrief". The coach plays three of your clips, says what went well, then asks you to retry one. A visual moment list mirrors the audio for scanning later |

**Trade-offs.** The lowest-reading direction, and the best match for the modality, personalisation and voice principles. Works on a commute and feels least like a test, which helps with anxiety. Risks: unusable at a desk without a strong Silent mode. Hard to scan, because you can't glance at audio. Everything depends on voice quality, since a robotic voice undermines the voice principle. Coach chatter can feel slow to experienced users. Some users dislike being pushed into calls, as the reaction to Duolingo's Lily shows ([The Language of Being](https://thelanguageofbeing.substack.com/p/no-duolinguo-i-dont-want-to-video)). The best fit is less confident speakers and mobile-first users.

### Side-by-side

| | A: The Climb | B: Replay Studio | C: Coach in Your Ear |
|---|---|---|---|
| Hero | Level ladder | Your meetings | Coach voice |
| Evidence fit | Moderate | **Strongest** | Strong (multimedia), weaker on scanning |
| Differentiation | Low (Duolingo-like) | **High** | Medium |
| Reading load | Low | Medium | **Lowest** |
| Office-friendly | Yes | Yes | Needs Silent mode |
| Build effort | Medium | High (clip storage, timeline) | High (voice quality, session scripting) |
| Main risk | Feels gamey; noisy meter | Privacy; density | Slow; unscannable |

**Recommendation.** Build B's meeting review and drill screens as the core, since that is where the evidence and Talk's uniqueness meet. Use A's ladder as the level view, opened from a compact badge. Borrow C's guided daily session as the "Today" button and as Hands-free mode. This hybrid keeps the strongest-evidence loop at the centre and still gives a glanceable sense of progress and a low-reading path.

---

## Conclusion

The research reframes what "graphical and audio-first" should mean for Talk. The goal isn't fewer words for their own sake. The goal is to put the user's own voice, the exact word and the retry in the same place at the same moment. Synced sound and visuals, prompts that make people self-correct, and short segmented moments each carry some of the largest effects in learning research. The written target word stays, because it helps people map sound to meaning. Coach explanations shrink to one spoken sentence. What competitors get wrong is not scoring but closing the loop. They score a conversation, give a thin summary, and never turn the mistakes into tomorrow's practice. Talk already has meeting analysis, sound-level scores and lesson generation, so it can own that loop.

Two uncertainties should shape how the owner proceeds. First, much of the market evidence is vendor-run, and no independent benchmark of any app's scorer exists. Talk's scores will be noisy too, so the design should favour trends, patterns and "evidence added" over single numbers that can drop. Second, the five-week lag before pronunciation gains appear means the first month is a retention problem, not a learning one. Early screens should celebrate specific, personal wins and practice consistency rather than level jumps. The cheapest test is to prototype the meeting moment card with five users, using clips from their own calls. If they replay, retry and come back for the next meeting, the rest of the redesign has a foundation.
