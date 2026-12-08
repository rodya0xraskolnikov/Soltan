"use client";

import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, apiFetch } from "@/lib/api";

export type UserRole = "owner" | "analyst" | "viewer";
export type AuthUser = { id: string; username: string; role: UserRole };
type AuthResponse = { authenticated: boolean; user: AuthUser; expires_at: string };

type AuthState = "checking" | "signed-out" | "signed-in";

export const AuthUserContext = createContext<AuthUser | null>(null);
const AuthLogoutContext = createContext<(() => Promise<void>) | null>(null);

export function useAuthUser(): AuthUser | null {
  return useContext(AuthUserContext);
}

export function useAuthLogout(): () => Promise<void> {
  const logout = useContext(AuthLogoutContext);
  if (!logout) throw new Error("useAuthLogout must be used inside an authenticated session.");
  return logout;
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "نشست معتبر نیست. دوباره وارد شوید.";
    if (error.status === 403) return "مبدأ یا مجوز درخواست تأیید نشد.";
    if (error.status === 429) return "تلاش‌های ورود بیش از حد مجاز بوده است. کمی بعد دوباره تلاش کنید.";
    return error.message;
  }
  return error instanceof Error ? error.message : "خطای غیرمنتظره رخ داد.";
}

export default function AppAuthGate({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await apiFetch<AuthResponse>("/api/v1/auth/me");
        if (!active) return;
        setUser(response.user);
        setAuthState("signed-in");
        setError("");
      } catch (reason) {
        if (!active) return;
        setUser(null);
        setAuthState("signed-out");
        if (!(reason instanceof ApiError && reason.status === 401)) setError(messageFor(reason));
      }
    })();
    return () => { active = false; };
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError("");
    try {
      const response = await apiFetch<AuthResponse>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      setUser(response.user);
      setPassword("");
      setAuthState("signed-in");
    } catch (reason) {
      setError(messageFor(reason));
    } finally {
      setIsSubmitting(false);
    }
  }

  const handleLogout = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError("");
    try {
      await apiFetch<void>("/api/v1/auth/logout", { method: "POST" });
      setUser(null);
      setAuthState("signed-out");
      setPassword("");
    } catch (reason) {
      setError(messageFor(reason));
      throw reason;
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting]);

  if (authState === "checking") {
    return (
      <main className="auth-loading" aria-live="polite">
        <span className="auth-spinner" aria-hidden="true" />
        <p>در حال بررسی نشست کاربر…</p>
      </main>
    );
  }

  if (authState === "signed-in" && user) {
    return (
      <AuthUserContext.Provider value={user}>
        <AuthLogoutContext.Provider value={handleLogout}>
          <div className="authenticated-shell">
            {error ? <p className="auth-inline-error" role="alert">{error}</p> : null}
            {user.role === "viewer" ? <p className="auth-readonly-notice" role="status">این حساب فقط مجوز مشاهده دارد؛ عملیات واردسازی و اجرای بک‌تست غیرفعال است.</p> : null}
            {children}
          </div>
        </AuthLogoutContext.Provider>
      </AuthUserContext.Provider>
    );
  }

  return (
    <main className="auth-page" dir="rtl">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand-mark" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 48 48" focusable="false">
            <path d="M24 3 41 13.5 24 24 7 13.5Z" fill="#FEF08A" />
            <path d="M7 13.5 24 24V44L7 33.5Z" fill="#F5C451" />
            <path d="M41 13.5 24 24V44L41 33.5Z" fill="#9A6408" />
          </svg>
        </div>
        <p className="auth-eyebrow">QUANTUMTRADE · XAUUSD INTELLIGENCE</p>
        <h1 id="auth-title">ورود به محیط پژوهش</h1>
        <p className="auth-description">برای دسترسی به دیتاست‌ها، استراتژی‌ها و بک‌تست‌های ذخیره‌شده وارد حساب خود شوید.</p>

        <form className="auth-form" onSubmit={handleLogin}>
          <label htmlFor="auth-username">نام کاربری</label>
          <input
            id="auth-username"
            name="username"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.currentTarget.value)}
            minLength={3}
            maxLength={64}
            required
            autoFocus
            disabled={isSubmitting}
          />
          <label htmlFor="auth-password">گذرواژه</label>
          <input
            id="auth-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.currentTarget.value)}
            maxLength={256}
            required
            disabled={isSubmitting}
          />
          {error ? <p className="auth-error" role="alert">{error}</p> : null}
          <button className="auth-submit-button" type="submit" disabled={isSubmitting || !username.trim() || !password}>
            {isSubmitting ? "در حال ورود…" : "ورود امن"}
          </button>
        </form>

        <div className="auth-footnote">
          <span className="auth-footnote-dot" aria-hidden="true" />
          <p>حساب اولیه توسط مدیر سیستم از طریق ابزار خط فرمان ساخته می‌شود. هیچ حساب یا گذرواژه پیش‌فرضی وجود ندارد.</p>
        </div>
      </section>
      <p className="auth-local-notice">این محیط برای اجرای محلی و پژوهش طراحی شده است؛ تا تکمیل بررسی‌های امنیتی آن را در اینترنت عمومی منتشر نکنید.</p>
    </main>
  );
}
