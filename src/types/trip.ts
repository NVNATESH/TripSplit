import type { Amounts, Entry } from "../lib/finance";
export interface Member {
  id: string;
  name: string;
  user_id?: string;
  avatar?: string;
  upi?: string;
  custodian: boolean;
  expected: number;
}
export interface Trip {
  id: string;
  name: string;
  destination: string;
  start: string;
  end: string;
  currency: string;
  cover?: string;
  organizer: string;
  members: Member[];
  entries: Entry[];
  budgets: Amounts;
  completed: boolean;
  archived: boolean;
  revision: number;
}
export const uid = () => crypto.randomUUID();
export const today = () => new Date().toLocaleDateString("sv-SE");
