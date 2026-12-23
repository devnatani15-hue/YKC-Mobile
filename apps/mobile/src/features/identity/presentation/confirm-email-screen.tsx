import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthButton, AuthFooter, AuthScreen, AuthTextLink } from './auth-ui';

export function ConfirmEmailScreen() {
  const router = useRouter();
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <AuthScreen title="Check your email" subtitle={email ? `We sent a confirmation link to ${email}.` : 'We sent a confirmation link to your email.'}>
    <AuthButton title="Back to Log In" onPress={() => router.replace('/login')} />
    <AuthFooter>
      <AuthTextLink label="Create a different account" onPress={() => router.replace('/register')} />
    </AuthFooter>
  </AuthScreen>;
}
