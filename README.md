# YKC Mobile platform

Mobile project foundation based on the December 2026 architecture blueprint, sections 1–11.3. Uses React Native, Expo SDK 58, Expo Router, TypeScript, pnpm workspaces and Turborepo.

```text
apps/
  mobile/
    src/
      app/(tabs)/          # Home, Feed, Create, Discover, My Impact routes
      components/          # Shared native presentation
      features/            # Each module owns domain/, data/, presentation/
      infrastructure/      # Auth, storage, sync, notifications, observability
      providers/           # App composition and TanStack Query
      store/               # Zustand UI state
  web/                     # Existing app integration placeholder
  admin/                   # Existing app integration placeholder
packages/
  api-client/              # Proposed typed HTTP boundary
  types/                   # Shared contracts
  validation/              # Zod schemas
  business-rules/           # Pure shared rules, no authoritative permissions/scoring
  design-tokens/           # Shared colors and spacing
  analytics/               # Consent-aware adapter contract
  localization/            # Initial English strings
supabase/
  functions/
  migrations/
  policies/
  tests/
docs/architecture/         # Review, decisions and next steps
```

Requires Node 22.13+ and pnpm 11.1.3.

```sh
pnpm install
cp apps/mobile/.env.example apps/mobile/.env
pnpm check
pnpm web
# Native development builds (require local native toolchains):
pnpm ios
pnpm android
# Start Metro for an installed development client:
pnpm dev
```

The V81 native implementation includes all 170 handoff screen states, source tab variations, supplied assets and local preview interactions. Open **My Corner → Browse all screens**, or `/screens` in the web preview. See [native implementation notes](docs/architecture/native-handoff.md) for coverage and limitations. Real sign-in, API calls, verified impact, payment, push and AI integrations remain pending. Proposed contracts must be checked against the existing backend before use.

EAS profile templates are in `apps/mobile/eas.json`. Before cloud builds, set the owned iOS bundle ID, Android package ID and Expo project ID, replace sample Expo assets, and configure isolated environment credentials. QA and staging currently select the EAS `preview` environment: create distinct custom environments or separate projects before using both. Builds and deployments are not automated by this scaffold.

Read [the architecture review](docs/architecture/review.md) and [contribution conventions](docs/architecture/conventions.md) before implementing features.
# YKC-Mobile
YKC-Mobile
