"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { AlertIcon, ArrowRightIcon, PlaneIcon } from "@/components/icons";
import { login, register } from "@/lib/api";

type Mode = "signIn" | "register";

/** Where to go after logging in: the page the visitor was sent here from, if it's one of ours. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") && next !== "/login" ? next : "/";
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-slate-950" />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = () => safeNext(searchParams.get("next"));
  const notice = searchParams.has("expired") ? "Your session expired. Please sign in again." : "";
  const { signIn, continueAsGuest } = useAuth();
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const result = mode === "signIn" ? await login(email, password) : await register(email, password);
      signIn(result);
      router.replace(nextPath());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  };

  const guest = () => {
    continueAsGuest();
    router.replace(nextPath());
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-12">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-indigo-600/40 blur-3xl" />
        <div className="absolute -right-32 bottom-0 h-[28rem] w-[28rem] rounded-full bg-sky-500/30 blur-3xl" />
      </div>

      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-600 text-white shadow-lg shadow-indigo-500/30">
            <PlaneIcon width={22} height={22} />
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">
            {mode === "signIn" ? "Welcome back to Skyward" : "Create your Skyward account"}
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            {mode === "signIn" ? "Sign in to see your saved searches." : "Keep your searches private and in one place."}
          </p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white p-6 shadow-2xl shadow-black/40">
          <div className="mb-5 grid grid-cols-2 rounded-full bg-slate-100 p-1 text-sm font-medium">
            {(["signIn", "register"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`rounded-full py-2 transition ${
                  mode === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {m === "signIn" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          {notice && !error && (
            <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>
          )}

          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Password</span>
              <input
                type="password"
                required
                minLength={mode === "register" ? 8 : undefined}
                autoComplete={mode === "signIn" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "register" ? "At least 8 characters" : "••••••••"}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </label>

            {error && (
              <p className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
                <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:opacity-60"
            >
              {submitting ? "Please wait…" : mode === "signIn" ? "Sign in" : "Create account"}
            </button>
          </form>
        </div>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={guest}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            Continue as guest
            <ArrowRightIcon width={14} height={14} />
          </button>
          <p className="mt-1 text-xs text-slate-500">Guest searches aren&apos;t tied to an account.</p>
        </div>
      </div>
    </main>
  );
}
