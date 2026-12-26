// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Auth from "../features/auth/Auth";

const auth = vi.hoisted(() => ({
  getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
  signUp: vi.fn(),
  resend: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  signInWithPassword: vi.fn(),
}));
vi.mock("../services/api", () => ({ db: { auth } }));
beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
function show(mode: string) {
  return render(
    <MemoryRouter initialEntries={["/auth/" + mode]}>
      <Routes>
        <Route path="/auth/:mode" element={<Auth />} />
      </Routes>
    </MemoryRouter>,
  );
}
function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
const address = "test@example.invalid";
const limited = {
  error: {
    status: 429,
    code: "over_email_send_rate_limit",
    message: "email rate limit exceeded",
  },
};
it("blocks repeated email submissions after a signup quota error but permits password login", async () => {
  auth.signUp.mockResolvedValue(limited);
  const view = show("signup");
  fill("Display name", "Traveler");
  fill("Email", address);
  fill("Password", "test-password");
  const submit = screen.getByRole("button", { name: "Sign up" });
  fireEvent.click(submit);
  fireEvent.click(submit);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "temporarily limited",
  );
  expect(auth.signUp).toHaveBeenCalledTimes(1);
  expect(submit.hasAttribute("disabled")).toBe(true);
  view.unmount();
  show("resend");
  expect(
    screen.getByRole("button", { name: /Retry in/ }).hasAttribute("disabled"),
  ).toBe(true);
  fireEvent.click(screen.getByRole("link", { name: "Log in" }));
  expect(
    screen.getByRole("button", { name: "Log in" }).hasAttribute("disabled"),
  ).toBe(false);
});
it("requests a new confirmation without registering a second account", async () => {
  auth.resend.mockResolvedValue({ error: null });
  show("login");
  fireEvent.click(
    screen.getByRole("link", { name: "Resend confirmation email" }),
  );
  fill("Email", address);
  fireEvent.click(
    screen.getByRole("button", { name: "Resend confirmation email" }),
  );
  expect((await screen.findByRole("status")).textContent).toContain(
    "confirmation link",
  );
  expect(auth.resend).toHaveBeenCalledWith({
    type: "signup",
    email: address,
    options: { emailRedirectTo: location.origin + "/app" },
  });
  expect(auth.signUp).not.toHaveBeenCalled();
});
it("does not report success when a password reset is throttled", async () => {
  auth.resetPasswordForEmail.mockResolvedValue(limited);
  show("forgot");
  fill("Email", address);
  fireEvent.click(screen.getByRole("button", { name: "Email recovery link" }));
  await screen.findByRole("alert");
  expect(screen.queryByRole("status")).toBeNull();
});
