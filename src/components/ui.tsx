import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "react-router-dom";
import {
  X,
  Moon,
  Sun,
  TrainFront,
  Plane,
  BusFront,
  TramFront,
  Car,
  BedDouble,
  Utensils,
  Coffee,
  ShoppingBag,
  Ticket,
  Music,
  HeartPulse,
  Receipt,
  Wallet,
  ArrowRightLeft,
  Backpack,
} from "lucide-react";
import { useState, type ReactNode, type ComponentProps } from "react";
import type { Member, Trip } from "../types/trip";
import { Button } from "./ui/button";
import { toast } from "sonner";
export { Button as Btn };
export const categories = [
  "Train",
  "Flight",
  "Bus",
  "Metro",
  "Taxi / Auto",
  "Accommodation",
  "Food",
  "Snacks",
  "Shopping",
  "Entry Tickets",
  "Entertainment",
  "Medical",
  "Miscellaneous",
];
export function BadgeIcon({ category }: { category?: string }) {
  const i = categories.indexOf(category || "");
  const Icon =
    [
      TrainFront,
      Plane,
      BusFront,
      TramFront,
      Car,
      BedDouble,
      Utensils,
      Coffee,
      ShoppingBag,
      Ticket,
      Music,
      HeartPulse,
      Receipt,
    ][i] ?? (category === "Contribution" ? Wallet : ArrowRightLeft);
  return (
    <span className={"tile tint" + (i < 0 ? 0 : i % 4)}>
      <Icon size={19} />
    </span>
  );
}
export function Logo() {
  return (
    <Link to="/" className="logo">
      <img src="/icon.svg" alt="" />
      Trip<span>Split</span>
    </Link>
  );
}
export function Theme() {
  const [dark, set] = useState(
    document.documentElement.classList.contains("dark"),
  );
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Switch theme"
      onClick={() => {
        document.documentElement.classList.toggle("dark");
        window.localStorage.setItem?.("theme", dark ? "light" : "dark");
        set(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal" aria-describedby={undefined}>
          <div className="row modalHead">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" aria-label="Close" size="icon">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Avatar({ m }: { m: Member }) {
  const pos = ["0 0", "100% 0", "0 100%", "100% 100%"];
  const demo = m.avatar?.startsWith("/faces.webp#");
  return (
    <span
      className="avatar"
      title={m.name}
      style={
        m.avatar
          ? {
              backgroundImage:
                'url("' + (demo ? "/faces.webp" : m.avatar) + '")',
              backgroundPosition: demo
                ? pos[Number(m.avatar.slice(-1))]
                : "center",
              backgroundSize: demo ? "200%" : "cover",
            }
          : {}
      }
    >
      {!m.avatar && m.name[0]?.toUpperCase()}
    </span>
  );
}
export function Faces({ trip }: { trip: Trip }) {
  return (
    <span className="faces">
      {trip.members.slice(0, 5).map((m) => (
        <Avatar key={m.id} m={m} />
      ))}
      {trip.members.length > 5 && (
        <span className="avatar">+{trip.members.length - 5}</span>
      )}
    </span>
  );
}
export function dates(t: Trip) {
  const format = (s: string) =>
    new Date(s + "T00:00").toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return (
    format(t.start).replace(" " + t.end.slice(0, 4), "") + " – " + format(t.end)
  );
}
export function Field({
  label,
  ...p
}: ComponentProps<"input"> & { label: string }) {
  return (
    <label>
      {label}
      <input {...p} />
    </label>
  );
}
export function Amount({
  label,
  ...p
}: ComponentProps<"input"> & { label: string }) {
  return (
    <Field
      label={label}
      inputMode="decimal"
      placeholder="0.00"
      pattern="[0-9]{1,10}([.][0-9]{1,2})?"
      {...p}
    />
  );
}
export function Pick({
  label,
  items,
  ...p
}: ComponentProps<"select"> & {
  label: string;
  items: (string | [string, string])[];
}) {
  return (
    <label>
      {label}
      <select {...p}>
        {items.map((item) => {
          const [v, name] = typeof item === "string" ? [item, item] : item;
          return (
            <option key={v} value={v}>
              {name}
            </option>
          );
        })}
      </select>
    </label>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Backpack size={36} />
      {children}
    </div>
  );
}
export function error(e: unknown) {
  toast.error(
    e instanceof Error
      ? e.message
      : String(
          (e as { message?: string })?.message || "Could not save changes.",
        ),
  );
}
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  } catch {
    window.prompt("Copy this text", text);
  }
}
export function Submit({
  children,
  disabled,
}: {
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div className="stickySave">
      <Button disabled={disabled} className="w-full" type="submit">
        {children}
      </Button>
    </div>
  );
}
