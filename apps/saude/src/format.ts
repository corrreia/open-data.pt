/** What `bake.ts` writes in `data.json` and the page reads. Every share is a percentage. */

export interface Fact {
  share: number;
  /** How many people, beds or births the poster also mentions. */
  count?: number;
  /** The month the figure is from, `2026-09`, when it is not the site's. */
  month?: string;
  /** The percentage of people the share leaves out because their triage was not recorded. */
  noColour?: number;
}

/** The posters about the chosen hospital, in order. */
export const LOCAL = ["urgency", "consultation", "surgery", "beds", "births", "family", "doctor"] as const;
/** The posters about the whole country, which close the page. */
export const NATIONAL = ["weight", "back", "smoke"] as const;
export type Local = (typeof LOCAL)[number];
export type National = (typeof NATIONAL)[number];

export interface Hospital extends Partial<Record<Local, Fact>> {
  id: string;
  name: string;
  /** The hospitals this unit of the SNS runs. */
  sites: string;
}

export interface SiteData {
  /** The last month of the hospitals' figures. */
  month: string;
  national: Record<National, { share: number; year: number }>;
  country: Record<Local, number>;
  /** From north to south. */
  hospitals: Hospital[];
}
