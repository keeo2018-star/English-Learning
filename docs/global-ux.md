> Updated by [ux-completion.md](./ux-completion.md): lime inline highlights, full saved meanings and measured persistent-title Reveal motion supersede the earlier bold-only presentation.

# Shared interaction refinement

No database, RLS, billing or scheduling changes.

## Geometry and motion

Tokens live in `components/ui/design-system.css`: sheets 28px, primary cards 24px,
secondary cards 16px, fields 20px. Pills and circular icon utilities retain their
shared control tokens. Small visible audio utilities retain transparent 44px hit
areas. Primary, outlined secondary, neutral tertiary and icon button variants
share the same focus and press rules.

Press/state/expansion durations are 120/200/280ms with a shared easing curve.
Reduced motion suppresses animation and smooth scrolling. Cards animate on mount,
not ordinary updates. Review uses opacity only so action targets do not move.
Shared Disclosure animates measured native-details height, supports reversal,
keeps visited editors mounted and unmounts media on close where requested.
Explore uses a controlled grid collapse; hidden content is inert.

## Review

The existing application grid subtracts bottom navigation and safe areas from the
dynamic viewport. A Review card fills the remaining space. Its study region is
independently scrollable; the action region is a nonshrinking sibling in the same
card. Reveal meaning and the two ratings occupy identical geometry. Unrevealed
vocabulary is centered in the available study region. A confirmed next-card key
resets only that study region. Reveal no longer scrolls the application frame.
The previous reveal-centering helper is retired. This supersedes review-reveal.md's
original root-page automatic scrolling design. Scheduling, event identity,
write guards, toast lifetimes, Collection isolation and error recovery remain.

## Vocabulary emphasis

HighlightWord safely renders React `strong` text with weight 700, transparent
background and inherited text metrics. Exact validation remains the default in
highlightParts. Only visual emphasis opts into conservative inflections; no
meaning/example quality checks are relaxed. Unicode boundaries, Chinese word
segmentation, apostrophes and original whitespace are preserved. This is not a
complete morphological analyser.

## Explore

Short collapsed items use two columns when the content container is at least
300px wide. Long and expanded items span the grid. Existing results remain mounted
while saving or following up. No animation or layout state initiates an AI call.

Explicit requests for the twelve Western astrological signs, twelve months or seven days of the week use a
curated, language-aware reference set. All required members are returned without
Gemini or the usual ten-item truncation, after existing authentication and
Collection ownership checks. Completeness is derived from that known membership,
never from an unverified model claim. Source metadata uses the existing details
JSON; no schema change is required. Astrological personality claims are not shown
in collapsed meanings and cultural context is labelled in details.

Open topics and deeper conversational follow-ups continue using the existing
Gemini cache, lease, quota and timeout workflow. Unknown finite sets do not receive
an invented completeness indicator. Reference sets do not claim dictionary or AI
provenance. Editing a reference title invalidates its original attribution.
