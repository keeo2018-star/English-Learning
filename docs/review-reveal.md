> Superseded for Review layout by [global-ux.md](./global-ux.md): actions now stay in a dedicated card footer and only learning content scrolls. Toast and write-safety behavior described below is retained.

# Review reveal and confirmations

The persistent saved banner came from `saveEntry` writing a generic success string into the shared inline `message` state; only Add successes were classified as toasts. Review now confirms successful vocabulary writes with a `Saved to Library` toast, and successful Dictionary meaning edits with a short confirmation. Errors, offline sync information and actual compatibility warnings retain their existing handling.

## Confirmation lifetime

`useConfirmation` captures the originating route, Collection/account scope and mounted lifetime before a write. Only confirmed writes in that same lifetime may announce success. Duplicate detection returns without a new confirmation, and errors never create one. Navigating away, changing Collection/account or restoring a cached route invalidates earlier confirmation callbacks. Repeated genuine saves get new toast IDs and a fresh two-second lifetime.

The shared Toast still uses the existing zero-layout-space live-region anchors; Review supplies a 2000ms duration without changing Add's established duration. It chooses a visible anchor in the top sheet or active app frame, and follows existing Sheet open/close lifecycle notifications. Closing Dictionary moves a still-live confirmation to the page without restarting its timer. No toast changes page height or steals focus.

## Measured reveal alignment

`useReviewViewport` receives an explicit reveal intent before the state commit. It measures the actual card with ResizeObserver and animation frames, waiting for two stable samples (bounded at 12 frames so continuous layout changes cannot leave it pending). It then makes one alignment decision. Ordinary rerenders, delayed examples and returning from Dictionary never start another reveal scroll.

The available area comes from the actual `.wb-app-frame`, sticky header, navigation and iOS visual viewport rectangles, with 8px above / 12px below. Header settling is predicted before the single scroll. A fitting card is centred. For a taller card, the answer-to-ratings segment is centred when it fits; otherwise ratings are aligned above navigation and the rest remains naturally scrollable.

Browsers clamp `scrollHeight` to the viewport on short pages. The controller therefore measures the real content end, adding only the missing trailing scroll range. When centring would require a negative scroll position, it adds precisely the needed leading card space with a short 160ms compositor translation. These per-intent styles are cleared on the next card or unmount; no fixed-height panel, permanent oversized spacer or fixed rating bar is introduced. Reduced motion skips fades/alignment animation and uses instant scrolling.

Pointer/touch, wheel, scrolling keys, visibility and viewport interruptions cancel pending alignment and stop an active scroll/translation at the current position. An identity/version snapshot taken before grading prevents a slow successful response from moving the page after the user has resumed interacting. Successful grading starts at the next card (or completion state); failed grading retains the revealed card and error. Existing grade guards, event IDs, rate calculations, queue persistence, pronunciation and offline sync remain unchanged. Mode buttons reuse the existing rating-lock styling, blocking navigation while a rating commits without dimming/repainting their labels. The redundant Random review text inside the utilities row is removed; navigation, session progress and Auto toggle remain.

## Verification

Geometry units cover fitting/tall cards, answer prioritisation, the no-room case and true short-page underflow. Isolated Chromium/mobile WebKit fixtures cover 320–430px widths, small height, 22px base text, long vocabulary/meanings/bilingual examples, missing examples, rapid reveal/rating, failure/retry, completion, manual scroll interruption, late lookups, Dictionary return, genuine/failed/duplicate/stale confirmations, meaning editing and Collection switching. Existing spacing, rating-control, Random Review and audio regressions are included. Older Random Review assertions now inspect the current Dictionary's Last review details instead of retired row badges; a context-review fixture explicitly identifies its personal example source.

Tests and screenshots use isolated accounts/model/network/write fixtures. No production learning records, meanings or history are modified. There are no schema, RLS, API integration, dependency, colour, font or radius changes. Physical iPhone Safari, installed PWA, hardware keyboard and audible device playback remain unverified; simulated WebKit/visual viewport checks are not real-device testing.
