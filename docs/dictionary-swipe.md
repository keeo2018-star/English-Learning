# Dictionary swipe-to-dismiss

The existing shared `Sheet` owns this interaction. Dictionary opts into it using its existing `swipe` prop; other sheets retain their previous behaviour. No gesture package, database, API, colour, font or corner-radius changes are introduced.

## Behaviour

- Drag from the small 36 × 4px indicator or sticky header at any reading position. Existing Close, Escape and backdrop actions remain available.
- Touches that start in the body can dismiss only if that body was already at rest at the top (within 1px). A gesture started mid-scroll, started upward or inside a nested scroller never transfers into dismissal after reaching the top. Mouse/pen dragging is limited to the header; ordinary body selection stays native.
- An 8px directional slop separates taps/horizontal gestures from deliberate downward dragging. Close at 100px distance, or at least 40px with downward release velocity of 0.65px/ms. Velocity uses the last 100ms and includes the release position; pausing before release removes the flick shortcut.
- Return/close transitions last 180ms with a 240ms fallback for missing transition events. The sheet follows the finger via a CSS translation and slightly fades the existing backdrop. Upward displacement is clamped to zero. Reduced motion skips automatic transitions.
- Body motion beginning after a 300ms stationary hold is left to native selection. Visible native selections inside the sheet, selection handles, focused editors, keyboard transitions, interactive controls, nested dialogs and quick-translation popovers prevent dismissal. A retained background-page selection does not disable the header.

## Lifecycle and performance

`use-sheet-swipe.ts` replaces the previous header-only touch effect; touch and mouse/pen input share one mutable gesture state. Touch pointer events are not handled twice. Once a browser owns a non-cancelable content scroll, the gesture is abandoned. Single-touch identity, pointer capture/release, cancellation, lost capture, resize, visual viewport, selection, focus and visibility interruptions are handled.

The controller updates CSS variables in requestAnimationFrame, without per-move React state. It keeps the latest close callback in a ref, so asynchronous Dictionary updates do not reinstall the gesture. A temporary height snapshot during motion prevents late content from moving the header under the finger; all motion styles disappear when settling finishes or the component unmounts.

Successful dismissal calls the same guarded close callback as the existing button after animation. The existing dialog cleanup restores background/page-frame scrolling, focus and reading position; Dictionary-owned audio and iframes stop through normal component cleanup. Reset occurs before the callback so a refused close cannot leave an offscreen modal blocking taps. Listeners, capture, animation frames and timers are released on interruption/unmount.

## Verification

Pure gesture tests cover distance, recent velocity, holds, axis locking, upward clamps and resumed offsets. Chromium native CDP touch tests verify ordinary reading scrolls, momentum protection and a fresh downward gesture at the settled top. Portable Chromium/mobile WebKit cases cover slow/fast/short drags, header dismissal mid-reading, expanded/long content, text selection, quick translation, IME editing, keyboard changes, nested scrolling, interruptions, late data, reduced motion, focus, scroll position and audio cleanup. Existing Dictionary edit, Chinese IME, Profile sheet and translation regressions remain covered.

Browser tests use isolated Supabase/model/audio fixtures and do not write production learning data. Simulated WebKit/visual viewport/IME checks are not physical iPhone Safari or installed-PWA verification. Actual iOS selection callouts, hardware keyboard behaviour and device audio remain device checks.
