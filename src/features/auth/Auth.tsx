import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Btn, Logo, Field, error, Submit } from "../../components/ui";
import { db } from "../../services/api";
export default function Auth() {
  const { mode } = useParams(),
    signup = mode === "signup",
    forgot = mode === "forgot",
    reset = mode === "reset";
  const nav = useNavigate(),
    [sent, set] = useState(false);
  const schema = z.object({
    email: reset ? z.string().optional() : z.email(),
    password: forgot ? z.string().optional() : z.string().min(8),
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
            : forgot
              ? "Recover your password"
              : reset
                ? "Choose a new password"
                : "Welcome back"}
        </h1>
        {sent ? (
          <p>Check your email for a secure link to continue.</p>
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
            <form
              className="stack"
              onSubmit={handleSubmit(
                async ({ name, email = "", password = "" }) => {
                  try {
                    const result = forgot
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
                    if (result.error) throw result.error;
                    if (
                      forgot ||
                      (signup && !(await db!.auth.getSession()).data.session)
                    )
                      set(true);
                    else {
                      toast.success(reset ? "Password updated" : "Signed in");
                      nav("/app");
                    }
                  } catch (e) {
                    error(e);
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
              {!forgot && (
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
              <Submit disabled={isSubmitting}>
                {signup
                  ? "Sign up"
                  : forgot
                    ? "Email recovery link"
                    : reset
                      ? "Save password"
                      : "Log in"}
              </Submit>
            </form>
            {!signup && !reset && !forgot && (
              <Link to="/auth/forgot">Forgot password?</Link>
            )}
          </>
        )}
        <Link to={signup || forgot ? "/auth/login" : "/auth/signup"}>
          {signup || forgot ? "Log in" : "Create an account"}
        </Link>
        <Btn variant="outline" asChild>
          <Link to="/demo/demo">Explore Demo</Link>
        </Btn>
      </section>
    </main>
  );
}
