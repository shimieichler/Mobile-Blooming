---
name: Native tab bar insets
description: Content hidden under the iPhone Liquid Glass tab bar, which browser checks never show
---
NativeTabs pads only a scroll view that is the first descendant of the tab screen. Screens with a header first, and any fixed bottom bar, get nothing: pad them by useSafeAreaInsets().bottom, which inside a tab already counts the bar.

**Why:** the browser and Android draw a different, custom pill bar, so a bottom bar can look right there and sit under Apple's bar on iPhone.
**How to apply:** use the shared tab inset hook for anything at the bottom of a tab, and say iPhone is unverified until the user looks.
