# Sense-aware Related Words and independent Compare

## Root cause

Related Words previously used only Datamuse candidates plus dictionary metadata, with literal lexical sense evidence as a gate. It did not consume Gemini recommendations and rendered only in the English/Chinese default Collection. Compare required at least two pre-existing terms from lexical results or legacy enrichment comparisons; without them its entry point returned null. Legacy AI comparisons also underwent substring/topic matching and could be removed even when the model supplied useful distinctions. Metadata lookup failures were counted as empty results.

A production read-only check on 2026-12-08 returned 23 Datamuse candidates for **dispute**, including conflict, difference of opinion and disagreement. The dictionary returned noun and verb senses and verb-oriented synonyms. Thus zero visible cards did not establish zero provider data, nor did a successful AI Meaning imply that Compare had candidates. The old disconnect was reproduced against the production UI using an isolated cached AI Meaning with no comparisons.

## Integration

The existing `/api/ai-dictionary` route now accepts `connections-cache` (read-only) and `connections` (explicit generation). It reuses server credentials, model allowlist, free-tier gate, authenticated owner cache, `noted_ai_reserve` lease/rate limits, `noted_ai_finish`, and `noted_ai_fail`. A new hash namespace includes the term, saved meaning, selected sense, part of speech, bounded example, target/explanation languages and proficiency. No SQL or billing changes are required. Existing enrichment and comparison cache namespaces remain readable and unchanged.

Gemini recommends up to six terms; four to six are requested when useful, fewer/none are accepted rather than padding. Each candidate contains a short meaning, a typed relation, a concrete relevance reason and whether comparison would teach a useful distinction. Relations distinguish similar meaning, contrast, true word family, related concept and contextual expression. Validation checks entry/sense/language identity, scripts, bounds, duplicates/self references, known sense conflicts, optional example membership and safe plain text. This is model-grounded learning help, not verified dictionary content or a guarantee of factual correctness. Cards say AI and preserve source information.

Dictionary and AI states remain independent. English lexical results retain their conservative sense checks; non-English Collections do not call English Datamuse or dictionaries for recommendations. Supplementary dictionary failures are recorded as errors, not successful empty searches. Related and Compare share one hook and one in-flight explicit generation. Cache reads never generate or consume a model reservation. Navigation cancels stale work. Client cache reads are bounded to eight seconds, generation to 23 seconds, provider calls to 18 seconds; existing route duration is 30 seconds.

## Interaction

When lexical suggestions are insufficient, **Generate related words** is a compact explicit action. Common learning words/expressions are not hardcoded in the app. Valid AI cards merge with lexical cards, deduplicate and cap at six. The same existing authenticated Collection save callback initializes learning state and prevents Library duplicates; user meanings are never updated by this flow.

**Compare meanings** remains available when AI is available even with no lexical/enrichment candidates. Opening it can find comparison candidates directly from the active term and sense. The optional **Choose comparison terms** disclosure explains relevance and lets users select up to three alternatives; the current term stays included. New AI candidates require an explicit **Generate comparison** action. Legacy cached comparisons remain usable without regeneration and preserve their original requested set by default.

Comparison generation uses validated `compared_terms` rows with `short_meaning`, optional `tone_or_register`, `when_to_use`, optional `contrast_example`, and one `key_difference`. Exact requested terms are enforced. Old `meaning`/`tone`/`example` aliases remain compatible; normalized API results expose both field names without duplicating text on screen. Invalid examples, unexpected terms and known conflicting senses are rejected. Comparison examples remain collapsed by default.

## Verification boundaries

Automated coverage uses isolated model/Supabase fixtures, provider/route tests and Chromium/mobile WebKit. It covers dispute, side quest, allegation, incarceration, awkward, pot calling the kettle black, French/Spanish expressions and Chinese learning; cache/quota/auth failures, duplicate candidates/saves, concurrent actions, cancellation, timeouts, empty states, narrow layouts, legacy content, translation, offline review and Collection isolation. Production smoke tests use isolated data and do not write real learning records. Actual signed-in Gemini responses/quota and physical iPhone/PWA behaviour require account/device testing; no live paid generation is used for verification.
