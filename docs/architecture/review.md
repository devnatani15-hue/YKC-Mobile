# Architecture review and scaffold decisions

Source: `YKC_Mobile_Architecture_Sections_1_to_11.3_With_Diagrams.docx`, December 2026. Reviewed the document text across sections 1–11.3 and the navigation, repository and mobile layer diagrams (figures 3, 5 and 6). This is an implementation review, not a visual layout audit or an audit of the existing platform.

The proposed React Native / Expo / TypeScript stack is a coherent fit for a shared iOS and Android client. Adopt the modular monorepo and feature boundaries now. Keep business authority on the server. Treat the document as architectural input; its proposed endpoints, targets and example policies do not establish existing backend behavior.

## Applied decisions

| Blueprint | Scaffold |
| --- | --- |
| Section 2: five main destinations | Expo Router Home, Explore, Create, Impact and Community tabs |
| Section 3.3: workspace | pnpm + Turborepo; mobile app; seven shared source packages |
| Section 3.3: internal layers | Feature presentation/domain/data folders and central infrastructure adapters |
| State and forms | TanStack Query provider, transient Zustand store, React Hook Form and Zod dependencies |
| API standards | Minimal typed client and repository interface; proposed feed contract only |
| Shared platform | Reserved web/admin integration directories; no duplicate web apps |
| Supabase | Reserved functions, migrations, policies and tests; no remote changes |
| Section 11 | PR lint/type checks and native JS bundle export; EAS build profile templates |

SDK 58 was selected from the official stable template; SDK 59 was beta at setup time. Preserve the generated compatible React and React Native versions. Shared packages expose TypeScript source for Metro; independently published packages would need a build and release strategy.

## Decisions needed before feature integration

1. Inspect the existing React apps, Supabase schema, generated database types, RLS policies, Auth providers and deployed functions. Confirm repository ownership and how web/admin consume shared packages.
2. Confirm whether custom APIs use an external `/api/v1` gateway or Supabase Edge Function URLs. The supplied catalogue is logical shorthand, not a deployable OpenAPI specification. Expand and approve contracts before generating clients. Use Supabase Auth rather than implementing the catalogue's illustrative auth endpoints.
3. Decide the initial release scope, allowed personas and student/minor eligibility. Consent, location privacy and messaging defaults affect models and authorization.
4. Define workflow/template versions, verification authority and ledger idempotency before implementing Create and Impact. Mobile must never award authoritative scores or confirm attendance locally.
5. Define offline data allowlists, per-user isolation, retention and logout deletion before creating SQLite caches. SecureStore is intended for native session credentials; handle platform size limits and failed writes. Web requires a separate session strategy.
6. Supply application identifiers, verified link domains, Expo/Supabase projects and isolated environments. Do not fabricate signing IDs or connect production credentials.
7. Confirm telemetry providers, consent policy, redaction rules and operational owners. Performance and recovery figures are targets requiring device, load and restoration testing.

## Implementation status and sequence

The initial scaffold has since been extended with V81 native screen fixtures and local preview interactions. See [native handoff implementation](native-handoff.md) for the current presentation scope. The backend remains a structural foundation. Auth guards, live repositories, background refresh, SecureStore persistence, SQLite synchronization, notification routing, observability providers and all backend services are pending implementation.

Start with existing backend inspection, then authentication and session lifecycle with logout cache cleanup. Implement a read-only feed vertical slice using approved schemas and ownership tests. Follow with community/events, then versioned Create workflows and verified Impact. Introduce offline synchronization and push only after privacy and server contracts are established.

Before release, add meaningful Jest/React Native Testing Library tests for implemented behavior, Maestro device flows, API contract tests and cross-user/cross-organization RLS tests. CI currently checks lint, types and JS bundling only. Secret/dependency scans, QA backend deployment, UAT, signing, native device tests and release approval gates still need integration.

## References

- https://expo.dev/changelog/sdk-58
- https://docs.expo.dev/versions/v58.0.0/
- https://docs.expo.dev/router/advanced/tabs/

## Verification at setup

Lint and TypeScript checks passed for the mobile app and all seven shared packages. Expo's SDK compatibility check passed. Expo exported Android, iOS and web JavaScript bundles successfully; this does not establish native device behavior or signed binary build success.

The optional React Native Metro tooling was pinned to 0.88.2 to match React Native. pnpm still reports an upstream tooling peer warning: `zod-validation-error@3.5.0` requests Zod 3 while its resolved lint-tooling context includes Zod 4. App validation uses Zod 3; lint and type checks pass. Review the Expo ESLint dependency chain on its next update rather than forcing all Expo tooling onto a different Zod major.
