# Authentication

The app uses the existing Supabase project through the Auth SDK. Native sessions persist in SecureStore; web sessions persist in localStorage. Never ship a service-role key.

Public env values:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Unauthenticated users are sent to Welcome. After login or confirmed signup they open the dashboard tabs. Forgot password uses the YKC website API so members receive the same branded reset email as the website. The reset link can open `/reset-password` in the app. Expired or invalid links show a calm message and a way to request a new one.
