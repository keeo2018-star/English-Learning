> See [ux-completion.md](./ux-completion.md) for the consolidated 1.5px control boundary, keyboard-only visible-surface focus and continuous motion verification.

# Shared controls and editorial Library

No production schema, RLS, vocabulary or scheduling changes.

## Root causes

The native Select combined a 1px border with a 2px focus-visible outline offset
2px outside the control. Native select focus may remain visible after pointer
interaction. Multiple later rules repeated that outer outline. Select now shares
scoped input-modality handling; pointer focus is quiet and keyboard focus uses a
2px inset outline over the existing boundary. Text editors keep their established
focus behavior. Library browsing uses the shared SelectMenu, not another native
picker surrounded by an outer frame.

Segmented groups previously painted individual selected backgrounds, sometimes
through the global canvas knockout controller. That creates discrete surfaces,
not a moving selection. The old multiply blend mode also hides white text over
a shared black indicator. Segments and menu options opt out of knockout painting;
other existing selected controls retain their behavior.

## Shared system

`controls.css` reuses existing 28/24/16/20px geometry and palette tokens. Standard,
compact and CTA heights are 48/44/56px, with 20/16/24px horizontal padding. Icon
utilities retain transparent 44px hit areas and compact visible surfaces. Existing
Add editor borders and radius are unchanged.

Segments mounts one inert visual indicator and measures button layout offsets,
including resizes and font loading. Width and transform animate for 240ms with
cubic-bezier(.22,1,.36,1). State, filtering and aria-pressed change immediately.
Layout offsets ignore pressed transforms. No React state is updated per animation
frame, and the group is not remounted. Reduced motion changes position instantly.

SelectMenu is a reusable select-only combobox with listbox options, one selected
check, active-descendant navigation, Home/End, arrows, Enter/Space, Escape, Tab and
type-ahead. Keyboard focus stays on its trigger. Touch pointerdown is never cancelled: native WebKit suppresses its compatibility click when that event is prevented. Only mouse pointerdown is prevented to retain trigger focus; hover state also ignores touch. Its menu aligns with the trigger, can flip
above it, and repositions on viewport changes. Outside gestures dismiss it; keyboard
resizing does not prematurely close it. Opening/closing fade and move 5px over
180ms. Closing content is immediately inert while its animation completes. No
requests or paid integrations are associated with these visual transitions.

Press feedback uses .98 scale with the shared 120ms press timing. Compact utility
surfaces scale inside their stable hit areas. Anchored language controls scale only
their label so menu positioning remains stable. Editorial Library rows use quiet
background feedback without scaling the list.

## Library

Search remains the main input. Filters and browsing scope share a wrapping toolbar.
Learning-content checks stay collapsed and secondary. Result counts sit beside
subdued total statistics immediately above results. Total statistics use the
browsing scope, while result counts reflect search and type filters.

Rows are whole-row Dictionary buttons with 16px vertical padding, a 5px title/meaning
gap, small inline metadata, and a subtle text-column divider. Meanings wrap fully;
there is no two-line clipping. Stable vocabulary IDs, deferred IME-safe searching,
pagination and existing Dictionary focus/scroll restoration are retained.
