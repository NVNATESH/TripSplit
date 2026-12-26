import { type Trip } from "../../types/trip";
import type { Entry } from "../../lib/finance";
export function sample(): Trip {
  const members = ["Aarav", "Bhavna", "Chirag", "Diya"].map((name, i) => ({
    name,
    id: name[0],
    user_id: name[0],
    custodian: !i,
    expected: 100000,
    avatar: "/faces.webp#" + i,
  }));
  const entries: Entry[] = [];
  function post(
    title: string,
    amount: number,
    payer: string,
    category?: string,
  ) {
    const i = entries.length;
    entries.push({
      title,
      id: "seed" + i,
      kind: category ? "Expense" : "Contribution",
      amount,
      pay: { [payer]: amount },
      share: category
        ? { A: amount / 4, B: amount / 4, C: amount / 4, D: amount / 4 }
        : { "@A": amount },
      category,
      status: "confirmed",
      author: "A",
      method: "UPI",
      at: "2026-06-" + (i < 4 ? 12 : i + 9) + "T1" + i + ":00:00.000Z",
    });
  }
  post("Contribution", 150000, "A");
  post("Contribution", 100000, "B");
  post("Contribution", 50000, "C");
  post("Hotel", 240000, "@A", "Accommodation");
  post("Food", 80000, "A", "Food");
  post("Transport", 40000, "B", "Taxi / Auto");
  return {
    id: "demo",
    name: "Manali Getaway",
    destination: "Manali, India",
    start: "2026-06-12",
    end: "2026-06-17",
    currency: "INR",
    organizer: "A",
    members,
    entries,
    budgets: { Total: 1200000, Food: 200000 },
    completed: false,
    archived: false,
    revision: 1,
  };
}
