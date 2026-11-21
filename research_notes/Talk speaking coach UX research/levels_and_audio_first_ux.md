# Making speaking levels intuitive, and audio-first / low-reading UX

Scope: (1) how to tell a non-expert adult or professional "where I am and what's next" with a speaking level (CEFR, CEFR Companion Volume, IELTS, Pearson GSE, Duolingo English Test, Cambridge English Scale, ACTFL), how tests and apps show a score with its meaning, and what behavioural research says about showing progress; (2) audio-first and low-reading interface patterns, accessibility, and how to balance audio with text for office users who can't play sound. Researched November 2026. Note: coe.int pages returned HTTP 403 to the fetcher, so verbatim CEFR Companion Volume speaking descriptors could not be retrieved (see Gaps).

## Q1. What visual metaphors make a proficiency scale instantly understandable, and how do major tests/apps present a score with its meaning?

### Takeaway
Every major framework pairs a number or code with a plain-language label and a "can do" sentence: CEFR's Basic/Independent/Proficient user, IELTS's "Competent user", ACTFL's Novice to Superior. Each also puts the score on one continuous vertical or horizontal scale against CEFR bands: Cambridge's 80–230 ladder, GSE 10–90, DET 10–160. Pearson's own explainer uses a mountain-climb and GPS-with-mileage-signs metaphor. The most intuitive presentation is a single scale with named bands, the learner's position marked, and a one-line can-do statement for "now" and "next".

