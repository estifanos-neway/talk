# Skill taxonomy and learner model for an adaptive speaking curriculum

Scope: which skill frameworks Talk can use to tag issues (and their licensing), how to group pronunciation, grammar and discourse issues into teachable skills, and how to turn noisy per-recording evidence into a stable per-user skill model and an updating curriculum. Ends with a proposed taxonomy table and SQLite schema.

Method note: about 18 tool calls. The Council of Europe PDF host (rm.coe.int) returned 403 to both WebFetch and curl, and the PDF papers (Pelánek 2016, Settles & Meeder 2016) came back as unreadable binary, with no PDF text tools on the VPS. Where a claim about those documents rests on search snippets or secondary summaries rather than the primary text, these notes say so.

## Taxonomies: CEFR CV, GSE, English Profile (EGP/EVP), IELTS — structure and licensing

### Takeaway
Use **CEFR Companion Volume (2020) scale names as the top-level skill axes** and the **IELTS four-criterion split as the scoring lens**. Both are public. The CEFR CV is free to quote with attribution. IELTS publishes its descriptors, but they are owned by the IELTS partners. Treat **Pearson GSE** and **Cambridge English Profile (EGP/EVP)** as *reference-only*: they are free to consult, but commercial use needs permission (GSE explicitly; EGP is described as free for *non-commercial* use). Talk should therefore write its own descriptor text and level tags. It can *align* them to CEFR levels but should not copy GSE/EGP/EVP data into the product.

