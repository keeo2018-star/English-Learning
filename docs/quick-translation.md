# Native selection quick translation

Long-press uses the browser's native text selection. A bounded word/phrase
selection inside opted-in learning text opens a small anchored, non-modal popup
after pointer/touch release and 240ms of selection settling. Selection-handle drags defer the popup; touch cancellation clears pending work. There are no custom press timers, text
replacement, pointer capture, context-menu prevention or global selection rules.
Native selection and copying remain intact. Interactive controls and editable
fields are excluded; Related vocabulary text explicitly opts in while retaining
normal button taps. A keyboard-only Translate selection action becomes visible on keyboard focus and provides manual input
and uses Intl.Segmenter for language-aware caret word lookup, including Chinese.

The popup shows a concise meaning, optional shared pronunciation, Open Dictionary
and Save when a Library callback is available. Dictionary scopes register inside
the sheet portal so Open Dictionary uses the existing navigation trail rather
than nesting sheets. Library All browsing keeps the entry's own Collection.
Other entry points open one shared Dictionary sheet. Review text only opts in
after Reveal; newly saved words do not displace the revealed Due Review card or
record ratings. Discover quick saves create Library records without advancing
Discover or recording an I know it action.

`/api/quick-translation` reuses UAPI dictionary, CC-CEDICT and MyMemory through the
existing lookup modules. English dictionary meanings can be narrowed when the
surrounding sentence supplies positive sense evidence; unsupported ambiguity
is not resolved from spelling. Whole expressions are looked up as units, never
assembled from separate word translations. Short Chinese dictionary headwords
use CC-CEDICT when available. French, Spanish and other directions reuse the
existing Collection translation path. Context is not sent to those external
services; it is used locally for conservative sense matching.

Gemini is never called automatically by long-press. When existing authenticated
AI status permits it, Explain in context explicitly invokes the existing
translation route, server key, free-tier gate, cache and quota. It sends the
selected text, surrounding context, the explicitly labelled saved sense when available, and learning settings, not personal notes,
recordings or the entire Library. This task changes no billing settings.

Explicit contextual results can be collapsed/restored and are cached within the current provider by Collection, languages, level, selection and sense. Failures retain the dictionary result with an explicit Retry context action.

Successful public lookup responses are bounded and cached by phrase, context,
source/target and explanation language in memory. Stale requests are cancelled
or ignored. Standard lookup has an 18s client limit; existing upstream timeouts
remain. Errors provide retry; failed saves retain the result and an idempotent
request ID. Existing personal meanings are never overwritten. Workspace and
Discover share the same authenticated insert/retry helper and existing database
duplicate guards. No migration is needed.

The native Popover API places the popup above a modal sheet where supported;
older browsers use a fixed popup within the active dialog. Bounds respect the
visual viewport, Dictionary header, bottom navigation and the selected sentence. A pure positioning helper reserves clearance for native selection handles and the copy menu, chooses a free interval above/below the sentence, and limits internal scrolling to constrained viewports. The 288px content-sized popup uses compact icon/text utilities with separate 44px hit targets; source details stay out of its default view. Keyboard input keeps focus; the popup
does not steal focus during automatic native selection. Outside taps, scroll,
Escape and navigation dismiss it. Chinese composition is not interpreted as
selection or an Enter-to-save command.

Pronunciation utilities no longer use data-selected/aria-pressed for playback.
Those attributes previously triggered the global black selection/knockout mask,
turning the 44px hit target into a black pill and masking the speaker. Utility
buttons now use data-playback with a subtle grey face, a 30px outlined surface,
a 44px target and stable icons. Long IPA uses flexible text tracks or two compact
rows while buttons retain their size. No audio controller or accent logic changed.

Browser verification uses isolated Supabase/model fixtures. Real iPhone Safari
callout handles, installed PWA behaviour, microphone interruption and live Gemini
quota require hardware/account testing; simulated IME and visual viewport tests
do not establish those physical-device behaviours.
