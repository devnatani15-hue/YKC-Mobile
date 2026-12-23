export interface PreviewPost { id: string; body: string; author: string; kind: string; }
export interface PreviewMessage { id: string; body: string; }
// Session-only UI demonstrations. These records never establish verified impact or payment status.
export function validateRequired(values: Record<string, string>, required: string[]): string[] {
  return required.filter(field => !values[field]?.trim());
}
export function cartTotal(quantity: number, unitPriceMinor = 1500): number {
  return Math.max(0, Math.trunc(quantity)) * unitPriceMinor;
}
