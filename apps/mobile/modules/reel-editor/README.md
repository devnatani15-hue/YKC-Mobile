# reel-editor

Local Expo module behind the reel maker (`src/features/create/presentation/reel`). It joins clips into one MP4
(trim, speed, sound, colour filter, text and stickers that can be turned and timed, music) and grabs still frames.

- Android: AndroidX Media3 Transformer. Keep `media3Version` in `android/build.gradle` equal to the one in `expo-video`.
- iOS: AVFoundation. `ReelComposer.swift` has no Expo dependency.

Native code: a change here needs a new app build, not only a reload. When the app starts relying on new native
behaviour, raise `VERSION` in `index.ts` and the `version` constant in both `ReelEditorModule` files: older builds then
hide the reel maker instead of making wrong videos.

The preview is drawn in React Native, the video in native code. `drawOverlays` (Android), the text layers in
`ReelComposer.swift` (iOS) and `overlay-text.tsx` must stay the same in size, fonts and position.
