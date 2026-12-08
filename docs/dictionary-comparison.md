# Dictionary exploration and comparison

The shared Dictionary sheet presents personal meaning and its primary example
before exploration. Related Words uses the existing sense-aware lexical provider
and Collection-specific Library saves: four initial cards, six maximum. Synonyms,
contrasts, concepts and families keep their distinct relationship labels.

Compare Words is independent of lexical results and collapses independently.
Legacy enrichment caches are read without writes or regeneration: coreMeaning,
register, situation and example map to compact cards. Original explanations
remain under optional earlier notes. Missing fields and a missing key difference
are not fabricated. Users can explicitly request a new key difference when AI
is available.

New comparisons use the existing `/api/ai-dictionary` route (`comparison` and
read-only `comparison-cache` modes), authenticated Supabase client, owner-scoped
`noted_ai_entries` cache and `noted_ai_reserve/finish/fail` quota/lease RPCs. No
migration or billing change is needed. The cache key includes the exact requested
terms, languages, selected sense, level and part-of-speech hint; the old learning
notes keys are unchanged. Cached content remains readable if generation is off.
Only the existing server-configured, explicitly enabled Gemini provider is used.

Structured output:

```json
{
  "compared_terms": [
    {"term":"...", "meaning":"...", "tone":"...", "when_to_use":"...", "example":"..."}
  ],
  "key_difference":"One concise distinction."
}
```

Requests contain two to four distinct learning-language terms including the
current item. The UI chooses at most two alternatives from cached sense-filtered
AI candidates or validated synonyms/contrasts. Responses must match the exact
requested set; duplicate, extra, missing or malformed terms are rejected. Meaning
and key difference are required in the explanation language; other fields are
optional. Examples not containing their term are omitted. Text is bounded and
plain. The model is instructed to preserve casing, selected sense and grammar,
and to return no comparison when uncertain. This validation is structural and
conservative, not a guarantee of model factual accuracy; the UI labels it AI.

Generation is explicit, with no retry on collapse/reopen. Cache reads are bounded
to eight seconds, client generation to 23 seconds and provider generation to 18
seconds. Navigation cancels/ignores stale results. Errors retain previous cards
and never modify saved meanings. Mobile comparison cards stack; wider sheets can
use two columns. Examples remain secondary and expandable.

Regression coverage: parser identity/locale/casing/legacy preservation, route
auth/quota/cache/failure handling, 2/4/6 related cards, independent empty states,
cached/fresh results, missing fields, stale navigation, saving and same-sheet
navigation, narrow layouts and accessibility text. Browser fixtures use isolated
mock accounts and model responses, with no production user writes. Real iPhone
Safari/PWA hardware and live authenticated Gemini quota remain manual checks.
