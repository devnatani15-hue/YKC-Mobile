export type AnalyticsEvent = { name: 'screen_view'; properties: { screen: string } };
export interface Analytics { track(event: AnalyticsEvent): void; reset(): void; }
// Inject a consent-aware provider at the composition root. Never include content or PII.
export const disabledAnalytics: Analytics = { track: () => {}, reset: () => {} };