### Cited Findings
- The 2020 CEFR Companion Volume replaced the 2001 phonology scale with three subscales: **Overall phonological control**, **Sound articulation** and **Prosodic features**. Sound articulation covers articulation, accentedness and intelligibility; prosody covers stress/intonation/rhythm and intelligibility — [CoE: phonological competence](https://coe.int/web/common-european-framework-reference-languages/phonological-competence); [Piccardo, CoE presentation on the new phonology scale](https://rm.coe.int/the-new-scale-for-phonological-control-piccardo-/1680788b29)
- The revised phonology scale focuses explicitly on **intelligibility, not a native-speaker norm**, and "removes native-speakerism" from the scale — [CoE: phonology in the classroom](https://www.coe.int/en/web/common-european-framework-reference-languages/phonology-in-the-classroom); [Piccardo presentation](https://rm.coe.int/the-new-scale-for-phonological-control-piccardo-/1680788b29)
- The full descriptors are in CV chapter 5.1 (Communicative language competences), PDF at rm.coe.int/16809ea0d4. I could not retrieve it (HTTP 403) — [CEFR CV 2020 PDF](https://rm.coe.int/16809ea0d4)
- Analyses of the 2016–2020 revision note that the 2001 scale "reinforced the wide-spread belief that accent was a sign of poor phonological control" — [Dislaw journal article on CEFR CV phonology](https://dislaw-journal.uibk.ac.at/ds/article/download/63/59/105); [Kształcenie Polonistyczne Cudzoziemców analysis](https://www.czasopisma.uni.lodz.pl/kpc/article/view/18118)
- **GSE licensing**: Pearson says the GSE may be used in non-commercial contexts (course planning, progress monitoring). "For anyone looking to use the GSE for commercial purposes, please contact us first." Required notice: "The Global Scale of English and its components © Pearson". "Pearson retains ownership of the GSE (including its components) and we reserve the right to update it at any time." — [Pearson: Using the GSE](https://www.pearson.com/languages/why-pearson/the-global-scale-of-english/using-the-gse.html)
- GSE learning-objective PDFs (Adult General English, Adult Academic, Young Learners) and a GSE Grammar Guide for the adult framework are published as downloads, with copyright notices barring reproduction without written permission — [GSE LO Adult General English](https://www.pearsoncanadaschool.com/content/dam/websites/pearson-canada-school/assets/documents/literacy/gse/gse-learning-objectives-adult-general-english.pdf); [GSE Grammar Guide adult](https://www.pearsoncanadaschool.com/content/dam/websites/pearson-canada-school/assets/documents/literacy/gse/gse-grammar-guide-adult-framework.pdf); [Pearson LO resources](https://www.pearson.com/english/about-us/global-scale-of-english/learning-objectives-and-resources.html)
- **English Profile**: the English Grammar Profile is described as publicly available free of charge for *non-commercial* use. EVP access has historically required registration. I found no explicit commercial licence text — [Wikipedia: English Profile](https://en.wikipedia.org/wiki/English_Profile); [Swiss Exams guide to englishprofile.org](https://goethe-pruefungen.swiss-exams.ch/news-blog/how-to-use-the-english-profile-org)
- **IELTS Speaking**: four criteria (Fluency and Coherence, Lexical Resource, Grammatical Range and Accuracy, Pronunciation) across bands 0–9. The same descriptors apply to Academic and General Training. Example anchors: Band 9 "any hesitation is content-related rather than to find words or grammar"; Band 7 "uses less common and idiomatic vocabulary skilfully, with occasional inaccuracies"; Band 4 cannot keep going without noticeable pauses — [IELTS Speaking band descriptors (official PDF)](https://ielts.org/cdn/ielts-downloadable-assets/ielts-guidance-and-support/ielts-guides/ielts-speaking-band-descriptors.pdf); [IDP explainer](https://ielts.idp.com/peru/prepare/article-understanding-the-ielts-speaking-band-descriptors)

### Inferences
- The IELTS four-way split maps almost one-to-one onto Talk's signals: Azure fluency/pace/pauses and fillers go to **Fluency**; LLM explanation clarity goes to **Coherence**; vocabulary range goes to **Lexical resource**; LLM grammar errors go to **Grammatical accuracy**; Azure accuracy and prosody go to **Pronunciation**. Talk needs one more axis IELTS lacks: **Interaction / task fulfilment** (answered the question, handled questions). It corresponds to the CEFR CV interaction scales and to mediation-style descriptors.
- Licensing-safe approach: store `cefr_level` (A2–C2) as an alignment tag on each skill and on each lesson, write all descriptor text in-house, and keep a private (non-shipped) crosswalk to GSE/EGP for content authoring. CEFR levels and scale names are generic and widely used. Verbatim CV descriptors should be quoted with source attribution. Commercial reproduction of large portions should be cleared with the CoE (the GSE Adult LO PDF itself notes that CoE permission is needed for CEFR-derived material, per search snippet).
- The intelligibility-not-nativeness stance of the CV justifies weighting pronunciation issues by **intelligibility impact** (e.g. a /θ/→/s/ substitution matters less than a vowel-length contrast that changes word identity, or missing final consonants that erase grammar endings).

### Gaps
- Exact CV level-by-level descriptor wording for Sound articulation, Prosodic features, Spoken fluency, Grammatical accuracy and Coherence & cohesion: the CoE PDF was blocked (403). The report writer should not quote descriptor text from these notes.
- CoE's formal reproduction policy for the CV (the PDF front matter was unreachable).
- Whether Cambridge licenses EGP/EVP data commercially, and on what terms. No licence text found.
- Exact number of GSE learning objectives (Pearson's page does not state it).

## Pronunciation categories: teachable contrasts, L1 patterns, mapping Azure phoneme scores

### Takeaway
Azure gives everything needed for a contrast-level pronunciation model: phoneme-level accuracy in **IPA**, the top-N candidate phonemes actually heard (`NBestPhonemes`), word `ErrorType`s, and prosody break/monotone tags. Map each (expected phoneme → heard phoneme) pair, plus stress, break and monotone events, onto a fixed set of ~20 teachable categories. Then aggregate per category, not per phoneme.

### Cited Findings
- Azure result fields: `AccuracyScore` (phoneme, syllable, word, full text; higher levels are aggregated from phoneme accuracy), `FluencyScore`, `CompletenessScore` (ratio of pronounced words to reference text; full-text level), `ProsodyScore` ("stress, intonation, speaking speed, and rhythm"; full-text level), `PronScore` (weighted combination) — [Microsoft Learn: Use pronunciation assessment](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment)
- `ErrorType` values cover mispronunciation, omission and insertion (miscue, scripted mode only), unexpected break, missing break, and monotone. `Granularity` can be `Phoneme`, `Word` or `FullText` — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment)
- Over 30 s, continuous mode is needed and **`EnableMiscue` is not supported**: omission and insertion must be computed by comparing recognised text against the reference yourself — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment)
- **Prosody assessment is en-US only.** For unscripted assessment, a different STT model from Azure STT is used — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment)
- Break errors: `UnexpectedBreak` / `MissingBreak` come with confidence values; the suggested threshold for both is **0.75**. Intonation errors currently support only `Monotone`, detected over the whole utterance, with `SyllablePitchDeltaConfidence` fields reserved for custom thresholds — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment)
- The phoneme alphabet can be IPA. `NBestPhonemes` returns the candidate phonemes actually spoken, with scores (the example uses 5) — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment)
- The CEFR CV splits phonology into Sound articulation vs Prosodic features (see above). This gives the top-level split for the categories — [CoE phonological competence](https://coe.int/web/common-european-framework-reference-languages/phonological-competence)
- Cambridge publishes L1-specific "common errors" material (e.g. a Japanese-learner set) derived from its Cambridge English Corpus work. It is a practical source of L1 tendencies — [Cambridge "in Use" common error cards](https://www.cambridge.org/elt/blog/wp-content/uploads/2020/03/in-Use-common-error-cards.pdf); [Cambridge ELT: Japanese common errors](https://www.cambridge.org/elt/blog/wp-content/uploads/2020/03/Japanese.pdf)

### Inferences
- Proposed **pronunciation categories** (each maps to a set of expected/heard IPA pairs or Azure events):
  - Vowels: `ɪ–iː` (ship/sheep), `æ–e–ʌ` (bad/bed/bud), `ʊ–uː`, `ɒ/ɑː–ɔː–əʊ`, schwa reduction (`ə` replaced by full vowels), diphthong simplification (`eɪ→e`, `əʊ→ɔ`).
  - Consonants: `θ/ð → s,z,t,d,f`; `v–w–b`; `l–r`; `p–b, t–d, k–g` (voicing / aspiration); `ʃ–s`, `tʃ–ʃ`, `dʒ–ʒ`; `h` dropping or insertion; `ŋ → ŋg/n`.
  - Syllable structure: final consonant deletion (especially `-s`, `-ed`, `-t/-d`, which also erases grammar), consonant-cluster simplification and epenthesis (e.g. "espeak", "sitreet").
  - Prosody: word stress (syllable-level accuracy pattern on multisyllabic words), sentence stress / rhythm (ProsodyScore + breaks), unexpected / missing breaks (Azure `UnexpectedBreak` / `MissingBreak` with confidence > 0.75), monotone (Azure `Monotone`), pace (words per minute from timings).
- Mapping algorithm: for each phoneme with `AccuracyScore` < ~60, take the top `NBestPhonemes` candidate. If (expected, heard) matches a contrast pair, log one *error* observation for that category. Each correctly realised (score ≥ 80) instance of a phoneme in a category logs a *success* observation. This gives Bernoulli-style evidence per category (rate = errors / opportunities), which is far more stable than averaging raw scores.
- Weight categories by intelligibility impact (functional load): vowel contrasts that distinguish many minimal pairs (`ɪ–iː`, `æ–e`) and final-consonant deletion rank above `θ/ð` substitution, consistent with the CV's intelligibility focus.
- L1 priors: if the user states their L1, seed the prior error rates for the categories known to be hard for that L1 (Swan & Smith 2001, *Learner English*, 2nd ed., CUP, is the standard reference; not fetched here). Examples commonly cited for Spanish speakers include `ɪ–iː`, `b–v` and `s`+consonant epenthesis; for Japanese, `l–r` and vowel epenthesis. The model should still let evidence override priors quickly.
- Because prosody is en-US only and unscripted mode uses a different STT, prosody-category evidence should carry lower confidence weight, and the locale must be fixed to en-US for those features.

### Gaps
- Swan & Smith's L1 tables were not retrieved. L1 examples above are general ELT knowledge, unverified in this session.
- No source found that validates Azure `NBestPhonemes` accuracy for detecting specific substitutions in spontaneous L2 speech. This needs in-house validation on test fixtures.
- No published functional-load ranking was retrieved (Brown 1988 / Catford are the usual sources).

## Grammar error taxonomies for spoken learner English and their frequency

### Takeaway
Use a **surface-level, correction-based tag set** modelled on the Cambridge Learner Corpus scheme (Nicholls 2003: 86 tags = error *operation* × *part of speech*, e.g. missing determiner, wrong preposition, wrong verb tense). Collapse it to ~12 teachable grammar skills. I found no retrievable ranked frequency table, so frequency priors should come from Talk's own data once collected.

### Cited Findings
- The CLC is error-annotated "using a taxonomy of 86 error types (Nicholls, 2003)", with over 16.5 million words error-coded — [Andersen et al., Semi-automatic ESOL error annotation (English Profile Journal)](https://www.cambridge.org/core/services/aop-cambridge-core/content/view/2D9A5D8FBEAF14A8176B77A181A52113/S2041536211000018a.pdf/semi-automatic-esol-error-annotation.pdf)
- Nicholls' tags are deliberately surface-level, designed to overcome "problems with the indeterminacy of some error types". Determiner and preposition coding depends on the correction of nearby errors — [Andersen et al.](https://www.cambridge.org/core/product/2D9A5D8FBEAF14A8176B77A181A52113/core-reader); [Cambridge tech report UCAM-CL-TR-794](https://www.cl.cam.ac.uk/techreports/UCAM-CL-TR-794.pdf)
- The HOO 2012 shared task focused specifically on **determiner and preposition** errors using CLC data, reflecting their status as the error classes most worth automating — [HOO 2012 report](https://www.cl.cam.ac.uk/~ejb1/HOO2012-report.pdf)
- Cambridge's learner-facing "common errors" cards, built from its learner corpus, foreground prepositions and tenses among common problem areas (teaching material, not frequency counts) — [Cambridge common error cards](https://www.cambridge.org/elt/blog/wp-content/uploads/2020/06/in-Use-common-error-cards.pdf)

### Inferences
- Proposed **grammar skills** (LLM tags each detected error with exactly one, plus the CLC-style operation M=missing / U=unnecessary / R=replace / F=form):
  articles & determiners; prepositions; verb tense & aspect (past simple vs present perfect, progressive misuse); subject–verb agreement (3rd-person -s); verb form & patterns (infinitive vs -ing, modal + base); plurals & countability; pronouns & reference; word order (questions, adverb placement, indirect questions); conditionals & modals; comparatives; clause linking & relative clauses; word form (adj/adv/noun derivation). Lexical errors (collocation, wrong word) belong under Vocabulary, not grammar.
- Spoken data needs special rules. Self-corrected errors, false starts and ellipsis normal in speech ("Sounds good.") should **not** count as errors. Meeting ASR errors can create phantom grammar errors (e.g. missing "-s" or "the" that was spoken but not recognised). Hence: require LLM confidence, ignore errors on words with low Azure word confidence, and link final-consonant-deletion evidence (pronunciation) with 3rd-person-s / past -ed (grammar) instead of double-penalising.
- The CLC/EGP structure also suggests a *level* tag per grammar structure (e.g. present perfect is introduced at A2–B1, mixed conditionals at B2–C1). Talk can use in-house CEFR tags to choose which errors to prioritise: errors on structures at or below the user's level are "persistent issues"; errors on structures above it are "stretch".

### Gaps
- No retrieved ranked frequency of error types for adult *spoken* learner English (LINDSEI / Louvain studies, Nicholls 2003 frequency tables). The usual claim that determiners, prepositions and tense lead the ranking is unverified here.
- No source retrieved on LLM accuracy for spoken grammatical error detection.

## Discourse and communication skills for professionals

### Takeaway
No standard, openly licensed rubric for professional spoken discourse turned up in this session's searches. The practical route is an in-house rubric with ~6 skills, anchored to IELTS "Fluency and Coherence" (logical sequencing, cohesive devices) and named answer structures (BLUF/answer-first, PREP, STAR). An LLM judges each meeting turn on a 1–4 scale.

### Cited Findings
- IELTS Fluency and Coherence rewards extended speech, coherence, and appropriate use of cohesive features. Top bands require hesitation to be content-related, not language-related — [IELTS Speaking band descriptors](https://ielts.org/cdn/ielts-downloadable-assets/ielts-guidance-and-support/ielts-guides/ielts-speaking-band-descriptors.pdf)
- The CEFR CV contains a Coherence and cohesion scale and, new in 2020, mediation scales (e.g. explaining data, processing text, facilitating communication) relevant to workplace explanation — [CEFR CV 2020](https://rm.coe.int/16809ea0d4) (title and structure only; text not retrieved)

### Inferences
- Proposed **discourse skills**, each judged per answer turn using the `others` track for the question:
  1. *Answer first / directness*: the main point comes in the first 1–2 sentences (BLUF / Pyramid Principle idea).
  2. *Relevance / answered the question*: addresses what was actually asked.
  3. *Structure & signposting*: explicit sequencing ("two reasons… first… second"); cohesive devices.
  4. *Support with examples / evidence*: PREP (Point-Reason-Example-Point) or STAR for behavioural or story answers.
  5. *Conciseness*: words per idea, repetition, rambling; also feeds from filler rate.
  6. *Handling questions / interaction*: clarifying, acknowledging, checking understanding, turn-taking.
- Score as a 4-point rubric (1 = absent, 4 = consistent) with the LLM required to quote the evidence span. Treat each turn as one observation with weight ∝ turn length.

### Gaps
- Primary sources for the Pyramid Principle (Minto), BLUF (US military writing guidance), PREP and STAR were not fetched. Cite them as general practitioner frameworks, not research-validated rubrics.
- No validated business-English speaking rubric (e.g. BEC/Linguaskill Business, TOEIC Speaking scoring guides) was retrieved.

## Learner models: BKT, Elo/IRT, half-life regression, EMA with confidence; aggregating noisy evidence

### Takeaway
BKT assumes binary mastery of discrete, practice-gated skills, which fits speaking poorly. Talk's evidence is *rates* (error per opportunity) and *continuous scores* from uncontrolled meetings, so the best fit is a **per-skill Beta–Binomial (for error rates) or Gaussian (for scores) estimate with exponential time decay**. Effectively this is an EMA whose weight comes from the amount of evidence, with an explicit confidence interval. Use an Elo-style shrinking-K update only if items with difficulty are introduced (practice drills). Use half-life / FSRS ideas for *scheduling* review, not for estimating skill.

### Cited Findings
- **BKT** (Corbett & Anderson 1995) models each skill as a hidden binary known/unknown state with four parameters: initial knowledge P(L0), learning/transition P(T), guess P(G) and slip P(S), updated by Bayes after each correct/incorrect opportunity — [Corbett & Anderson 1995, *User Modeling and User-Adapted Interaction* 4:253–278](https://doi.org/10.1007/BF01099821) (canonical paper, not re-fetched this session)
- **Elo in education** (Pelánek 2016, *Computers & Education*): each answer is a "match" between student skill and item difficulty, and the system is described as "simple, robust, and effective". A secondary review reports the paper's uncertainty function for K as **U(n) = α/(1+βn)**, with fitted values around **4/(1+0.05n)**, n = number of answers. This is from a blog summary; I could not verify it against the PDF — [Pelánek 2016 PDF](https://www.fi.muni.cz/~xpelanek/publications/CAE-elo.pdf); [Review of Pelánek 2016](https://oktogazh.github.io/posts/pelanek-2016); [MUNI publication record](https://muni.cz/en/research/publications/1376317)
- A fixed K forces a trade-off: large K tracks change but is volatile; small K is stable but slow. Shrinking K by count fails when ability fluctuates, so Bolsinova et al. propose raising K when ratings shift — [Tilburg: dynamic K value](https://research.tilburguniversity.edu/en/publications/balancing-stability-and-flexibility-investigating-a-dynamic-k-val/)
- Elo ratings "are generally not unbiased and their variances are context-dependent" (2025, *Br J Math Stat Psychol*) — [Keeping Elo alive (PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12784335/)
- **Half-life regression** (Settles & Meeder 2016, ACL): recall probability p = 2^(−Δ/h), with half-life h = 2^(Θ·x) learned from features (practice history counts, lexeme tags). HLR cut prediction error by **45%+** vs baselines (Leitner, Pimsleur, logistic regression) and **improved Duolingo daily student engagement by 12%** in an operational study. The formula is from the paper as I know it; I could not re-read it from the PDF. The 45% and 12% figures are confirmed by search snippets — [Settles & Meeder 2016](https://aclanthology.org/P16-1174/); [Duolingo blog](https://blog.duolingo.com/how-we-learn-how-you-learn); [Duolingo SRS dataset](https://paperswithcode.com/dataset/duolingo-spaced-repetition-data)
- A 2026 follow-up proposes mixed-effects HLR for personalisation and explainability — [Revisiting HLR (PMLR v339)](https://proceedings.mlr.press/v339/ilidio26a.html)

### Inferences
- **Recommended estimator per skill** (all are cheap, closed-form, and SQLite-friendly):
  - *Rate skills* (pronunciation contrasts, grammar categories, fillers): keep decayed counts `a` (errors) and `b` (successes/opportunities without error), starting from a prior `a0, b0` (L1- or population-based, worth ~5 opportunities). Before adding new evidence, decay: `a ← a·λ^Δt`, `b ← b·λ^Δt`, with a half-life of ~21 days of *speaking time* or calendar time. Estimate error rate = a/(a+b), with 90% credible interval from Beta(a,b). Evidence weight = opportunities × quality (ASR confidence, track = mic, scripted vs spontaneous).
  - *Score skills* (fluency 0–100, prosody, discourse rubric 1–4, vocabulary range): an evidence-weighted EMA `μ ← μ + w/(W+w)·(x − μ)`, `W ← λ^Δt·W + w`, plus an EW variance. The SE ≈ sqrt(var/W) gives confidence. This is the Gaussian analogue of the Beta update and behaves like Elo with K shrinking with evidence, with decay restoring adaptivity (addressing the fixed-K trade-off above).
- **Minimum evidence before flagging** a persistent issue: (i) ≥ N opportunities (e.g. 15 for a phoneme contrast, 8 for a grammar category), (ii) observed in ≥ 3 separate recordings on ≥ 2 days (guards against one bad meeting or an ASR glitch), and (iii) the lower bound of the 90% interval for the error rate exceeds the threshold (e.g. 20%). Unflag only when the *upper* bound drops below a lower threshold (e.g. 10%). This hysteresis prevents flip-flopping.
- **Improvement / mastery**: compare the decayed recent estimate (short half-life, ~7 days) against the long-run one (~60 days). Report "improving" when the recent interval sits clearly below the long-run one. Report "mastered" when the error rate stays below threshold with high confidence across ≥ 3 recordings spanning ≥ 2 weeks, including at least one *spontaneous* (meeting) recording, not just drills. That transfer requirement matters for production skills.
- **Noise handling**: per-observation weight = min(1, duration/30 s) × ASR word confidence × (meeting 1.0 / practice 0.8 / scripted reading 0.5, since reading inflates accuracy). Cap any single recording's contribution to a skill (e.g. ≤ 30% of current W) so one long meeting doesn't dominate.
- **Overall level**: map the four IELTS-style axis scores (each a weighted mean of child skills) to a CEFR band via in-house cut-points. Display with confidence ("B2, still settling" until W is large enough).
- BKT is still useful for *lesson content*: discrete teachable rules like "uses present perfect for experience" tested in drills, where correct/incorrect is clean.

### Gaps
- Primary text of Pelánek 2016 not read; the U(n) constants are from a secondary summary.
- No research found on learner models specifically for spontaneous speaking evidence. The decay constants and thresholds above are design proposals to tune on real data, not literature values.

## Spaced-repetition schedulers (FSRS, SM-2, Leitner) adapted to production skills

### Takeaway
Spaced repetition should schedule **when a flagged skill resurfaces in practice**, not estimate skill. FSRS's stability/difficulty state per skill is the best available model. Grade comes from the drill outcome (e.g. error rate on that skill's target items in the drill), and a skill's "card" is reviewed with *new* generated items each time, since production skills must not reuse memorised prompts.

### Cited Findings
- FSRS-6 forgetting curve: R(t,S) = (1 + factor·t/S)^(−w20), with factor = 0.9^(−1/w20) − 1 so that R(S,S) = 90%. **Stability** S = interval at which R = 90%. **Difficulty** D ∈ [1,10], where higher D means smaller stability gains. Grades 1 Again / 2 Hard / 3 Good / 4 Easy (1 = lapse). FSRS-6 has 21 parameters; FSRS-7 has 34 and computes intervals iteratively. FSRS-4.5 interval closed form: I(r,S) = S/FACTOR · (r^(1/DECAY) − 1) — [FSRS: The Algorithm (awesome-fsrs wiki)](https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm)
- HLR's p = 2^(−Δ/h) is a trainable alternative to Leitner and Pimsleur, which it outperformed on Duolingo data — [Settles & Meeder 2016](https://aclanthology.org/P16-1174/)

### Inferences
- Adaptation for speaking: one FSRS "card" per *flagged skill* (e.g. `pron.vowel.ih_iy`, `gram.articles`). A practice drill on it is a "review". Grade mapping from drill error rate: >40% → Again; 20–40% → Hard; 5–20% → Good; <5% → Easy. **Real-world evidence also counts as reviews**: a meeting with ≥ N opportunities and a low error rate counts as Good. This lets the curriculum stop drilling skills the user already shows in meetings.
- Default desired retention ~0.85–0.9. Use FSRS default parameters (the open-source `ts-fsrs` / `py-fsrs` implementations), since per-user optimisation needs hundreds of reviews Talk won't have early on. Leitner boxes (1, 3, 7, 14, 30 days) are an acceptable v1 fallback.
- Curriculum ordering per session: (1) due flagged skills from FSRS; (2) highest-priority active issue = impact weight × (error rate − threshold) × confidence; (3) default path lesson at the user's CEFR level; (4) the user's optional focus areas boost priority by a fixed multiplier.

### Gaps
- No published evaluation of FSRS or SM-2 for *production* (speaking) skills was found. The grade mapping is a proposal.
- SM-2 details were not fetched (well known: EF starts at 2.5, intervals 1, 6, then I·EF). Not needed if FSRS is used.

## Proposed taxonomy table and SQLite learner-model structure

### Takeaway
A three-level hierarchy (axis → skill → sub-skill), about 45 leaf skills, each with a signal source, an evidence type (rate or score) and a CEFR alignment, stored in SQLite as a static `skill` table plus per-user `observation` (append-only) and `skill_state` (derived and recomputable) tables.

### Cited Findings
- Axis split follows the IELTS four criteria plus the CEFR CV phonology split and its interaction scales — [IELTS descriptors](https://ielts.org/cdn/ielts-downloadable-assets/ielts-guidance-and-support/ielts-guides/ielts-speaking-band-descriptors.pdf); [CoE phonological competence](https://coe.int/web/common-european-framework-reference-languages/phonological-competence)
- Azure evidence fields and thresholds — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment)
- FSRS state fields (stability, difficulty, due) — [FSRS wiki](https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm)

### Inferences

**Proposed taxonomy** (ids are stable keys; "rate" = errors per opportunity, Beta model; "score" = continuous, EW-Gaussian model)

| Axis (IELTS/CEFR) | Skill id | Teachable skill | Signal source | Type | Typical CEFR focus |
|---|---|---|---|---|---|
| Pronunciation: sounds | `pron.vowel.ih_iy` | ship/sheep `ɪ–iː` | Azure phoneme + NBest | rate | A2–B2 |
| | `pron.vowel.ae_e_uh` | `æ–e–ʌ` | Azure phoneme + NBest | rate | A2–B2 |
| | `pron.vowel.long_short_other` | `ʊ–uː`, `ɒ–ɔː–əʊ` | Azure | rate | B1–B2 |
| | `pron.vowel.schwa` | weak vowels / reduction | Azure syllable + phoneme | rate | B1–C1 |
| | `pron.cons.th` | `θ/ð` | Azure | rate | A2–B2 (low intelligibility weight) |
| | `pron.cons.v_w_b` | `v–w–b` | Azure | rate | A2–B2 |
| | `pron.cons.l_r` | `l–r` | Azure | rate | A2–B2 |
| | `pron.cons.voicing` | `p/b t/d k/g`, final devoicing | Azure | rate | B1–B2 |
| | `pron.cons.sibilants` | `s–ʃ–tʃ–dʒ–z` | Azure | rate | B1–B2 |
| | `pron.cons.h_ng` | h-dropping, `ŋ` | Azure | rate | B1 |
| Pronunciation: syllables | `pron.final_consonants` | final consonant / `-s` / `-ed` deletion | Azure omission at phoneme level | rate | A2–B2 (high weight) |
| | `pron.clusters` | cluster simplification / epenthesis | Azure phoneme pattern | rate | B1–B2 |
| Pronunciation: prosody | `pron.word_stress` | word stress | Azure syllable accuracy pattern | rate | B1–C1 |
| | `pron.phrasing` | unexpected / missing breaks | Azure `UnexpectedBreak` / `MissingBreak` (conf > 0.75) | rate | B1–C1 |
| | `pron.intonation` | monotone / pitch range | Azure `Monotone`, ProsodyScore | score | B2–C1 |
| | `pron.overall_accuracy` | overall intelligibility | Azure AccuracyScore (utterance) | score | all |
| Fluency | `flu.pace` | speech rate in a target band | word timings | score | B1–C1 |
| | `flu.pausing` | long / mid-clause pauses | timings, Azure FluencyScore | score | B1–C1 |
| | `flu.fillers` | um/uh/like/you know | transcript | rate (per 100 words) | B1–C2 |
| | `flu.repairs` | false starts, repetitions | transcript / LLM | rate | B1–C1 |
| Grammar | `gram.articles` | a/an/the/zero | LLM error tag | rate | A2–C1 |
| | `gram.prepositions` | prepositions | LLM | rate | A2–C1 |
| | `gram.tense_aspect` | tense and aspect choice | LLM | rate | A2–B2 |
| | `gram.sv_agreement` | subject–verb agreement / 3rd-person -s | LLM | rate | A2–B1 |
| | `gram.verb_patterns` | -ing vs to-inf, modal + base | LLM | rate | B1–B2 |
| | `gram.plurals_countability` | plurals, much/many | LLM | rate | A2–B1 |
| | `gram.pronouns_reference` | pronouns, it/there | LLM | rate | A2–B1 |
| | `gram.word_order` | questions, indirect questions, adverbs | LLM | rate | A2–B2 |
| | `gram.conditionals_modals` | conditionals, modal meaning | LLM | rate | B1–C1 |
| | `gram.clauses` | relative clauses, linking | LLM | rate | B1–C1 |
| | `gram.word_form` | adj/adv/noun derivation | LLM | rate | B1–B2 |
| | `gram.range` | complexity of structures used | LLM | score | B2–C2 |
| Vocabulary | `voc.range` | lexical diversity / sophistication (e.g. MTLD, share of less-frequent words) | transcript stats | score | B1–C2 |
| | `voc.collocation_word_choice` | wrong word / collocation | LLM | rate | B1–C1 |
| | `voc.precision` | vague words (thing, stuff, very) | LLM / list | rate | B2–C1 |
| | `voc.professional_register` | register / idiom appropriateness | LLM | score | B2–C2 |
| Discourse / coherence | `disc.answer_first` | main point first (BLUF) | LLM per turn | score (1–4) | B2–C2 |
| | `disc.structure_signposting` | sequencing, signposts, cohesion | LLM | score | B1–C1 |
| | `disc.examples_support` | PREP / STAR support | LLM | score | B2–C1 |
| | `disc.conciseness` | words per idea, rambling | LLM + stats | score | B2–C2 |
| | `disc.clarity` | explanation clarity | LLM | score | B1–C2 |
| Interaction (CEFR interaction / mediation) | `int.answered_question` | relevance to the question asked | LLM with `others` track | score | B1–C2 |
| | `int.handling_questions` | clarifying, acknowledging, checking understanding | LLM | score | B2–C2 |
| | `int.turn_taking` | interrupting / holding the floor, back-channelling | timings across tracks | score | B2–C1 |

Axis rollups: Pronunciation, Fluency, Grammar, Vocabulary, Discourse, Interaction (6 axes displayed; IELTS-compatible by merging Discourse into Fluency & Coherence).

**Proposed SQLite schema**

```sql
-- Static catalogue (seeded from code; versioned)
CREATE TABLE skill (
  id            TEXT PRIMARY KEY,          -- 'pron.vowel.ih_iy'
  axis          TEXT NOT NULL,             -- 'pronunciation' | 'fluency' | 'grammar' | 'vocabulary' | 'discourse' | 'interaction'
  parent_id     TEXT REFERENCES skill(id), -- optional grouping node
  name          TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('rate','score')),
  cefr_min      TEXT, cefr_max TEXT,       -- in-house alignment, e.g. 'B1','B2'
  impact_weight REAL NOT NULL DEFAULT 1.0, -- intelligibility / communicative impact
  flag_threshold   REAL,                   -- rate: error rate to flag (e.g. 0.20); score: below this
  unflag_threshold REAL,                   -- hysteresis (e.g. 0.10)
  min_opportunities INTEGER DEFAULT 10,
  version       INTEGER NOT NULL DEFAULT 1
);

-- Append-only evidence: one row per (recording, skill); recomputable source of truth
CREATE TABLE observation (
  id            INTEGER PRIMARY KEY,
  user_id       TEXT NOT NULL,
  recording_id  TEXT NOT NULL,
  skill_id      TEXT NOT NULL REFERENCES skill(id),
  observed_at   INTEGER NOT NULL,          -- unix seconds (recording time)
  source        TEXT NOT NULL,             -- 'meeting' | 'practice' | 'dictation' | 'drill'
  opportunities REAL,                      -- rate: # chances (e.g. # /ɪ/ /iː/ tokens); NULL for score
  errors        REAL,                      -- rate: # errors observed
  score         REAL,                      -- score: normalised 0..1
  weight        REAL NOT NULL,             -- quality: duration x ASR confidence x source factor, capped
  examples_json TEXT,                      -- up to ~3 evidence snippets: {word, expected, heard, ts, correction}
  model_version TEXT,                      -- analyser/prompt version, for re-scoring
  UNIQUE (recording_id, skill_id)
);
CREATE INDEX obs_user_skill_time ON observation(user_id, skill_id, observed_at);

-- Derived per-user state (cache; can be rebuilt by replaying observations)
CREATE TABLE skill_state (
  user_id        TEXT NOT NULL,
  skill_id       TEXT NOT NULL REFERENCES skill(id),
  -- rate skills: decayed Beta pseudo-counts (prior included)
  alpha          REAL,                     -- decayed errors + prior a0
  beta           REAL,                     -- decayed non-errors + prior b0
  -- score skills: evidence-weighted EMA
  mean           REAL,
  var            REAL,
  weight_sum     REAL NOT NULL DEFAULT 0,  -- W: decayed total evidence (drives confidence)
  recent_mean    REAL,                     -- short half-life (~7 d) estimate for trend
  n_recordings   INTEGER NOT NULL DEFAULT 0,
  n_days         INTEGER NOT NULL DEFAULT 0,
  last_observed_at INTEGER,
  status         TEXT NOT NULL DEFAULT 'unknown'
                 CHECK (status IN ('unknown','ok','watch','flagged','improving','mastered')),
  status_since   INTEGER,
  -- spaced-repetition (FSRS) state, used only once flagged/practised
  fsrs_stability  REAL,
  fsrs_difficulty REAL,
  fsrs_due_at     INTEGER,
  fsrs_reps       INTEGER DEFAULT 0,
  fsrs_lapses     INTEGER DEFAULT 0,
  user_focus      INTEGER NOT NULL DEFAULT 0, -- 1 if the user picked this as a focus area
  updated_at      INTEGER NOT NULL,
  PRIMARY KEY (user_id, skill_id)
);

-- Per-user priors (e.g. from declared L1) and level snapshots for the UI timeline
CREATE TABLE user_profile (
  user_id TEXT PRIMARY KEY, l1 TEXT, target_variety TEXT DEFAULT 'en-US',
  goals_json TEXT, created_at INTEGER
);
CREATE TABLE level_snapshot (
  user_id TEXT, taken_at INTEGER, axis TEXT, score REAL, ci_low REAL, ci_high REAL, cefr TEXT,
  PRIMARY KEY (user_id, taken_at, axis)
);
```

Update loop per recording: (1) analysers emit observations (one row per touched skill); (2) for each, decay the skill_state by `λ^Δt`, add weighted evidence, update `recent_mean`; (3) re-evaluate status with the evidence and hysteresis rules above; (4) if a drill or a qualifying meeting touched a flagged skill, apply an FSRS review with the mapped grade; (5) write a `level_snapshot`; (6) the curriculum generator ranks due and flagged skills plus default path lessons. Keeping `observation` append-only with `model_version` means a prompt or analyser change can be re-scored by replaying from scratch.

### Gaps
- Thresholds, half-lives, weights and grade mappings are proposals with no literature values for speaking. Calibrate them on the owner's real recordings in `~/.talk` and the test fixtures.
- Lexical diversity metric choice (MTLD vs vocd-D vs frequency-band profile) was not researched here. Frequency-band profiling would ideally use an openly licensed word-frequency list rather than EVP, given EVP's licensing.
