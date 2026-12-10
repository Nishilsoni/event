/**
 * Money arrives as decimal strings ("1499.50"). Totals are worked out in whole paise, so no
 * floating-point arithmetic touches an amount.
 */
export function toPaise(amount: string): number {
  const [rupees = '0', paise = ''] = amount.split('.');
  return Number(rupees) * 100 + Number(paise.padEnd(2, '0').slice(0, 2));
}

export function paiseToAmount(paise: number): string {
  const rupees = Math.floor(paise / 100);
  return `${String(rupees)}.${String(paise % 100).padStart(2, '0')}`;
}

export function multiplyAmount(amount: string, quantity: number): string {
  return paiseToAmount(toPaise(amount) * quantity);
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

/** "1499.50" -> "₹1,499.50". Formats the decimal string itself, not a float. */
export function formatInr(amount: string): string {
  return inr.format(amount as `${number}`);
}
