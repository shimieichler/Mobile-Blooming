---
name: Map page overrides
description: How this app reshapes the web project's map page, and how to check it without paid Google loads
---
- The map page belongs to the separate web project; this app reshapes it only through injected CSS/JS keyed on the page's data-testids. If the web renames a test id, that piece silently falls back to the web layout.
- **Why:** the web repo is not in this workspace.
- Check it in headless chromium: open the page's /from-app route with fetch stubbed, ReactNativeWebView stubbed, maps.googleapis.com blocked and a fake window.google, so nothing is billed and no real data is touched.
- Work mode on the map is caught when the page saves its run to sessionStorage, then started as the app's own run.
- The web project is edited while this app is worked on: anchor to data-testids, not Tailwind class names, and recheck the layout before pushing.
- Anything measuring a menu from an observer must stop once the element is detached, or closing it freezes the page.
