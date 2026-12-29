---
name: Android windows and WebView
description: Things that work on iPhone and in the browser but fail only on Android
---
- An RN Modal is a separate Android window; with only statusBarTranslucent its content can sit under the clock. Draw full-height layers in the app window, or set navigationBarTranslucent too.
- react-native-webview on Android reports a message sender as a bare origin (no trailing slash); iPhone gives the full URL. Compare both.
- expo-blur does nothing on Android without blurMethod and a BlurTargetView; real blur needs Android 12.
- The map is the web project page: in the app its wide layout still reserves the web side-menu room unless overridden.
