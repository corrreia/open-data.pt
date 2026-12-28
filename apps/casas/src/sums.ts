/** The sums of a housing loan. */
export interface Terms {
  /** Euros taken home each month. */
  income: number;
  /** Which of `SHARES` of the income goes to the loan. */
  share: number;
  years: number;
  /** Per cent of the price paid without the loan. */
  deposit: number;
}

export const SHARES = [1 / 4, 1 / 3, 2 / 5];
/** Yearly rate, per cent, while the API does not say what new loans cost. The page calls it an assumption. */
export const ASSUMED_RATE = 3;

/** What each month may cost. */
export const payment = (terms: Terms): number => terms.income * (SHARES[terms.share] ?? 1 / 3);

/** The dearest home whose loan, paid in equal months, costs `payment`. */
export function budgetOf(terms: Terms, rate: number): number {
  const monthly = rate / 1200;
  const loan = (payment(terms) * (1 - (1 + monthly) ** (-terms.years * 12))) / monthly;
  return loan / (1 - terms.deposit / 100);
}
