# YKC Mobile

React Native / Expo implementation of the V81 handoff with a searchable catalogue of all 170 screen states.

From the repository root run `pnpm web`, or use `pnpm ios` / `pnpm android` with the corresponding native toolchain. In the app open **My Corner → Browse all screens**. Welcome is `/screen/100` and the complete list is `/screens`.

Routes remain thin. Feature data folders contain generated native presentation fixtures; `src/design-system` renders them using native components. The original HTML/JavaScript is not shipped or embedded in a WebView. See [the implementation notes](../../docs/architecture/native-handoff.md) for layering, regeneration and demo limitations.
