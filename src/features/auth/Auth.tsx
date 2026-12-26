import { useState, useEffect, useRef } from "react";
import {
  useParams,
  Link,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Btn, Logo, Field, error, Submit } from "../../components/ui";
import { db } from "../../services/api";

// Project-wide email throttling is separate from ordinary password login.
// This short local delay limits double submits. Only Auth knows when its
// independent quota will renew. Never save an address or password here.
const retryKey = "tripsplit.email-retry";
function secondsLeft() {
  const until = Number(localStorage.getItem(retryKey));
  return Math.max(0, Math.ceil((until - Date.now()) / 1000)) || 0;
}
function useEmailDelay() {
  const [left, setLeft] = useState(secondsLeft);
  useEffect(() => {
    const tick = () => setLeft(secondsLeft());
    window.addEventListener("storage", tick);
    const id = left > 0 ? window.setInterval(tick, 1000) : undefined;
    return () => {
      window.removeEventListener("storage", tick);
      window.clearInterval(id);
    };
  }, [left > 0]);
  return {
    left,
    pause() {
      localStorage.setItem(retryKey, String(Date.now() + 60000));
      setLeft(secondsLeft());
    },
  };
}

export default function Auth() {
  const { mode } = useParams();
  return <AuthForm key={mode} mode={mode} />;
}
function AuthForm({ mode }: { mode?: string }) {
  const [params] = useSearchParams();
  const expired = params.get("expired") === "1";
  const signup = mode === "signup",
    forgot = mode === "forgot",
    reset = mode === "reset",
    resend = mode === "resend",
    sendsEmail = signup || forgot || resend;
  const { left, pause } = useEmailDelay();
  const locked = useRef(false);
  const [notice, notify] = useState("");
  const nav = useNavigate(),
    [sent, set] = useState(false);
  const schema = z.object({
    email: reset ? z.string().optional() : z.string().trim().pipe(z.email()),
    password: forgot || resend ? z.string().optional() : z.string().min(8),
    name: signup ? z.string().trim().min(1).max(80) : z.string().optional(),
  });
  const {
    register,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = useForm({ resolver: zodResolver(schema) });
  useEffect(() => {
    set(false);
    if (!reset)
      db?.auth.getSession().then(({ data }) => {
        if (data.session) nav("/app", { replace: true });
      });
  }, [nav, reset]);
  const redirectTo = location.origin + "/app";
  return (
    <main className="auth">
      <section className="card stack">
        <Logo />
        <h1>
          {signup
            ? "Create your account"
            : resend
              ? "Resend confirmation"
              : forgot
                ? "Recover your password"
                : reset
                  ? "Choose a new password"
                  : "Welcome back"}
        </h1>
        {!sent && expired && (forgot || resend) && (
          <div className="notice warn" role="alert">
            This link expired or was already used.{" "}
            {forgot
              ? "Request a new password reset link below."
              : "If you already confirmed your email, log in. Otherwise, request a new link below and open only the newest email."}
          </div>
        )}
        {sent ? (
          <p role="status">
            {forgot
              ? "If your account exists, check your inbox for a password reset link."
              : "Check your inbox and spam folder for the latest confirmation link. If you already have an account, try logging in."}
          </p>
        ) : !db ? (
          <>
            <p>
              Account access needs a connected Supabase project. You can create
              a practice trip or explore the sample ledger on this device.
            </p>
            <Btn asChild>
              <Link to="/demo/new">Create a demo trip</Link>
            </Btn>
          </>
        ) : (
          <>
            {import.meta.env.VITE_GOOGLE_ENABLED === "true" &&
              !forgot &&
              !resend &&
              !reset && (
                <Btn
                  variant="outline"
                  onClick={async () => {
                    const r = await db!.auth.signInWithOAuth({
                      provider: "google",
                      options: { redirectTo },
                    });
                    if (r.error) error(r.error);
                  }}
                >
                  Continue with Google
                </Btn>
              )}
            {resend && !expired && (
              <p>
                Enter the email you used to sign up. If you already received a
                confirmation link, try it first.
              </p>
            )}
            <form
              className="stack"
              onSubmit={handleSubmit(
                async ({ name, email = "", password = "" }) => {
                  if (locked.current || (sendsEmail && secondsLeft())) return;
                  locked.current = true;
                  notify("");
                  try {
                    const result = resend
                      ? await db!.auth.resend({
                          type: "signup",
                          email,
                          options: { emailRedirectTo: redirectTo },
                        })
                      : forgot
                        ? await db!.auth.resetPasswordForEmail(email, {
                            redirectTo: location.origin + "/auth/reset",
                          })
                        : reset
                          ? await db!.auth.updateUser({ password })
                          : signup
                            ? await db!.auth.signUp({
                                email,
                                password,
                                options: {
                                  data: { name },
                                  emailRedirectTo: redirectTo,
                                },
                              })
                            : await db!.auth.signInWithPassword({
                                email,
                                password,
                              });
                    if (result.error) {
                      const { code, status, message } = result.error;
                      if (
                        sendsEmail &&
                        (status === 429 ||
                          code === "over_email_send_rate_limit" ||
                          /email rate limit/i.test(message))
                      ) {
                        pause();
                        notify(
                          "Email requests are temporarily limited. Check your inbox and spam folder for an earlier link. If none arrived, try again later. The service limit may last longer than the retry timer.",
                        );
                        return;
                      }
                      if (code === "email_not_confirmed") {
                        notify(
                          "Confirm your email before logging in. Check your inbox or request a new confirmation link below.",
                        );
                        return;
                      }
                      throw result.error;
                    }
                    if (
                      forgot ||
                      resend ||
                      (signup && !(await db!.auth.getSession()).data.session)
                    ) {
                      pause();
                      set(true);
                    } else {
                      toast.success(reset ? "Password updated" : "Signed in");
                      nav("/app");
                    }
                  } catch (e) {
                    error(e);
                  } finally {
                    locked.current = false;
                  }
                },
              )}
            >
              {signup && (
                <Field
                  label="Display name"
                  autoComplete="name"
                  required
                  {...register("name")}
                />
              )}
              {!reset && (
                <Field
                  label="Email"
                  type="email"
                  autoComplete="email"
                  required
                  {...register("email")}
                />
              )}
              {!forgot && !resend && (
                <Field
                  label="Password"
                  type="password"
                  autoComplete={
                    signup || reset ? "new-password" : "current-password"
                  }
                  required
                  minLength={8}
                  {...register("password")}
                />
              )}
              {Object.values(errors).map((e) => (
                <p role="alert" key={e.message}>
                  {e.message}
                </p>
              ))}
              {notice && (
                <div className="notice warn" role="alert">
                  {notice}
                </div>
              )}
              <Submit disabled={isSubmitting || (sendsEmail && left > 0)}>
                {sendsEmail && left > 0
                  ? "Retry in " + left + "s"
                  : resend
                    ? "Resend confirmation email"
                    : signup
                      ? "Sign up"
                      : forgot
                        ? "Email recovery link"
                        : reset
                          ? "Save password"
                          : "Log in"}
              </Submit>
            </form>
            {!signup && !reset && !forgot && !resend && (
              <Link to="/auth/forgot">Forgot password?</Link>
            )}
          </>
        )}
        {db && !resend && !forgot && !reset && (
          <Link to="/auth/resend">Resend confirmation email</Link>
        )}
        <Link
          to={
            signup || forgot || resend || reset ? "/auth/login" : "/auth/signup"
          }
        >
          {signup || forgot || resend || reset ? "Log in" : "Create an account"}
        </Link>
        <Btn variant="outline" asChild>
          <Link to="/demo/demo">Explore Demo</Link>
        </Btn>
      </section>
    </main>
  );
}
