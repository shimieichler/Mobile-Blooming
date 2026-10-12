---
name: Expo auth gating
description: Why the root Stack uses Stack.Protected instead of only an effect-based redirect
---
Rule: signed-in routes must be inside `<Stack.Protected guard={status === 'signedIn'}>`; login inside the signedOut guard.

**Why:** With only a `useEffect` redirect, expo-router renders the initial route (tabs) once before the effect runs; `useMe()` throws because user/settings are null. Seen as a blank web preview on first load (2026-10-12).

**How to apply:** Any new top-level route that calls useMe() must be registered inside the signedIn Protected block.
