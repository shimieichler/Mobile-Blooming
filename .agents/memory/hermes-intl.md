---
name: Hermes Intl limits
description: Which Intl APIs are safe in Expo Go (Hermes) vs web-only
---
Rule: never use `Intl.RelativeTimeFormat` (or `Intl.ListFormat`, `Intl.PluralRules` without checking) in app code; hand-roll relative times for every language.

**Why:** Hermes on Expo Go has no `Intl.RelativeTimeFormat`; `new Intl.RelativeTimeFormat()` throws "undefined cannot be used as a constructor" on device while web works fine (seen 2026-10-12 as a red-screen render error inside TaskCard).

**How to apply:** `Intl.NumberFormat` and `toLocaleDateString/TimeString` with options are fine. Test anything date/number related on the phone preview, not only web.
