# Complete rendering and motion acceptance

## What was actually reproduced

The audited baseline is main a535f37. Fresh production Chromium recordings already
showed a persistent selection indicator moving continuously in Library and Review.
The previous static screenshots were insufficient evidence, but missing sliding
code or a remount was not reproduced. The implementation is retained, measured and
standardised at 260ms / cubic-bezier(.22,1,.36,1). A phone's installed PWA cache and
physical-device accessibility preferences cannot be inferred from these checks.

There were still duplicate button definitions: 38/32px native sizes versus shared
44px controls, outer offset focus rules and component-specific surface rules.
Those rules now live in controls.css rather than competing with globals.css.
A single synchronous input-modality boundary keeps pointer focus quiet while
keyboard focus remains visible. Focus on compact utilities is drawn on their
visible surface, not on both the 44px hit area and inner pill. The 1.5px border
is pixel-quantised by the browser; tests check the token and geometry, not a false
assumption that every device returns exactly 1.5px in computed styles.

Review previously used auto margins on the whole growing content stack. Revealing
simply repositioned that stack immediately, with no title movement animation.
The shared example component also hardcoded grey captions and translations, which
are unsuitable on saturated blue. Default grey speaker surfaces could inherit a
white icon. These are presentation/data-flow issues, not database problems.

## Shared boundaries and geometry

Existing 28/24/16/20px sheet/card/input radii and palette remain. Shared standard,
compact, CTA and icon touch sizes remain 48/44/56/44px. Utility surfaces can remain
visually smaller. A 1.5px control border, single inset keyboard outline, no shadow,
.98 press scale and 120ms feedback are shared. Add editor borders are not changed.
Pointer focus suppression is restricted to interactive controls, never text
editors or the document's text selection.

## Review layout and Reveal

The existing title and pronunciation live in a persistent front element. A snapshot
is captured on the user's Reveal action; FLIP translates that element from its
measured previous position to its actual revealed layout over 300ms. No duplicate
heading, font distortion, fixed timeout or per-frame React updates are used.
Meaning enters over 220ms with a 90ms delay; the example starts 60ms later. Reduced
motion uses the final layout immediately. A reading/selection gesture finishes
in-flight motion without scrolling the user's content.

The study region scrolls independently; the sibling action region stays at the
same bottom location. All saved meaning text is rendered. Examples over 1200
characters have an explicit Read full example disclosure retaining the complete
source and translation. The footer presents recoverable rating errors above the
buttons without shifting their bottom location. A confirmed next-card key resets
content scroll; a failed write preserves the revealed word and pending content.
The existing scheduling, event IDs, audio cancellation and offline queues are
unchanged. Random Review reserves space for its existing delete touch target.

Old Review direct-child layout overrides are replaced by review.css. Card overflow
is not hidden to conceal learning text. Very small viewports can scroll the outer
layout if its chrome cannot fit; ordinary content uses one active study scroller.

## Readability

Reference examples use inherited foreground tokens. Light learning cards use the
existing dark foreground; blue cards use white for captions and translations.
Controls with a grey visible surface use a dark icon. Actual computed text and
control contrast is measured on pink, coral, green and blue, targeting >=4.5:1.

HighlightWord safely renders inline mark elements with existing lime, dark text,
700 weight, a 4px radius and minimal horizontal padding. It keeps native selection,
copying, expression wrapping, Unicode boundaries and the existing conservative
inflection matching. No HTML insertion or record rewriting is involved.

Library retains its editorial rows, 16px padding, 5px title/meaning gap, inline
metadata, subtle divider and full wrapped meanings. Search, Collection scope and
Dictionary scroll restoration are unchanged.

## Verification evidence

The UX acceptance suite samples real indicator and title coordinates on animation
frames and verifies intermediate positions, a live persistent DOM node, final
alignment, immediate selection and a stable action region. Chromium and WebKit
record raw videos. These are real browser recordings, not generated animations.
The report includes position JSON, colour measurements, mobile screenshots and
video. Broader suites cover Add, IME, Explore, Discover, audio, offline ratings,
Collection isolation, Library and Dictionary interaction.

No production schema, RLS, saved vocabulary, meanings, examples, recordings or
history is modified. No new paid API or billing change is introduced. Physical
iPhone Safari and installed-PWA behaviour remain explicitly unverified.

Release validation: typecheck, lint and production build passed; 221 unit tests
passed. Chromium: 80 core plus 16 feature-preservation cases passed (3 optional
capture cases skipped). WebKit: 79 core plus 15 feature-preservation cases passed
(4 capture/browser-only core cases and 1 desktop-only copy case skipped). One
parallel WebKit recording initially missed intermediate animation samples; all
12 acceptance cases passed in isolation and the complete 79-case suite passed
serially. The failed attempt is retained in the report logs rather than counted
as a pass. All nine embedded report videos were actually played in Chromium.
