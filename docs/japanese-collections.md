# Japanese in Hybrid Learning Collections

Japanese is the BCP 47 target `ja-JP`. It reuses the existing Collection ID,
words, scheduling, review events, offline stores, voice recordings and calendar.
Existing English, Chinese, French and Spanish behaviour and data remain intact.

## Production dependency and approval boundary

Read-only production inspection on 2026-12-10 confirmed project
`kharmbwoqeqnczrkbjkc`. Phase 2 is active, ownership RLS is enabled, and
learning_details is installed. Japanese is absent from learning_languages and
the proficiency constraint accepts no JLPT levels. It cannot be enabled through
client code alone. No production migration has been run for this change.

The app requires the explicit `japanese_ready` snapshot bit; stale/old snapshots
cannot expose Japanese Collections. Profile shows a disabled setup-required
option until installation is verified and separately activated. Existing
Collections continue working. The client does not execute SQL migrations.

Approval sequence (using the connected Supabase project, no phone copy/paste):

1. `supabase/japanese_preflight.sql` — read-only actual dependency inspection.
2. `supabase/japanese_fingerprint.sql` — fresh 15-relation full-data baseline.
3. **After explicit approval only:** `supabase/japanese_enable.sql` — atomic
   installation with short lock/statement timeouts. Adds only a catalog entry,
   the Japanese/JLPT check constraint and marked functions. No new tables or
   columns, no RLS changes, no vocabulary/history backfill or rewriting.
4. `supabase/japanese_verify.sql`, then the identical fingerprint file. All
   14 other relation hashes must match; languages grows from four to five,
   and the legacy catalog subset hash must equal its original complete hash.
   Installation must still report snapshot_capability=false. Investigate any
   unexpected differences before activation; never restore over legitimate edits.
5. `supabase/japanese_activate.sql` — separately guarded activation after
   verification. It requires marked RPCs, correct ACLs, enabled RLS, validated
   levels and all 30 starter items. It only extends the snapshot capability.
6. Repeat verification and fingerprint comparison; snapshot_capability=true.

The read-only baseline saved during implementation is informational: recapture
immediately before approved installation. Normal concurrent learning changes
hashes; pause learning briefly for meaningful comparison. Fingerprints are not
backups and do not inspect recording file bytes. This sequence never deletes
or overwrites user data.

## Readings and lookup

- Exact Jisho/JMdict or fallback Jotoba/JMdict headword readings are checked for valid kana. Multiple
  conflicting readings are omitted instead of guessing the intended reading.
- Curated Discover entries carry reviewed readings. Saved Add candidates persist
  their reading in existing learning_details. Public lexical readings are also
  cached locally; Library never bulk-fetches readings.
- Short words use semantic ruby. Longer readings use wrapping secondary text,
  avoiding an unbreakable ruby box on narrow screens or larger text sizes.
- Review can show/hide furigana per Collection session. Profile persists furigana,
  optional romaji (off by default) and auto pronunciation. Romaji is a deterministic
  kana transliteration, never an unverified AI reading.
- The existing shared controller speaks the complete item with ja-JP. Japanese
  never renders UK/US. Actual speech depends on available Japanese device voices.
- Standard lookup reuses translation memory. Kana identifies Japanese; exact
  Japanese lexical matches resolve ambiguous Han-only input. Users can explicitly
  choose the input language where Chinese/Japanese spelling overlaps. Chinese
  inputs translate into Japanese, and explanations remain editable. Failed
  providers preserve manual saving and drafts. Upstream free-service quotas apply.
- Jisho/JMdict and Jotoba/JMdict definitions retain attribution and the EDRDG licence link. Translated
  meanings are labelled as translation results, never dictionary quotations.

## Japanese Discover

The existing English Discover schema has owner-level profile keys and its RPCs
intentionally select the original English Collection. Japanese does not reuse or
reset that history. Its bounded starter history lives inside the existing owned
Collection preferences JSON (`japanese_discover_v1`), not a competing collection
model. A row-locked, owner-checked RPC handles get/know/save/next, rejects stale
positions and reuses existing duplicate guards, word inserts and add-event
triggers. Saved items enter the normal Review schedule. Preference updates merge
only allowed booleans server-side, preserving concurrent Discover history.

The starter bank has 30 authored bilingual entries, six per N5–N1 band, with
Chinese and English meanings. Difficulty is editorial guidance, not an official
JLPT vocabulary list or proficiency test. Existing Library entries and completed
items are excluded; the set ends honestly when exhausted. It does not silently
repeat or ask Gemini to fill gaps. The sources page describes the limited scope.

## Existing AI infrastructure

Translation, AI Meaning, collocations, Related, Compare and Explore reuse the
existing authenticated Gemini routes, model allowlist, persistent cache, consent,
timeouts and rate limits. Validators accept Japanese scripts and examples; JLPT
levels pass through instead of becoming unspecified. Japanese prompts distinguish
particles, conjugation, transitivity, register and intended sense; readings are
not generated or trusted from AI. Keys and billing are unchanged. No Gemini
request runs solely because a new Collection or component renders.

## Verification limits

Unit tests execute SQL only in local PGlite, including idempotent installation,
separate activation, exact fingerprint preservation, unchanged policies,
owner isolation, retry-safe saves, JLPT changes and safe preference merging.
Chromium/WebKit fixtures exercise Profile, Add, Japanese IME, lookup, readings,
TTS controller calls, Library, Review/offline queues and Discover at 320–430px.
These fixtures are not physical iPhone or PWA tests and do not verify speaker
output or live Gemini linguistic quality. Production Japanese remains gated
until the approved SQL sequence succeeds.

Release checks: typecheck, lint and production build passed. The full unit suite
passed 227 cases; the final SQL-specific rerun passed 12 tests. Both Chromium and
WebKit passed all 26 final acceptance cases (14 Japanese plus 12 prior UX cases).
The broader 80-case existing/Japanese compatibility selection passed after
updating one obsolete transparent-highlight assertion to the previously shipped
lime style, and rerunning the long WebKit offline session with sufficient test
time after CPU contention. Separate 320/375/390/430px checks verified that long
Add forms scroll the entire Save action above navigation; screenshots capture
settled states, rather than a half-complete Reveal animation.

Production provider check found that Vercel's Jisho path returned 503 while the
same public query worked from the Cloud proxy. A structured, documented Jotoba
API fallback is therefore used after a bounded primary attempt; it accepts only
exact written forms and unique kana readings. A final exact curated-reading
fallback has no dictionary definitions, so it cannot falsely attribute editorial
content to a dictionary. Provider provenance and upstream failure classification
are retained in API metadata. Requests remain deduplicated and cached; no paid
provider or client key is introduced.

The provider follow-up passed typecheck, lint, build, all 228 unit cases, and the
14 Japanese workflows again in each browser, including persistence of Jotoba
reading provenance. No extra database dependency is needed for this fallback.
