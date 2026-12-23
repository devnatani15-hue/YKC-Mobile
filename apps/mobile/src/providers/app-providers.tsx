import { useState, type PropsWithChildren } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/features/identity/presentation/auth-provider';

export function AppProviders({ children }: PropsWithChildren) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30000, retry: 1 }, mutations: { retry: false } } }));
  return <SafeAreaProvider><QueryClientProvider client={client}><AuthProvider>{children}</AuthProvider></QueryClientProvider></SafeAreaProvider>;
}
