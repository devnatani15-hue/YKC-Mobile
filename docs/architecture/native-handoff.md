# V81 native screen implementation

The 170 states in the supplied `YKC-Mobile-V81-Visual-Review.html` are represented in a searchable native screen catalogue. Open **My Corner → Browse all screens**, or `/screens` in the web preview. Welcome and onboarding begin at `/screen/100`.

The app uses React Native View, Text, Pressable, TextInput, Image, Switch, Modal and ScrollView components. Supplied SVG artwork uses react-native-svg. There is no WebView, iframe, DOM renderer, or execution of the original HTML callbacks in the mobile runtime.

## Layer boundaries

- `src/app/`: thin Expo Router routes. Five tabs follow the V81 handoff: Home, Feed, Create, Discover and My Impact. Community screens are reached through Discover. This refines the earlier blueprint's conceptual tab labels.
- `src/features/*/data/handoff-screens.json`: generated presentation view models grouped by feature. These are design/demo fixtures, not API responses or authoritative domain records.
- `src/design-system/native-screen.ts`: typed native presentation schema and actions.
- `src/design-system/native-content.tsx`: reusable native components for the presentation schema.
- `src/design-system/handoff-screen.tsx`: screen composition and local preview interactions.
- `src/features/preview/domain/`: pure form/cart helpers and preview record types, independent of React Native and data services.
- `src/features/preview/presentation/preview-store.ts`: transient Zustand state for preview forms, selections, sample posts, messages and the sample bag. Nothing is persisted or sent remotely.
- `packages/design-tokens/`: shared V81 colors, spacing and font names.
- `src/infrastructure/`: existing integration boundaries for future Auth, storage, notifications, sync and telemetry. They are still unconnected.

Generated screen definitions avoid hundreds of duplicated layout components. They are presentation data, not a replacement for the business domain, server contracts or feature use cases. As features integrate with live APIs, replace their fixture data with validated repository results and explicit use cases.

## Interaction scope

Navigation, the searchable catalogue, imported tab states, text fields, native option sheets, switches, accordions and local selection feedback work without credentials. Local post creation adds a post to the preview feed; sample messages append to a conversation; the bag supports quantity changes and a sample checkout. Required-field validation highlights incomplete fields.

The original prototype has many secondary editors and management actions. These are represented as native screen content with local confirmation/selection feedback, not complete business workflows. Export controls prepare a preview notice, not an actual PDF/CSV. Upload controls select a sample attachment, not a real device file. Video content displays an offline preview notice. Filters without an imported tab variation do not run the original JavaScript filtering code. These limits are explicit because the source's backend contracts remain unvalidated.

No sign-in, emails, device permissions, actual payments, account changes, verified hours, authoritative impact scoring or role grants occur. Access to management screen examples demonstrates their UI only; it is not an authorization system. Live implementation must enforce authorization on the server.

## Regenerating the handoff fixtures

```sh
pnpm import:handoff /absolute/path/to/YKC-Mobile-V81-Visual-Review.html
pnpm check
```

The importer uses JSDOM at build time to evaluate this known local demo and extract its visible content, fonts and raster/SVG artwork. Use it only with the reviewed handoff file. JSDOM is a development dependency and is not bundled into the app. Original event callbacks are converted into a small typed action set; unsupported actions get local feedback. The generated catalogue retains source catalogue IDs for traceability. The source HTML is not required to run the app.

The importer also captures source-linked details that are not separate catalogue entries. They support navigation from cards while the review list remains exactly 170 entries. The generated import report records the final counts and extraction errors.

## Validation

`pnpm check` runs lint, strict TypeScript checks, catalogue coverage, route graph checks and preview-domain tests. Expo export checks that Android, iOS and web bundles compile. These checks do not establish pixel-perfect fidelity or signed native device behavior. Browser accessibility inspection verified that the home content and navigation render. Screenshot capture was incomplete in the available computer-use environment, so a full visual comparison of all 170 states remains pending. Native simulator/device QA is also pending.