### Cited Findings
**CEFR (Council of Europe)**
- The CEFR groups six levels into three bands with lay labels: A = "Basic user", B = "Independent user", C = "Proficient user". — [Wikipedia: CEFR](https://en.wikipedia.org/wiki/Common_European_Framework_of_Reference_for_Languages)
- The global-scale descriptors are written as "Can…" statements. Examples: A1 "Can introduce themselves to others and can ask and answer questions about personal details"; B1 "Can deal with most situations likely to arise while travelling in an area where the language is spoken"; C2 "Can understand with ease virtually everything heard or read." — [Wikipedia: CEFR](https://en.wikipedia.org/wiki/Common_European_Framework_of_Reference_for_Languages)
- The CEFR Companion Volume (CEFR-CV, 2020) adds descriptors for online interaction, mediation, plurilingual/pluricultural competence and sign language. It refines existing descriptors and removes native-speaker standards. — [Wikipedia: CEFR](https://en.wikipedia.org/wiki/Common_European_Framework_of_Reference_for_Languages)
- CEFR-CV 2020 replaced the single 2001 phonological control scale with three scales: overall phonological control, sound articulation, and prosodic features (stress and intonation). The overall scale "foregrounds intelligibility" rather than accent. — [Piccardo, The new scale for phonological control (CoE)](https://rm.coe.int/the-new-scale-for-phonological-control-piccardo-/1680788b29); [Univ. of Łódź analysis of CEFR-CV phonological control](https://www.czasopisma.uni.lodz.pl/kpc/article/view/18118)
- Commentators say the old scale reinforced the belief that an accent signals poor phonological control. The 2020 revision was meant to address that. — [Edizioni Ca' Foscari, ELF and pronunciation testing](https://edizionicafoscari.it/en/edizioni4/riviste/elle/2021/3/english-lingua-franca-new-parameters-for-the-teach/)
- C2 phonology descriptor (as quoted): "Can employ the full range of phonological features in the target language with a high level of control". — [Wikipedia: CEFR](https://en.wikipedia.org/wiki/Common_European_Framework_of_Reference_for_Languages)

**Pearson Global Scale of English (GSE)**
- GSE is a 10–90 scale aligned to the CEFR. It describes what a learner can do at each point, including within a CEFR level. — [Pearson GSE mapping booklet](https://www.pearson.com/content/dam/one-dot-com/one-dot-com/english/SupportingDocs/GSEMappingBooklets/PearsonEnglishInteractive-Level1-GSE-mappingbooklet.pdf)
- GSE-to-CEFR bands: below A1 10–21; A1 22–29; A2 30–35; A2+ 36–42; B1 43–50; B1+ 51–58; B2 59–66. Above B2, the source table was not captured. Pearson courses state ranges such as "A1 to C1 (24–84 on the GSE)". — [Pearson: Aligning PISA 2025 framework and GSE](https://www.pearsoncanadaschool.com/content/dam/websites/pearson-canada-school/assets/documents/literacy/gse/aligning-2025-pisa-framework-and-GSE.pdf); [Pearson GSE Alignment to other scales](https://www.pearson.com/content/dam/one-dot-com/one-dot-com/english/TeacherResources/GSE/GSE-Alignment-other-scales.pdf)
- Pearson's explainer uses a mountain metaphor: "100 metres near 5,000 m takes far more effort than 100 metres of gentle foothill". It also uses a GPS metaphor: learners need to know where they are, where they're going and how to get there, with regular "mileage signs". — [Pearson blog: Does progress in English slow as you get more advanced?](https://www.pearson.com/languages/zh-hk/community/blogs/does-english-get-harder-as-you-advance-5-25.html)
- No Pearson material describing a "thermometer" visual was found. Pearson decks show a chart of cumulative study hours rising across CEFR levels, with GSE as the finer overlay. — [Pearson: Granular insight into learner assessment (Languages Canada deck)](https://languagescanada.ca/web/default/files/users/jtannous@languagescanada.ca/Granular%20Insight%20into%20Learner%20Assessment%2C%20Progress%20and%20Performance_Pearson.pdf)

**Cambridge English Scale**
- A single score range from 80 to 230 reports results across all Cambridge English exams. The diagram is a vertical ladder with CEFR bands alongside (roughly A1 100–119, A2 120–139, B1 140–159, B2 160–179, C1 180–199, C2 200–230). — [Cambridge: Methodology behind the Cambridge English Scale](https://www.cambridgeenglish.org/images/177867-the-methodology-behind-the-cambridge-english-scale.pdf); [Cambridge English Scale full range](https://www.cambridgeenglish.org/Images/286293-cambridge-english-scale-full-range.pdf)
- IELTS keeps its own 9-band reporting but is mapped to the Cambridge Scale. Examples: IELTS 5.5 ≈ 162, 6.0 ≈ 169, 6.5 ≈ 176, 7.0 ≈ 185, 7.5 ≈ 191. — [Cambridge: Comparing scores to IELTS](https://www.cambridgeenglish.org/Images/461626-cambridge-english-qualifications-comparing-scores-to-ielts.pdf)

**IELTS**
- Each IELTS band has a lay "user" label. Band 6 is "Competent user": "generally has an effective command of the language despite some inaccuracies, inappropriate usage and misunderstandings; can use and understand fairly complex language, particularly in familiar situations." — [British Council: Understand your IELTS scores](https://takeielts.britishcouncil.org/find-out-about-results/understand-your-ielts-scores)

**Duolingo English Test (DET)**
- Scores run 10–160 in steps of 5. The overall score is the average of four subscores (Listening, Speaking, Reading, Writing), each also 10–160, rounded up to the nearest 5. — [DET Scoring Guide for Teachers (2026)](https://englishtest-static.duolingo.com/media/resources/DET_Scoring%20Guide%20for%20Teachers%20(2026).pdf)
- Subscore naming conflicts across sources. Older and third-party sources describe integrated subscores (Literacy, Comprehension, Conversation, Production). The 2026 official guide lists the four skills. — [Duolingo blog: Subscores](https://blog.englishtest.duolingo.com/subscores-improving-how-we-report-duolingo-english-test-results-2/); contradicted by [DET Scoring Guide 2026](https://englishtest-static.duolingo.com/media/resources/DET_Scoring%20Guide%20for%20Teachers%20(2026).pdf)
- DET aligns to the CEFR. The B1 band is 60–95, per Duolingo. Commonly cited bands (third-party, unverified): A1/A2 10–55, B2 100–125, C1 130–150, C2 155–160. A CIOL-validated standard-setting study (ACS Ventures with Anthony Green) mapped subscores to CEFR and found some flexibility in thresholds. — [Duolingo blog: DET aligned with CEFR](https://blog.englishtest.duolingo.com/duolingo-test-aligned-with-cefr/); [CIOL-validated DET–CEFR alignment](https://www.ciol.org.uk/sites/default/files/DET-CEFR-Alignment-CIOL-Validated.pdf)

**ACTFL**
- The ACTFL Guidelines have five major levels: Novice, Intermediate, Advanced, Superior, Distinguished. Novice, Intermediate and Advanced each split into Low/Mid/High. The ACTFL Rating Scale, shown as the well-known inverted pyramid, uses four major levels (no Distinguished). — [ACTFL OPI Familiarization Guide 2020](https://www.actfl.org/uploads/files/general/OPI-Familiarization-Guide-2020-1.pdf)
- Speaking levels in lay terms: Novice handles short, rehearsed messages on familiar topics. Intermediate manages basic social and transactional situations. Advanced takes part in a wide range of conversations, including work and community topics. Superior "can explain complex subjects, defend their opinions" on concrete and abstract topics. The UMN page cites the 2024 Guidelines. — [Univ. of Minnesota: ACTFL level descriptions](https://cla.umn.edu/language-center/students/language-testing/actfl-testing/actfl-level-descriptions)

### Inferences
- Common pattern: number → band code → lay label → one "can" sentence. Example: "GSE 52 · B1+ · Independent user · You can handle most everyday work conversations; next: give a structured opinion in a meeting." A layperson needs the label and sentence. The number mainly shows movement.
- A vertical ladder or climb (Cambridge Scale, Pearson's mountain) fits the reality that each step gets harder. A journey/GPS metaphor fits "what's next". An inverted pyramid (ACTFL) conveys "higher = broader and harder" but is less familiar to laypeople.
- Showing the intelligibility-focused phonology scale (CEFR-CV 2020) rather than "native-like accent" avoids discouraging professionals. Frame pronunciation feedback as "easy to understand", not "accent-free".
- Showing several scales side by side (CEFR + GSE + IELTS equivalents) helps professionals map to job or visa requirements. Equivalences are approximate and should be labelled that way.

### Gaps
- Verbatim CEFR-CV 2020 speaking scales (overall spoken production, overall spoken interaction, spoken fluency, phonological control at each level) could not be fetched: coe.int returned 403. The source is the CEFR Companion Volume PDF at [rm.coe.int/16809ea0d4](https://rm.coe.int/16809ea0d4), which the report writer should cite directly.
- Full IELTS band labels 0–9 not captured (the fetch timed out). Only Band 6 "Competent user" is verified here.
- GSE-to-CEFR cut points above B2 (B2+, C1, C2) not captured.
- No sourced screenshots or descriptions were found of how Pearson score reports or Duolingo apps visually render the scale (bar vs ladder). The "thermometer" claim is unverified.
- No independent usability study was found comparing ladder vs map vs progress-bar metaphors for proficiency.

## Q2. How fine-grained should progress be to keep adults motivated (GSE 10–90 vs 6 CEFR bands)? What evidence supports it?

### Takeaway
CEFR bands are too coarse to show short-term gains: a learner can finish a whole course "still B1". Effort per band also grows at higher levels, which drives the "intermediate plateau". Pearson's case for the 10–90 GSE is that it shows gains within a band. Behavioural research supports making progress visible and near-goal: the goal-gradient effect and the endowed/illusionary progress effect show people speed up and persist more as they near a goal, even an artificially closer one. Best practice is a coarse destination (CEFR band, plus the "+" sub-bands) with a fine-grained progress meter toward the next band.

### Cited Findings
- CEFR bands are wide enough that a learner can start and finish a course at B1 while having improved. GSE's 10–90 scale lets learners see gains within a CEFR level. — [Pearson blog: Does progress slow as you advance?](https://www.pearson.com/languages/zh-hk/community/blogs/does-english-get-harder-as-you-advance-5-25.html)
- Effort rises with proficiency even though bands look equal-width, so many learners stall on an "intermediate plateau" and give up. Pearson recommends showing every incremental gain with tools that capture small improvements. — [Pearson blog](https://www.pearson.com/languages/zh-hk/community/blogs/does-english-get-harder-as-you-advance-5-25.html)
- "A more granular scale enables us to demonstrate progress over a shorter period of time." — [Pearson: Granular insight into learner assessment](https://languagescanada.ca/web/default/files/users/jtannous@languagescanada.ca/Granular%20Insight%20into%20Learner%20Assessment%2C%20Progress%20and%20Performance_Pearson.pdf); [Pearson GSE for educators](https://www.pearson.com/languages/en-au/why-pearson/the-global-scale-of-english/educators.html)
- Cumulative guided-learning hours per CEFR level, from Cambridge Assessment (English): A1 90–100; A2 180–200; B1 350–400; B2 500–600; C1 700–800; C2 1,000–1,200. The gap per level roughly doubles from about 100 to about 200+ hours. — [Wikipedia: CEFR (citing Cambridge, Goethe, Alliance française)](https://en.wikipedia.org/wiki/Common_European_Framework_of_Reference_for_Languages)
- **Goal-gradient effect:** In a real café reward programme, customers bought coffee more often as they neared a free coffee. Users rating songs for rewards visited more often, rated more songs per visit and persisted longer as they neared the reward. A stronger tendency to accelerate predicted greater retention and faster re-engagement. — [Kivetz, Urminsky & Zheng 2006, JMR 43:39–58 (Columbia PDF)](https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf); [Columbia summary](https://business.columbia.edu/insights/chazen-global-insights/goal-gradient-hypothesis-resurrected-purchase-acceleration)
- **Illusionary progress:** A 12-stamp card with 2 pre-filled bonus stamps led to faster completion of the 10 required purchases than a standard 10-stamp card (median 10 vs 15 days). Rival explanations such as sunk cost were ruled out. — [Kivetz, Urminsky & Zheng 2006](https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf)
- **Endowed progress (Nunes & Drèze 2006, J. Consumer Research 32(4):504–512):** Car-wash customers got either an 8-stamp card or a 10-stamp card with 2 pre-filled. Both needed 8 more washes. The pre-filled group completed at nearly twice the rate. This is a secondary source; exact completion percentages were not verified against the original paper in this session. — [Renascence: Endowed progress effect (secondary)](https://www.renascence.io/us/behavioral-biases/endowed-progress-effect)

### Inferences
- Use two layers: a stable, meaningful band (CEFR with "+" sub-levels, about 11 steps from Pre-A1 to C2) as the "where I am" headline, plus a fine meter (GSE-like 10–90 points, or a percentage to the next band) as the "it's moving" signal. Six bands alone will feel static for months at B1/B2, given the 150–200+ hours per band.
- Endowed progress can be used honestly. Credit the user's placement assessment as starting progress ("You're already 40% of the way to B2"). Avoid fake pre-filled progress, which would undermine trust with professionals.
- The goal-gradient effect says to show the nearest milestone, not the distant C1. Splitting a band into named sub-goals (for example, workplace scenarios mastered) creates repeated "near-goal" moments.
- Because higher-band gains are slower, the interface should set expectations ("B2 → C1 takes most people 100–200 hours of practice"). That way slower movement isn't read as failure, which is Pearson's plateau point.

### Gaps
- No peer-reviewed study was found that directly compares learner motivation or retention between a 6-band CEFR display and the GSE 10–90 display. Pearson's claims are vendor-authored.
- The Nunes & Drèze primary paper was not fetched. Exact completion rates should be checked against the JCR article.
- No research was found on the downside of over-granular scores, such as measurement noise making scores drop between sessions. This matters for a speaking coach, since automated speaking scores fluctuate, and is worth flagging.

## Q3. What are best practices for voice-guided, low-reading interfaces, and pitfalls (autoplay annoyance, accessibility)?

### Takeaway
Research with low-literacy users (Medhi/Toyama at Microsoft Research India; Google Next Billion Users) supports voice feedback, semi-abstract graphics, consistent help, large one-tap voice entry, short spoken output and linear navigation. Mixing audio and visuals can confuse some users. Autoplaying sound is widely disliked and is regulated by WCAG 1.4.2 (pause/stop for any audio over 3 seconds). Motion should respect prefers-reduced-motion (WCAG 2.3.3). Office users need silent equivalents: captions, transcripts, and explicit "can't listen / can't speak now" modes like Duolingo's.

### Cited Findings
**Low-literacy and voice-first research**
- Text-free UIs, designed ethnographically with illiterate domestic workers in Bangalore, confirmed the need for semi-abstracted graphics and voice feedback. A consistent help feature had been overlooked by earlier work. — [Medhi, Sagar & Toyama, Text-Free UIs (ITID 2007)](https://ocw.mit.edu/courses/mas-965-nextlab-i-designing-mobile-technologies-for-the-next-billion-users-fall-2008/8ccecb3eacd514b7ea0255f5158de907_MITMAS_965F08_medhi2007.pdf); [Microsoft Research project page](https://www.microsoft.com/en-us/research/?p=160568)
- In a study of 200 illiterate participants comparing text, drawings, photos, animations and video, each with or without voice annotation, voice annotation generally sped comprehension. But bimodal audio-visual information could be confusing. — [Medhi et al., CHI 2009 (MSR PDF)](https://microsoft.com/en-us/research/wp-content/uploads/2016/02/medhi_chi2009.pdf)
- Non-text mobile interfaces greatly outperformed their textual counterparts in both studies. — [Medhi et al., ACM TOCHI 2011](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ToCHI2711_Medhi.pdf)
- Textual literacy correlates with Raven's test scores, and both predict ability to navigate UI hierarchies, even text-free ones. Deep menus hurt low-literacy users regardless of icons. — [Medhi et al., CHI 2013 (n=60)](https://www.microsoft.com/en-us/research/?p=287)
- **Google NBU voice-first playbook:**
  - Make voice discoverable with simple, industry-standard icons (not "'50s-style microphones") that take up more screen space and need no more than one tap.
  - Shorten readback into short, plain sentences.
  - Handle pauses for breathing and thinking, and code-switching.
  - Users blame themselves ("it couldn't understand my accent") and give up after a few failures.
  - New users fear sounding uneducated or being overheard in crowded places.
  - 42% of the global population (50% in APAC) have recently voice-searched (Statista, as cited).
  — [Google: How to help people navigate the internet, voice-first (2021)](https://blog.google/technology/next-billion-users/voice-users-playbook/)
- **NN/g on lower-literacy users:**
  - They read word-by-word, have a narrow field of view and lose their place when scrolling.
  - Recommendations: about 6th-grade reading level on key pages, main point first, single column, linear navigation, and no moving or changing text.
  - Rewriting a site raised lower-literacy task success from 46% to 82% and higher-literacy success from 68% to 93% (n=50, p<.05). Simplification helped everyone.
  - About 43% of US adults have low literacy (NAAL).
  — [NN/g: Writing for lower-literacy users](https://www.nngroup.com/articles/writing-for-lower-literacy-users/)
- The UNESCO–Pearson *Guidelines for Designing Inclusive Digital Solutions and Developing Digital Skills* (2018), drawn from 14 case studies, set six guidelines: design with users around their needs and context; build on users' digital skills; make content clear and relevant for low-skilled, low-literate users; choose suitable media and tailor interfaces; offer initial and ongoing support; monitor and iterate. — [UNESCO–Pearson guidelines (PDF via INEE)](https://inee.org/sites/default/files/resources/265537eng.pdf); [UNESCO initiative page](https://en.unesco.org/themes/literacy-all/pearson-initiative/guidelines)

**Autoplay and sound pitfalls**
- WCAG 2.x SC 1.4.2 Audio Control (Level A): audio that plays automatically for more than 3 seconds needs a way to pause/stop it or a volume control independent of system volume. — [Universal Design Ireland: Take care with video, audio, animation](https://universaldesign.ie/communications-digital/web-and-mobile-accessibility/web-accessibility-techniques/design-accessible-digital-content-introduction-and-index/ensure-images-video-and-audio-are-accessible-to-everyone/take-extreme-care-when-designing-for-video-audio-and-animati)
- Autoplay audio can conflict with screen readers and frustrate text-to-speech users. — [BOIA: Why autoplay is an accessibility no-no](https://boia.org/blog/why-autoplay-is-an-accessibility-no-no)
- A 2016 Consumer World survey found 92.3% of web users find autoplay "annoying" and 76% try to silence it immediately. This is an older vendor-cited stat. — [BOIA](https://boia.org/blog/why-autoplay-is-an-accessibility-no-no)
- Since 2018, Chrome allows autoplay only when muted, when there's no audio, or after the user interacts. — [Blue Billywig: To autoplay or not](https://www.bluebillywig.com/blog/to-autoplay-or-not-to-autoplay/); [Digiday](https://digiday.com/media/its-an-autoplay-world-you-just-live-in-it/)
- NN/g reportedly finds unexpected motion or sound among the fastest ways to create a negative first impression. This is a secondhand attribution, not verified on nngroup.com. — [ReelFlow (secondary)](https://www.reelflow.com/insights/should-videos-autoplay-on-our-website)

**Motion**
- WCAG 2.3.3 Animation from Interactions (AAA): motion triggered by interaction can be disabled unless essential. Sufficient technique C39 uses the CSS prefers-reduced-motion query. — [W3C Understanding SC 2.3.3](https://w3c.github.io/wcag/understanding/animation-from-interactions.html)
- Avoid a blunt global `animation: none` under reduced-motion. It can break functional indicators such as spinners and progress bars. — [Deque: 2.3.3](https://dequeuniversity.com/resources/wcag2.1/2.3.3-animations-from-interactions); [summary of sources in search results, e.g. a11y-collective](https://www.a11y-collective.com/blog/wcag-animation/)

**Silent contexts (offices)**
- Duolingo offers "Can't listen now", which skips listening exercises for a period without penalty. A matching "Can't speak now" exists for speaking. Third-party reports say each skip lasts 15 minutes, and an undo for accidental speaking skips was rolling out in August 2026. — [Duolingo blog: Learning with hearing aids](https://blog.duolingo.com/learning-with-hearing-aids/); [Android Authority (Aug 2026)](https://androidauthority.com/duolingo-undo-skip-speaking-button-3696590); [TV Tropes (low-authority)](https://www.tvtropes.org/pmwiki/pmwiki.php/VideoGame/Duolingo)
- The Speak app offers a "Hands-free mode" and an "I can't speak" mode. — [Speak help center](https://help.speak.com/en/articles/7969186-what-are-hands-free-mode-and-i-can-t-speak-mode)
- Most mobile video is watched muted (a figure of about 75% is reported). Captions increased view time about 12% (Facebook) and comprehension 56% (Sharethrough experiment). These are marketing-industry figures. — [Digiday: 75% watch on mute](https://digiday.com/media/75-percent-of-people-watch-mobile-videos-on-mute); [Skyword: Marketing on mute](https://skyword.com/contentstandard/marketing-on-mute-the-case-for-silent-video-and-captioning-in-video-content)

### Inferences
- Default: narration ready but not autoplaying with sound on first load. Play on tap, or autoplay only after the user opts in ("Turn on voice guide"). Remember the choice per device. Any autoplay over 3 seconds must have a visible pause/mute (WCAG 1.4.2).
- Always pair narration with a short on-screen caption or transcript at about a 6th-grade level, in a single column. For non-native readers, text and audio together aid comprehension. Medhi's finding that bimodal input can confuse illiterate users applies less to literate non-native professionals, but the text should mirror the audio, not compete with it.
- Offer explicit context modes: "Can't listen now" (captions and text prompts only), "Can't speak now" (type or skip speaking, or queue it for later), and "Hands-free". This handles the office case without a penalty.
- A big one-tap mic button is the main action. Short spoken feedback should be one or two sentences. Error messages should take the blame off the user ("I didn't catch that – try again a bit closer to the mic") to counter self-blame and drop-off.
- Keep navigation linear (next scenario, next step) rather than deep menus, per Medhi CHI 2013 and NN/g. Honour prefers-reduced-motion for celebratory animations, but keep functional progress indicators.

### Gaps
- No ITU-specific guidance on voice or low-literacy UI was found in this session. Only the UNESCO–Pearson guidelines were found, and their full text was not read.
- No first-party NN/g article on autoplay or audio was retrieved. The NN/g claim is secondhand.
- No CHI research was found specifically on audio-first UX for literate non-native professionals in workplaces. Most low-literacy evidence comes from emerging-market, low-literacy populations and transfers only partly.
- WCAG captions/transcripts criteria (1.2.x) were not separately fetched. For prerecorded media, standard requirements are captions (1.2.2, A) and an audio description or media alternative (1.2.3/1.2.5); verify on w3.org.

## Q4. How to translate can-do statements into concrete workplace scenarios for professionals?

### Takeaway
The frameworks already use functional, situation-based language that maps to work. CEFR B1 is "deal with most situations… while travelling". ACTFL Advanced covers "work and community topics". ACTFL Superior can "explain complex subjects, defend opinions". IELTS Band 6 handles "fairly complex language, particularly in familiar situations". Each band can be rewritten as one or two concrete workplace tasks. GSE's learning objectives at each point give the granular "next can-do". No authoritative, published band-to-workplace-task mapping was found, so any such mapping would be a product design choice.

### Cited Findings
- The CEFR global scale is phrased as functional "Can…" statements tied to situations (A1 personal details, B1 travel situations, C2 understanding virtually everything). — [Wikipedia: CEFR](https://en.wikipedia.org/wiki/Common_European_Framework_of_Reference_for_Languages)
- The CEFR-CV adds mediation and online interaction descriptors, relevant to professional tasks like relaying information between colleagues and video calls. — [Wikipedia: CEFR](https://en.wikipedia.org/wiki/Common_European_Framework_of_Reference_for_Languages)
- ACTFL Advanced speakers take part in a wide range of conversations, including work and community topics. Superior speakers explain complex subjects and defend opinions on concrete and abstract topics. — [UMN: ACTFL level descriptions](https://cla.umn.edu/language-center/students/language-testing/actfl-testing/actfl-level-descriptions)
- GSE identifies what a learner can do at each point on the 10–90 scale. Pearson publishes learning objectives (including adult/professional sets) mapped to GSE values for that purpose. — [Pearson GSE learning objectives & resources](https://www.pearson.com/english/about-us/global-scale-of-english/learning-objectives-and-resources.html); [Pearson white paper: Developing GSE learning objectives](https://www.pearson.com/content/dam/one-dot-com/one-dot-com/english/TeacherResources/GSE/GSE-WhitePaper-Developing-LOs.pdf)
- IELTS Band 6 ("Competent user") can use fairly complex language "particularly in familiar situations". This gives a natural workplace reading: routine meetings are fine, while unfamiliar or high-stakes ones are harder. — [British Council: Understand your IELTS scores](https://takeielts.britishcouncil.org/find-out-about-results/understand-your-ielts-scores)
- Real-world benchmarks professionals encounter: IELTS 6.5 ≈ Cambridge 176 (B2), IELTS 7.0 ≈ 185 (C1). These are approximate. — [Cambridge: Comparing scores to IELTS](https://www.cambridgeenglish.org/Images/461626-cambridge-english-qualifications-comparing-scores-to-ielts.pdf)

### Inferences
- The scenario ladder below is a design proposal, inferred from the descriptors above. It is not a published standard.
  - A2: introduce yourself and your role; make small talk before a call.
  - B1: give a status update on familiar work; ask for clarification in a meeting.
  - B1+: explain a process to a colleague; handle a routine customer call.
  - B2: present a short proposal and answer follow-up questions; disagree politely.
  - C1: lead a meeting, steer the discussion, negotiate; handle unexpected questions.
  - C2: persuade senior stakeholders; nuanced, spontaneous discussion of abstract strategy.
- Show the learner's band as "You can: [current scenarios]" and "Next: [one scenario]". This converts an abstract code into a concrete goal, and the next scenario is the goal-gradient target.
- Tie scores to external requirements users care about, such as job postings asking for B2/C1, or IELTS 6.5/7 for visas and roles. Present these as approximate equivalences with a clear caveat.
- For the phonology dimension, frame workplace goals as "colleagues understand you first time" (intelligibility, per CEFR-CV 2020), not accent reduction.

### Gaps
- The Council of Europe's own work-domain descriptors and the CEFR-CV illustrative examples for occupational settings were not retrieved (403 on coe.int).
- Pearson's GSE Professional English learning objectives were not opened, so no specific objective text or GSE values for workplace tasks can be cited.
- No validated study was found on how employers interpret CEFR levels in job ads (for example, what "B2 required" means in practice). This would strengthen the "real-world equivalents" framing.
