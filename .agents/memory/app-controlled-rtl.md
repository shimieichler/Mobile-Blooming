---
name: App-controlled RTL (Yiddish)
description: Layout direction is owned by the app via useTheme().rtl helpers, never by I18nManager; rules for new UI code.
---
**Rule:** Direction comes from `useTheme().isRTL` / `rtl` helpers (src/theme/rtl.ts). Never use `flexDirection: 'row'`, RN `marginStart/End`, `paddingStart/End`, `start/end`, `border*Start/End*Radius`, or `I18nManager` in app code. Use `Row`/`rtl.row`, `rtl.margin/padding/position/radius`, `rtl.alignStart/End`, `HScroll` for horizontal scrollers, `mirror` on directional icons.

**Why:** The native I18nManager flag only applies after a full process restart, is unreliable in Expo Go and absent on web; the user saw Yiddish text in an LTR layout on device. App-controlled mirroring switches instantly and identically on iOS, Android and web. The native flag is pinned to LTR in setupI18n so nothing mirrors twice. On web, do NOT set `document.dir` (would double-flip row-reverse).

**How to apply:** Any new screen/component must read `rtl` from `useTheme()`. Tab order is reversed in `yi` in `(tabs)/_layout.tsx` with `unstable_settings.anchor = 'index'` keeping Today initial (NativeTabs does not forward initialRouteName). Root Stack uses `slide_from_left` in `yi`. Swipeable actions in TaskCard are physical left/right and already flip via `isRTL`.

**Verification trick:** The Screenshot tool renders blank for this app (fonts load slowly). Use headless chromium over CDP instead: `/repl/tools/bin/chromium --headless=new --remote-debugging-port=…` driven by a small node script using the global `WebSocket` (see /tmp/cdp-walk.mjs pattern: Runtime.evaluate to click, Page.captureScreenshot). Works behind login since mock login is a plain button.
