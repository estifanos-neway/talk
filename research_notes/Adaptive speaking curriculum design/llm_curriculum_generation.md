# LLM-driven generation and adaptation of a personalised speaking curriculum

Scope: how to use LLMs plus deterministic code to build and re-plan a personalised speaking path (chapters, then steps such as hear, spot, fix, say, checkpoint) from diagnosed issues, reliably. Researched 2026-11-21 in about 16 tool calls. Evidence is labelled **[strong]** (peer-reviewed or meta-analysis, or replicated), **[moderate]** (single peer-reviewed study or official vendor docs), or **[weak]** (vendor marketing, podcast summary, secondary write-up, or snippet only).

## 1. Industry and research examples of LLM-generated curricula and exercises

### Takeaway
The shipping products in this space (Duolingo, Speak, Khanmigo) all limit what the LLM decides. Duolingo fills fixed exercise templates with parameters chosen by humans or code, generates many candidates and has experts pick and edit them. Khanmigo moved computation out of the LLM into deterministic tools and grounds it in human-authored content. Speak describes agentic curriculum pipelines but publishes few details. In the research, unguided GPT-4 feedback misses or mis-explains a large share of errors. Pipelines that first extract errors deterministically and then ask the LLM to explain them do much better.

### Cited Findings
- **Duolingo prompt design** [moderate, first-party blog]: Duolingo writes a detailed prompt per exercise type, described as "a Mad Lib" of commands. Some rules are fixed for the exercise type (for example exactly two answer options, under 75 characters). Others vary per request (language, CEFR level such as A2, grammar focus such as preterite plus imperfect). Engineers fill some variables automatically (language, level, theme) and a Learning Designer fills the rest — [Duolingo blog](https://blog.duolingo.com/large-language-model-duolingo-lessons)
- **Duolingo review** [moderate]: the model produces about 10 candidates. The Learning Designer picks about 3 and edits them for naturalness, learning value and vocabulary, because some outputs "sound stilted". Human experts have the final say, and prompts are refined continuously. The post describes no automated validator — [Duolingo blog](https://blog.duolingo.com/large-language-model-duolingo-lessons)
- **Duolingo filtering** [weak, secondary]: a secondary analysis says Duolingo's Birdbrain model scores generated exercises for difficulty and quality and rejects some before human review — [Hardman Substack](https://drphilippahardman.substack.com/p/duolingos-ai-revolution); also [ZenML LLMOps summary](https://www.zenml.io/llmops-database/ai-powered-lesson-generation-system-for-language-learning)
- **Duolingo test items** [moderate]: machine-generated test items are reviewed for accuracy, fairness and bias, the same as human-written ones — [Duolingo blog, test creation](https://blog.duolingo.com/test-creation-machine-learning/)
- **Duolingo quality problems** [weak, press]: a press report says Duolingo's AI content push ran into quality problems (a course lost key words) and that human-curated data was essential for steering LLMs — [Neowin](https://www.neowin.net/news/duolingos-ai-content-push-backfires-an-entire-course-loses-key-words/)
- **Speak** [weak, podcast show notes]: Speak is moving away from hand-scripting every lesson. It is building "agents and pipelines that can scaffold curriculum, generate lesson content" and a "knowledge graph that captures what a learner knows and can do", and it built custom ASR models. No details are given on quality control or on which parts are deterministic — [Latent Space](https://www.latent.space/p/personalized-ai-language-education)
- **Speak Premium Plus** [weak, marketing]: the tier advertises "custom review built from your mistakes" and "Made for You lessons" — [Speak / App Store](https://apps.apple.com/us/app/-/id1286609883); partnership with OpenAI: [OpenAI](https://openai.com/index/speak-connor-zwick)
- **Khanmigo** [moderate, first-party]: Khan Academy gave Khanmigo a calculator for numerical work "instead of relying on AI's predictive capabilities". It reports that accuracy improves when Khanmigo can see human-generated exercises, steps, hints and solutions before it evaluates — [Khan Academy blog](https://blog.khanacademy.org/khanmigo-math-computation-and-tutoring-updates/). In January 2025 they decided to rebuild Khan Academy and Khanmigo "from the ground up" — [Khan Academy blog](https://blog.khanacademy.org/?p=21314)
- **Khanmigo outcomes** [weak, press]: reported learning gains were modest and no larger than practice without the AI assistant — [Hechinger Report](https://hechingerreport.org/?p=117943)
- **Grammar error explanations (GEE!, NAACL Findings 2024)** [moderate]: one-shot GPT-4 detected only 60.2% of true errors and correctly explained 67.5% of those it detected. A two-step pipeline (extract atomic edits first, then have GPT-4 explain each one) reached 93.9% (German) and 98.0% (Chinese) correct explanations as judged by humans. Of 15 hallucinated errors in German, 12 came from wrong edit extraction and only 2 from GPT-4's explanations. GPT-4 often ignores wider context, especially with prepositions — [Song et al., arXiv 2311.09517](https://arxiv.org/abs/2311.09517); [ACL Anthology](https://aclanthology.org/2024.findings-naacl.49.pdf). (Note: an earlier version of the paper reports a different figure, 40.6%.)
- **Prompt insertion** [moderate]: explicitly inserting the corrections to be explained into the prompt improved explanation coverage and specificity — [arXiv 2309.11439](https://arxiv.org/pdf/2309.11439)
- **Other languages** [moderate]: GPT-4 Turbo struggled with word order, case markers and spelling explanations in Bengali — [arXiv 2406.00039](https://arxiv.org/pdf/2406.00039)
- **Adaptive exercise generation (ACL 2023)** [moderate]: Cui and Sachan combine knowledge tracing with controlled generation on Duolingo data, but model only vocabulary mastery — [arXiv 2306.02457](https://arxiv.org/abs/2306.02457)
- **Exercise retrieval (LAK 2024)** [moderate]: Xu, Monroe and Bicknell use an LLM to write hypothetical exercises from a learner's request, then retrieve matching real exercises — [arXiv 2402.16877](https://arxiv.org/abs/2402.16877)
- **Student evaluation of LLM lessons** [not read; title only]: a CHI 2026 HEAL workshop paper evaluates LLM-generated lessons from learners' perspective — [HEAL 2026](https://heal-workshop.github.io/chi2026_papers/Evaluating%20LLM-Generated%20Lessons%20from%20the%20Language%20Learning%20Students%20Perspective.pdf)

### Inferences
- The industry pattern is to fill templates under constraints, generate several candidates, filter them, and keep a human or validator gate before learners see anything. Talk has no human reviewer per exercise, so the gate must be automated: schema checks, deterministic checks, a second-pass LLM verifier, and a playback or self-check by the learner.
- GEE! is the most transferable result. Do not ask the LLM to find and explain errors in one shot. Have one stage fix the error set (Azure word and phoneme results, and the grammar edits extracted as atomic diffs), then ask the LLM only to explain or exercise those specific items.
- Khanmigo's lesson carries over directly: anything computable (scores, deltas, mastery, scheduling, phoneme lookups) belongs in code.

### Gaps
- No published hallucination or error rate for Duolingo's generated exercises, or for Speak's.
- I did not read the full text of the HEAL 2026 student-evaluation paper or arXiv 2603.18873.
- I found no peer-reviewed study of LLM-generated *pronunciation* exercises (for example minimal pairs) and their correctness.

## 2. Architecture: planner in code, content by LLM; structured outputs, templates, validators, caching

### Takeaway
Use a deterministic planner that chooses which issue, which step type and when, and an LLM that fills typed templates through strict JSON-schema structured outputs. Validate every generated item with checks matched to its type before showing it. Constrained decoding makes the *shape* reliable. It does nothing for the *content*, so validators remain essential.

### Cited Findings
- **Structured Outputs** [moderate, vendor]: OpenAI's Structured Outputs (`strict: true`, August 2024) scored 100% on OpenAI's internal complex-schema evals, against under 40% for gpt-4-0613 without it. JSON mode alone guarantees valid JSON but not schema conformance — [OpenAI](https://openai.com/index/introducing-structured-outputs-in-the-api/)
- **Structured Outputs caveats** [moderate]: not all JSON Schema features are supported, and per OpenAI's Ted Sanders, failures in these modes are "rarer but more catastrophic" — [Simon Willison](https://simonwillison.net/2024/Aug/6/openai-structured-outputs)
- **Pipeline decomposition** [moderate]: extracting edits first and explaining second cuts hallucinated errors (see Q1) — [GEE!](https://arxiv.org/abs/2311.09517)
- **Over-generate then repair** [moderate]: PoCO (2025) deliberately lets an LLM overcorrect for recall, then has a smaller fine-tuned model strip unnecessary edits — [arXiv 2509.20811](https://www.arxiv.org/pdf/2509.20811)
- **Templates with fixed and variable rules** [moderate]: see Duolingo in Q1 — [Duolingo](https://blog.duolingo.com/large-language-model-duolingo-lessons)
- **Ground in authored or computed material** [moderate]: see Khanmigo in Q1 — [Khan Academy](https://blog.khanacademy.org/khanmigo-math-computation-and-tutoring-updates/)

### Inferences (recommendations for Talk)
- **Split responsibilities.**
  - *Code owns:* the learner model (issue to severity, evidence, mastery), the choice of chapter and step, ordering, spacing, retiring steps, scoring thresholds and versioning.
  - *The LLM owns:* short learner-facing text (a one-line "why", a hint, a contrastive explanation), new example sentences in the user's domain, transfer prompts, and judging free-form answers against a rubric.
- **Exercise-type registry.** Each step type is a TypeScript type plus a JSON schema, a prompt template, a validator list and a renderer:
  - `hear`: TTS of the corrected sentence plus the user's own clip
  - `spot`: the user's sentence with candidate spans
  - `choose_fix`: 2–3 options, one correct
  - `minimal_pair`
  - `say_it`: scripted re-say, scored by Azure with a reference text
  - `transfer`: an unscripted prompt
  - `checkpoint`
  
  Keep fields short (Duolingo's character caps) so the UI cannot turn text-heavy.
- **Validators by type.**
  - *Grammar fix:* (a) the corrected sentence must differ from the original only in the flagged span (compute a token diff and limit the edit distance); (b) a second LLM pass, given the original and corrected sentences without the explanation, answers whether the original is wrong and the fix minimal, natural and meaning-preserving (yes/no plus reason); drop the item if the two passes disagree.
  - *Distractors in `choose_fix`:* must be judged wrong by the verifier, and must not equal the original if the original is itself acceptable.
  - *Minimal pairs:* look both words up in CMUdict, check they differ by exactly the target phoneme (ARPAbet), and confirm both are real, common words (from a frequency list). Never trust LLM-produced phonemes.
  - *TTS:* re-transcribe the generated audio and compare it with the text, as a cheap check.
  - *Reference text for Azure scripted assessment:* must be the exact string shown to the user.
- **Content-addressed caching.**
  - *Key:* hash(template version, issue id, source-sentence hash, model id).
  - *Reuse:* generic items (a minimal pair for /θ/–/s/, a rule explanation) work across users. User-specific items are generated once per issue instance, not per re-plan.
  - This extends the existing `ANALYSIS_CACHE` approach, and lets re-planning change *which* steps appear without paying to regenerate their content.
- **Generation timing.** Generate the next 3–5 steps when the plan changes, then the rest lazily when a chapter opens. Use the cheaper model for templated fills and the stronger model for verification and for grading open answers.

### Gaps
- I found no published cost or latency benchmarks for template-filling pipelines of this kind.
- I found no study measuring how much a second-pass LLM verifier reduces wrong grammar corrections in learner feedback. PoCO and GEE! are the closest evidence.

## 3. Using learners' own errors as material

### Takeaway
SLA research supports feedback that makes learners produce the corrected form themselves ("prompts") over simply showing the correction ("recasts"). The effect is clearest on free-production measures. That supports "spot it, fix it, say it" built from the learner's own utterances. Direct evidence that "own-error material beats generic material" in software is thin. The best support is indirect: the corrective-feedback literature, plus commercial products adopting mistake-based review.

### Cited Findings
- **Lyster and Saito (2010)** [strong, meta-analysis]: across 15 classroom studies (N = 827), oral corrective feedback had significant effects. Prompts, which push the learner to self-repair, outperformed recasts, especially on free constructed-response measures — [SSLA, Cambridge](https://resolve.cambridge.org/core/journals/studies-in-second-language-acquisition/article/oral-feedback-in-classroom-sla/4999EE1C8379B2BF026B148EAF373CA1); [McGill eScholarship](https://escholarship.mcgill.ca/downloads/6w924g64b)
- **Li (2010)** [strong, with caveats]: a competing meta-analysis that also included lab studies, using different selection criteria — same source as above. A later review notes CF findings may generalise only to the targeted feature — [Springer review](https://link.springer.com/content/pdf/10.1186/s40862-020-00097-9.pdf)
- **Learner corpora** [moderate, survey]: frequent learner errors make realistic distractors — [CALL survey, arXiv 2505.02032](https://arxiv.org/pdf/2505.02032)
- **Minimal edits** [moderate]: corrections that diverge too far from the learner's original are less useful for learning. GEC annotation guidelines favour minimal edits so that learners can see how to say what *they* meant — [arXiv 2401.07702](https://arxiv.org/html/2401.07702v2)
- **Mistake-based review in products** [weak, marketing]: Speak advertises "custom review built from your mistakes" — [App Store](https://apps.apple.com/us/app/-/id1286609883)

### Inferences
- Design each grammar or vocabulary chapter around self-repair. Show the user's own sentence, with their clip if the audio quality is good. Ask them to find the problem, then choose or produce the fix, then *say* the corrected sentence. Give the correct answer only after an attempt (prompt before recast).
- Only use the user's clips that Azure scored with acceptable signal-to-noise and confidence. For meeting audio from the `mic` track, crop to the utterance using word timestamps.
- Mix in 1–2 LLM-generated new sentences that use the same structure in the user's own domain. Transfer is the goal, and Li's caveat says gains may stay specific to the feature practised.

### Gaps
- I found no controlled study comparing exercises built from a learner's own errors with generic exercises on the same targets, in CALL or speaking apps specifically.

## 4. Checkpoints and assessment with speech: reliability and limits

### Takeaway
Azure pronunciation assessment correlates moderately to highly with human judges in aggregate (Microsoft reports Pearson r above 0.5; independent studies find about 0.46–0.67 depending on level and language). It is noisy at the single word or phoneme level and benchmarks against *native* speech. Base mastery decisions on repeated, aggregated evidence, not one score. LLM graders of speaking improve with rubric examples but still fall short of human-rater variability. Standard ASR deletes fillers and can "fix" grammar, hiding the errors Talk wants to detect.

### Cited Findings
- **Microsoft's accuracy claim** [moderate, vendor]: Pronunciation Assessment reaches Pearson r above 0.5 against human judges in Microsoft's evaluations. Accuracy depends on speech-to-text accuracy. The service "compares the submitted audio to native speakers in general conditions", and recordings should be close-mic, "not over a remote connection", with one speaker. Microsoft suggests asking for a repeat below a threshold, and setting thresholds for the scenario (stricter for adults) — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/speech-service/pronunciation-assessment/characteristics-and-limitations-pronunciation-assessment)
- **SpeechOcean762 benchmark** [weak, vendor blog]: Microsoft reports word-level accuracy correlation of 0.46 on SpeechOcean762, which it describes as the best among the services compared — [Microsoft Tech Community](https://techcommunity.microsoft.com:443/t5/azure-ai-services-blog/speech-service-update-hierarchical-transformer-for-pronunciation/ba-p/3740866)
- **Korean learners** [moderate]: with Korean elementary English learners, Azure phoneme-level scores correlated moderately with humans, while Kaldi GOP did not. Near-zero ASR WER (Whisper, Azure) did not mean strong agreement with human ratings — [JSLP](https://www.jbe-platform.com/content/journals/10.1075/jslp.25012.won)
- **Arabic clinical** [moderate]: in an Arabic study, Azure correlated r = 0.532–0.672 with speech-language pathologists, lower than the proposed system — [arXiv 2604.06191](https://arxiv.org/pdf/2604.06191)
- **ASR drops disfluencies** [moderate]: many ASR systems discard disfluency tokens because their training data is edited, fluent text. Verbatim L2 transcription needs fine-tuning with explicit filled-pause labels — [Lin et al., arXiv 2506.04076](https://www.arxiv.org/pdf/2506.04076)
- **Cascade error propagation** [moderate]: in the ASR → disfluency removal → GEC cascade, ASR errors propagate downstream. Cambridge's work trains Whisper on three targets (verbatim with disfluencies, fluent, grammatically corrected), which shows how far output form depends on configuration — [Bannò et al., arXiv 2311.05550](https://arxiv.org/html/2311.05550v2); [arXiv 2506.18532](https://arxiv.org/pdf/2506.18532)
- **LLM grading of speaking** [moderate]: for Finnish and Finland-Swedish L2 speaking (Language Testing, 2025), giving the LLM human grading examples improved grading, and ASR transcripts performed about as well as human transcripts — [Aalto](https://aaltodoc.aalto.fi/items/e3c575ca-4aee-417d-a25b-c24ba7f5a2ac)
- **Speech-LLM graders** [moderate, preprint 2026]: they often fail to match human rater variability. Multi-rater training plus conformal prediction gives calibrated intervals, and raters agree more on pronunciation than on fluency or prosody — [arXiv 2603.16889](https://arxiv.org/html/2603.16889v1)
- **LLM scoring of writing** [moderate]: in a writing study, LLM autoscores fell below human inter-rater reliability, and combining human and AI scores improved reliability — [arXiv 2507.19980](https://arxiv.org/pdf/2507.19980v2.pdf)
- **Pause encoding** [not read; title only]: a 2026 preprint claims interpretable automated L2 speaking assessment that "beats the single-human ceiling", and that pause encoding does not change LLM fluency scores — [arXiv 2608.26137](https://arxiv.org/pdf/2608.26137)

### Inferences (checkpoint design)
- **Two-tier checkpoint.**
  - *(a) Controlled re-say:* scripted Azure assessment with the exact reference text. Pass when the target word or phoneme accuracy clears a threshold on 2 of 3 attempts, not once.
  - *(b) Transfer:* an unscripted prompt designed to elicit the target ("Tell me what you'd say if a client asked about X" for a tense or structure; topic words that contain the target phoneme). Score it with unscripted Azure plus a rubric-based LLM judge that sees the *verbatim* transcript and a narrow question ("Did the speaker use past simple correctly for completed events? Quote the evidence."). Count the result as evidence, not as a final verdict.
- **Mastery from accumulated evidence.** Count passive evidence too: the issue's absence or rate in later real meetings and dictations, normalised per opportunity. One rule: retire an issue when it passes the checkpoint *and* stays below a rate threshold across at least N subsequent recordings with enough opportunities.
- **Verbatim transcription.** Request Azure's display versus lexical forms, and disfluency or miscue output where available, so fillers and errors are not normalised away. Treat an absent error with caution when ASR confidence is low. Do not score grammar on spans the ASR flags as low confidence.
- **Meeting audio limits.** Meeting `mic` audio may be far-field or noisy, which violates Microsoft's recommended conditions. Weight scores from meeting audio lower than practice-session scores, or require a minimum SNR before they count.

### Gaps
- I found no independent study of Azure PA on adult professional non-native English in unscripted meeting speech.
- I found no published reliability numbers for LLM judges assessing discourse ("did they answer the question") in spoken L2.
- The full Korean and Arabic papers were not read beyond their abstracts and snippets.

## 5. Re-planning: frequency, stability, versioning, retirement, spaced review

### Takeaway
I found no research or industry write-ups specifically on path stability in LLM-replanned curricula. The best-evidenced building block is spaced review. Duolingo's half-life regression predicts forgetting per item, cut recall-prediction error by more than 45% and raised daily engagement 12% in an operational test. The stability rules below are inferred design recommendations.

### Cited Findings
- **Half-life regression** [strong]: Settles and Meeder (ACL 2016) model a per-item memory half-life from learner features. Prediction error fell by more than 45% against baselines (including Leitner), and engagement rose 12% in an operational user study. Code and data are public — [ACL Anthology P16-1174](https://preview.aclanthology.org/landing_page/P16-1174); [Duolingo blog](https://blog.duolingo.com/how-we-learn-how-you-learn)
- **Mixed-effects HLR** [moderate]: a 2026 extension for explainable, personalised spaced repetition — [PMLR v339](https://proceedings.mlr.press/v339/ilidio26a.html)
- **Duolingo Birdbrain** [weak, press]: Birdbrain estimates the probability a learner answers an exercise correctly, to personalise difficulty — [IEEE Spectrum](https://spectrum.ieee.org/duolingo)

### Inferences (recommendations)
- **Re-score after every recording; re-plan conservatively.** Update the learner model after every recording, but change the visible path only at defined points:
  - *Current chapter:* frozen until completed or abandoned for 7+ days.
  - *Next chapter:* replaceable only if a new issue outranks it by a clear margin (hysteresis, so near-ties do not flip-flop).
  - *Later chapters:* shown as a soft "coming up" list that may reorder.
- **Version the plan.** Version plans as `plan_versions(id, created_at, reason, chapters[])` with a diff stored. Show a one-line "why this changed" ("Your /θ/ improved, so we moved 'Past tense in updates' up").
- **Retire steps visibly.** When the mastery rule fires, mark a chapter "graduated", with a celebration, rather than silently removing it. Schedule 1–2 spaced review steps at growing intervals (for example 2, 7 and 21 days, or an HLR-like half-life per issue). If the issue reappears in real recordings, reopen it with a short review chapter rather than the full sequence.
- **Keep it deterministic and cheap.** The planner is a pure function: (learner model, focus weights, previous plan) → new plan. That makes it testable and reproducible, and generation cost scales with *new* steps only.

### Gaps
- I found no studies of user reactions to reshuffling adaptive paths, or of plan-stability heuristics, in language apps or EdTech generally.
- I found no published guidance on how often LLM-planned curricula should regenerate.

## 6. Focus areas, goals and cold start

### Takeaway
I found no direct literature on turning a learner's chosen goal into planner weights, or on placement-task design for speaking coaches. The pronunciation-priority literature does supply a principled default order: intelligibility impact, high functional load, then suprasegmentals. User goals can then multiply on top of that order.

### Cited Findings
- **Priorities by intelligibility** [strong, established theory]: Levis's Intelligibility Principle argues against chasing native-like pronunciation, which is unlikely to be achieved and unnecessary. Errors should be ranked by how much they hurt understanding — [Cambridge, Levis 2018](https://www.cambridge.org/core/books/intelligibility-oral-communication-and-the-teaching-of-pronunciation/setting-priorities/75A52DB61A1B2E84AF64C180F546FD7A); [Iowa State Pressbooks](https://iastate.pressbooks.pub/teachingpronunciation/chapter/chapter-2-pronunciation-in-language-teaching/)
- **Functional load and stress** [moderate]: functional load (Brown 1988) helps rank vowel and consonant errors, and suprasegmentals (stress, per Hahn 2004) are often prioritised for intelligibility — [Iowa State Pressbooks](https://iastate.pressbooks.pub/teachingpronunciation/?p=602)
- **Goal-driven retrieval** [moderate]: an LLM can map a learner's free-text goal to hypothetical exercises and then retrieve matching ones — [arXiv 2402.16877](https://arxiv.org/abs/2402.16877)

### Inferences (recommendations)
- **Default priority score per issue** (all deterministic):
  - *Base:* severity × frequency per opportunity × confidence × intelligibility weight.
  - *Intelligibility weight:* high for high-functional-load phoneme contrasts, word stress and grammar that changes meaning; low for accent features that do not impede understanding.
- **Focus areas multiply the score.** A chosen focus (for example "Clearer explanations in meetings", "Pronunciation", "Fewer fillers") applies a multiplier to the matching issue categories, such as ×2. It does not override: keep at least one default slot so critical intelligibility issues still surface. An LLM can map free-text goals onto the fixed category set via a structured output enum, but the mapping should be shown to the user to confirm.
- **Cold start: a 3–4 minute placement.**
  - *(1) Read-aloud* of a short diagnostic passage: Azure scripted assessment, with the passage designed to cover high-functional-load contrasts and stress patterns.
  - *(2) One or two spontaneous prompts* ("Explain what you do at work to a new colleague"; "Describe a problem you solved last week"), to get fluency, fillers, grammar and discourse.
  - *(3) Optionally, the user's goal.*
  
  Give the first path wide uncertainty: shorter chapters and earlier checkpoints, and re-rank faster over the first 3–5 recordings, then apply hysteresis.

### Gaps
- I found no sources on placement-task design for adult professional speaking apps, or on validated goal-to-weight mappings.

## 7. Safety and quality: overcorrection, accents, privacy

### Takeaway
LLMs tend to overcorrect: they rewrite toward fluent prose, especially for advanced learners, and that undermines learning. Accent feedback should target intelligibility, not nativeness. Azure benchmarks against native speech, so its scores need care before they drive "fix your accent" content.

### Cited Findings
- **Overcorrection by level** [moderate]: in one study, LLM GEC overcorrection occurred mainly in advanced (C-level) learner writing. Fluent rewrites that diverge too far from the original may not help learners, and minimal edits are preferred — [arXiv 2401.07702](https://arxiv.org/html/2401.07702v2)
- **Teacher view** [weak, blog]: an English teacher found LLM feedback less useful because it "over-corrected" — [Lancaster CASS](https://cass.lancs.ac.uk/when-less-is-more-ai-feedback-for-language-learners/)
- **Repair approach** [moderate]: PoCO repairs excess LLM edits with a second model — [arXiv 2509.20811](https://www.arxiv.org/pdf/2509.20811)
- **Native-speaker baseline** [moderate]: Azure PA scores against native speakers — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/speech-service/pronunciation-assessment/characteristics-and-limitations-pronunciation-assessment)
- **Intelligibility over nativeness** [strong]: see Levis in Q6 — [Cambridge](https://www.cambridge.org/core/books/intelligibility-oral-communication-and-the-teaching-of-pronunciation/setting-priorities/75A52DB61A1B2E84AF64C180F546FD7A)

### Inferences (recommendations)
- **Grammar.**
  - Correct only clear errors, with a minimal-edit constraint enforced by token-diff limits in code.
  - Add an "acceptable in speech" class: sentence fragments, false starts and colloquial forms are not errors in spoken English.
  - Cap issues surfaced per recording at the top 3 by priority, to avoid overwhelming the user.
- **Pronunciation.**
  - Only promote a phoneme issue to a chapter if it recurs across recordings, is low-scored across several words, and has high intelligibility weight.
  - Phrase it as "clarity", never as "accent".
  - Let users mark an issue "this is my accent, fine", which down-weights it permanently.
- **Meeting privacy.**
  - *Data use:* derive exercises from the `mic` track only. Use `others` transcripts only as context for discourse judgements, never quoted verbatim in exercises.
  - *Before sending text to the LLM:* strip names, emails, numbers and company terms (regex plus NER, or a cheap LLM pass), and show the user any meeting-derived sentence before it becomes a reusable item.
  - *Storage and controls:* keep clips local to the data dir. Let users exclude a meeting or delete its derived exercises, and have deletion cascade.

### Gaps
- I found no study measuring LLM overcorrection on *spoken* (transcribed) learner English, or on learners' reactions to overcorrection in apps.
- I found no sources on privacy practice for meeting-derived learning content.

## 8. Recommended architecture sketch (synthesis)

### Takeaway
Use the shipping pattern: code decides, the LLM fills typed templates, validators gate the output, and evidence accumulates. Re-plan after every recording, with visible-path stability rules.

### Cited Findings
- The pieces are supported above: template filling plus selection ([Duolingo](https://blog.duolingo.com/large-language-model-duolingo-lessons)); extract-then-explain ([GEE!](https://arxiv.org/abs/2311.09517)); schema-guaranteed outputs ([OpenAI](https://openai.com/index/introducing-structured-outputs-in-the-api/)); deterministic tools for computation ([Khan Academy](https://blog.khanacademy.org/khanmigo-math-computation-and-tutoring-updates/)); prompts over recasts ([Lyster and Saito 2010](https://resolve.cambridge.org/core/journals/studies-in-second-language-acquisition/article/oral-feedback-in-classroom-sla/4999EE1C8379B2BF026B148EAF373CA1)); spaced review ([Settles and Meeder 2016](https://preview.aclanthology.org/landing_page/P16-1174)); intelligibility priorities ([Levis](https://www.cambridge.org/core/books/intelligibility-oral-communication-and-the-teaching-of-pronunciation/setting-priorities/75A52DB61A1B2E84AF64C180F546FD7A)); threshold, repeat and own evaluation for Azure ([Microsoft Learn](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/speech-service/pronunciation-assessment/characteristics-and-limitations-pronunciation-assessment)).

### Inferences: data flow

```
Recording (mic track; others = context only)
  │
  ▼
1. ANALYSIS (existing)
   Azure: verbatim transcript, word/phoneme accuracy, prosody, fluency, fillers, confidences
   LLM (structured output): grammar edits as ATOMIC diffs {span, original, fix, type},
     vocabulary, discourse judgements, each with quoted evidence
   Validators: minimal-edit diff check; 2nd-pass verifier on each grammar edit; drop low-ASR-confidence spans
  │
  ▼
2. ISSUE NORMALISER (code)
   Map findings to a canonical issue taxonomy (e.g. phoneme:/θ/, stress:word, grammar:past-simple,
   filler:"like", discourse:answer-first). Store instances {issue_id, recording_id, clip_ref,
   sentence, opportunities, score, confidence, source: meeting|practice|dictation}
  │
  ▼
3. LEARNER MODEL (code, SQLite)
   Per issue: rate per opportunity (EWMA), confidence, intelligibility weight, mastery state
   (new → practising → checkpoint-passed → graduated → review-due), HLR-style half-life for review.
   Overall level and goals derived from it.
  │
  ▼
4. PLANNER (pure function, code)
   priority = severity × frequency × confidence × intelligibility_weight × focus_multiplier
   Stability: freeze current chapter; hysteresis for the next; soft "coming up" list
   Inserts spaced review steps; retires graduated issues; writes plan_version + "why changed"
  │
  ▼
5. STEP GENERATOR (LLM fills typed templates, lazily, cached)
   Chapter = [hear → spot → choose_fix → say_it(×2–3) → transfer → checkpoint]
   Inputs: the user's own sentence + clip, the verified fix, domain context (sanitised)
   Strict JSON schema per step type; validators: CMUdict minimal pairs, diff limits, verifier pass,
   TTS round-trip; cache key = hash(template_v, issue, source_sentence, model)
  │
  ▼
6. CHECKPOINT (speech)
   a) scripted re-say: Azure with exact reference text; pass = 2 of 3 attempts ≥ threshold
   b) transfer: unscripted prompt; Azure + rubric LLM judge on verbatim transcript (evidence, not verdict)
  │
  ▼
7. UPDATE
   Checkpoint results + later real recordings (passive evidence) → learner model
   Graduate when checkpoint passed AND rate stays low over N recordings with enough opportunities
   Reappearance → reopen as a short review chapter. Loop to 4 after every recording.
```

- **Cost control.** LLM calls happen only in step 1 (already per recording) and for *new* steps in step 5. Re-planning itself is free. Generic items are shared across users through the cache.
- **Evaluation harness.** Keep a fixture set of recordings with hand-labelled issues (extending `npm run fixtures`). Assert, as regression tests on prompts and models, that the validators reject the known-bad corrections and the planner output is stable. Microsoft explicitly advises customers to evaluate PA on their own scenario data.

### Gaps
- None of the architecture as a whole has been validated end to end in published work. It assembles individually evidenced components, plus design inferences for stability, placement and privacy.
