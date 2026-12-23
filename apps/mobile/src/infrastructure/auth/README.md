# Authentication

The app uses the existing Supabase project through the Auth SDK. Native sessions persist in SecureStore; web sessions persist in localStorage. Never ship a service-role key.

Public env values:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Unauthenticated users are sent to Welcome. After login or confirmed signup they open the dashboard tabs. Password reset emails redirect to `/reset-password`.
