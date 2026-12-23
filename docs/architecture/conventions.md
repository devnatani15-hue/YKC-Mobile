# Development conventions

Keep route files thin. Feature screens use domain interfaces; data adapters implement them. Domain code must remain independent of React Native, Supabase and navigation. Shared packages must not import app internals. Prefer a feature's public exports over reaching into another feature's internals.

TanStack Query owns remote data and request state. Zustand owns transient UI preferences. Form state belongs in React Hook Form; reusable input schemas belong in validation. Validate external responses when contracts are approved. Compile-time TypeScript types do not validate JSON.

Keep privileged operations, permission checks, capacity constraints, scoring, rewards and workflow transitions on the backend. Client state never grants authorization. Never place service-role or AI/provider secrets in the app or EXPO_PUBLIC environment variables.

Each implemented private feature must include appropriate session guards, error/loading/empty states, accessibility labels, resource authorization and cache cleanup. On account changes cancel requests and clear query data and user-owned local records. Do not persist sensitive content until the data retention policy exists.

Executable database policy changes belong in migrations. Before applying them, test SELECT, INSERT, UPDATE and DELETE independently and include unauthorized ownership/membership cases. Do not copy the document's illustrative SELECT policy as a complete security model.

Run `pnpm check` before delivery. Use Expo's SDK-aware installer for native dependencies: `pnpm --filter @ykc/mobile exec expo install <package>`. Native changes require a new development build. Do not hand-create native iOS or Android project directories.
