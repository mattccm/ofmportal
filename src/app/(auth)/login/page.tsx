"use client";

import { useState, Suspense, useEffect, useRef } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, ArrowRight, ShieldCheck, Smartphone } from "lucide-react";
import {
  createRememberToken,
  isIOSPWA,
  attemptAutoLogin,
  getRememberToken,
  hasIndicatorCookie,
  hasSignedOutFlag,
  clearSignedOutFlag,
  storeCreatorSession,
  getCreatorSession,
  clearCreatorSession,
} from "@/lib/remember-token";
import { setCreatorCookie } from "@/lib/creator-cookies";
import { useLang } from "@/components/i18n/language-provider";

function LoginForm() {
  const { t } = useLang();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCallback = searchParams.get("callbackUrl");
  // Only allow same-origin relative paths (no //evil or /\evil) to avoid open redirects
  const callbackUrl =
    rawCallback &&
    rawCallback.startsWith("/") &&
    !rawCallback.startsWith("//") &&
    !rawCallback.startsWith("/\\")
      ? rawCallback
      : "/dashboard";
  const { data: session, status: rawStatus } = useSession();
  // A revoked token yields a session with no user; treat it as signed out so the
  // dashboard layout's redirect to /login doesn't bounce straight back.
  const status = rawStatus === "authenticated" && !session?.user ? "unauthenticated" : rawStatus;

  // Prefilled when arriving from account setup (/login?email=...)
  const [email, setEmail] = useState(() => searchParams.get("email") || "");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  // English as the server and this page write it; shown through t() so the
  // picker switches it too
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [requires2FA, setRequires2FA] = useState(false);
  // The code step is for a creator account (their password was right)
  const [creator2FA, setCreator2FA] = useState(false);
  const [staySignedIn, setStaySignedIn] = useState(false);
  const [isPWA, setIsPWA] = useState(false);
  const [autoLoginInProgress, setAutoLoginInProgress] = useState(false);
  const autoLoginAttempted = useRef(false);

  // Check if running as PWA on mount and attempt auto-login
  useEffect(() => {
    const isPWAMode = isIOSPWA();
    setIsPWA(isPWAMode);

    // Default to stay signed in when running as PWA
    if (isPWAMode) {
      setStaySignedIn(true);
    }

    // Attempt auto-login if we have a remember token
    // This is the PRIMARY auto-login trigger for returning PWA users
    const tryAutoLogin = async () => {
      // Don't retry if already attempted
      if (autoLoginAttempted.current) return;

      // Check if user intentionally signed out - don't auto-login
      if (hasSignedOutFlag()) {
        return;
      }

      // Quick check: if no indicator cookie, likely no token
      // This is a fast synchronous check before doing async storage checks
      if (!hasIndicatorCookie() && !isPWAMode) {
        return;
      }

      // FIRST: Check for creator session (stored in IndexedDB)
      // This handles creators returning to the PWA
      const creatorSession = await getCreatorSession();
      if (creatorSession) {
        autoLoginAttempted.current = true;
        setAutoLoginInProgress(true);

        // Validate the stored token first: an expired/revoked session would
        // otherwise bounce between here and the dashboard. Offline (fetch
        // fails) still restores so the PWA opens.
        const check = await fetch("/api/portal/profile", {
          headers: { "x-creator-token": creatorSession.token },
        }).catch(() => null);
        if (check && check.status === 401) {
          await clearCreatorSession().catch(() => {});
          setAutoLoginInProgress(false);
          return;
        }

        // Restore to localStorage
        localStorage.setItem("creatorToken", creatorSession.token);
        localStorage.setItem("creatorId", creatorSession.creatorId);
        localStorage.setItem("creatorName", creatorSession.name);
        localStorage.setItem("creatorEmail", creatorSession.email);
        if (creatorSession.avatar) localStorage.setItem("creatorAvatar", creatorSession.avatar);

        // Restore cookies
        const maxAge = 30 * 24 * 60 * 60;
        setCreatorCookie("creatorToken", creatorSession.token, maxAge);
        setCreatorCookie("creatorId", creatorSession.creatorId, maxAge);
        setCreatorCookie("creatorName", encodeURIComponent(creatorSession.name), maxAge);
        setCreatorCookie("creatorEmail", encodeURIComponent(creatorSession.email), maxAge);

        // Redirect to creator dashboard
        router.push("/creator/dashboard");
        return;
      }

      // SECOND: Check for team member remember token
      const storedToken = await getRememberToken();
      if (!storedToken) {
        return;
      }

      autoLoginAttempted.current = true;
      setAutoLoginInProgress(true);

      try {
        const result = await attemptAutoLogin();

        if (result) {
          const signInResult = await signIn("credentials", {
            redirect: false,
            email: result.user.email,
            rememberNonce: result.nonce,
            rememberUserId: result.user.id,
          });

          if (signInResult?.ok) {
            router.push(callbackUrl);
            router.refresh();
            return;
          } else {
            console.error("[Login] signIn failed:", signInResult?.error);
          }
        }
      } catch (err) {
        console.error("[Login] Auto-login error:", err);
      } finally {
        setAutoLoginInProgress(false);
      }
    };

    // Run auto-login check immediately
    tryAutoLogin();
  }, [callbackUrl, router]);

  // If already authenticated, redirect
  useEffect(() => {
    if (status === "authenticated") {
      router.push(callbackUrl);
    }
  }, [status, callbackUrl, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // A creator's code step goes straight to the creator sign-in below
      if (!creator2FA) {
      // First try team member login via NextAuth
      // Only include totpCode if 2FA is required and user has entered a code
      const credentials: Record<string, string | boolean> = {
        email,
        password,
        redirect: false,
      };
      if (requires2FA && totpCode) {
        credentials.totpCode = totpCode;
      }
      const result = await signIn("credentials", credentials);

      if (result?.ok && !result.error) {
        // Team member login successful
        // Clear the signed-out flag since user is logging in
        clearSignedOutFlag();

        // Create remember token if user opted in (especially for PWA)
        if (staySignedIn) {
          try {
            await createRememberToken();
          } catch (err) {
            console.error("Failed to create remember token:", err);
            // Non-blocking - continue with login even if token creation fails
          }
        }
        router.push(callbackUrl);
        router.refresh();
        return;
      }

      // If team login failed with 2FA required, handle that
      if (result?.error === "2FA_REQUIRED") {
        setRequires2FA(true);
        setLoading(false);
        return;
      }

      // Staff-specific failures: show them directly, don't fall back to creator login
      if (
        requires2FA ||
        result?.error === "Invalid 2FA code" ||
        result?.error?.startsWith("Too many")
      ) {
        setError(result?.error || "Invalid email or password");
        setLoading(false);
        return;
      }
      }

      // Team login failed, try creator login
      try {
        const creatorResponse = await fetch("/api/portal/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(creator2FA ? { email, password, totpCode } : { email, password }),
        });

        const creatorData = await creatorResponse.json();

        // Two-step sign-in is on for this creator: the password was right, now the code
        if (creatorResponse.ok && creatorData.twoFactorRequired) {
          setCreator2FA(true);
          setRequires2FA(true);
          setLoading(false);
          return;
        }

        if (creatorResponse.ok) {
          // Clear the signed-out flag since user is logging in
          clearSignedOutFlag();

          // Store creator token and info in localStorage
          localStorage.setItem("creatorToken", creatorData.token);
          localStorage.setItem("creatorId", creatorData.creatorId);
          localStorage.setItem("creatorName", creatorData.name);
          localStorage.setItem("creatorEmail", creatorData.email);
          // Reflect the server's onboarding state (first-time creators still need it)
          const onboardingComplete = creatorData.onboardingCompleted === true;
          localStorage.setItem(
            "creatorOnboardingComplete",
            onboardingComplete ? "true" : "false"
          );

          // Also store in cookies for iOS PWA persistence (localStorage can be cleared on app close)
          const maxAge = 30 * 24 * 60 * 60; // 30 days
          setCreatorCookie("creatorToken", creatorData.token, maxAge);
          setCreatorCookie("creatorId", creatorData.creatorId, maxAge);
          setCreatorCookie("creatorName", encodeURIComponent(creatorData.name), maxAge);
          setCreatorCookie("creatorEmail", encodeURIComponent(creatorData.email), maxAge);

          // Store in IndexedDB for iOS PWA persistence (most reliable on iOS)
          try {
            await storeCreatorSession({
              token: creatorData.token,
              creatorId: creatorData.creatorId,
              name: creatorData.name,
              email: creatorData.email,
            });
          } catch (err) {
            console.warn("Failed to store creator session in IndexedDB:", err);
          }

          // First-time creators go through onboarding before the dashboard
          router.push(
            onboardingComplete ? "/creator/dashboard" : "/portal/onboarding"
          );
          return;
        }

        // Creator login also failed
        setError(creatorData.error || "Invalid email or password");
        setLoading(false);
      } catch (fetchError) {
        console.error("Creator login fetch error:", fetchError);
        setError("Invalid email or password");
        setLoading(false);
      }
    } catch {
      setError("Couldn't sign you in. Check your details and try again.");
      setLoading(false);
    }
  };

  // Show loading state during auto-login or if already authenticated
  if (autoLoginInProgress || status === "authenticated") {
    return (
      <div className="space-y-6">
        <div className="space-y-2 text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-ink-2" />
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            {t(autoLoginInProgress ? "Signing you in..." : "Redirecting...")}
          </h1>
          <p className="text-muted-foreground text-sm">
            {t(autoLoginInProgress ? "Using your saved credentials" : "Please wait...")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t("Welcome back")}
        </h1>
        <p className="text-muted-foreground">
          {t("Sign in to access your portal")}
        </p>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 dark:bg-red-900/20 dark:border-red-800">
            <p className="text-sm text-red-600 dark:text-red-400">{t(error)}</p>
          </div>
        )}

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="text-sm font-medium">
              {t("Email address")}
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
              className="h-12 px-4 "
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password" className="text-sm font-medium">
                {t("Password")}
              </Label>
              <Link
                href="/forgot-password"
                className="text-sm text-ink-2 underline decoration-ctl-hi underline-offset-[3px] transition-colors hover:text-foreground hover:decoration-ink"
              >
                {t("Forgot password?")}
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              placeholder={t("Enter your password")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
              className="h-12 px-4 "
            />
          </div>

          {/* Stay Signed In - especially useful for PWA users */}
          <div className="flex items-center space-x-3">
            <Checkbox aria-label={t("Stay signed in")}
              id="staySignedIn"
              checked={staySignedIn}
              onCheckedChange={(checked) => setStaySignedIn(checked === true)}
              disabled={loading}
            />
            <div className="flex items-center gap-2">
              <Label
                htmlFor="staySignedIn"
                className="text-sm font-medium cursor-pointer"
              >
                {t("Stay signed in")}
              </Label>
              {isPWA && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                  <Smartphone className="h-3 w-3" />
                  {t("Recommended for app")}
                </span>
              )}
            </div>
          </div>

          {requires2FA && (
            <div className="space-y-3 animate-fade-in">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-icon" />
                <Label htmlFor="totpCode" className="text-sm font-medium">
                  {t("Two-Factor Authentication")}
                </Label>
              </div>
              <Input
                id="totpCode"
                type="text"
                autoComplete="one-time-code"
                placeholder="000000"
                value={totpCode}
                // 6-digit TOTP code or an XXXX-XXXX backup code
                onChange={(e) => setTotpCode(e.target.value.replace(/[^0-9a-fA-F-]/g, "").slice(0, 9))}
                required
                disabled={loading}
                autoFocus
                className="h-14 px-4 text-center text-2xl font-semibold tracking-[0.3em] tabular-nums"
              />
              <p className="text-xs text-muted-foreground text-center">
                {t("Enter the 6-digit code from your authenticator app, or a backup code")}
              </p>
            </div>
          )}
        </div>

        <Button
          type="submit"
          disabled={loading}
          className="w-full h-12 text-base"
        >
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <>
              {t(requires2FA ? "Verify & Sign In" : "Sign In")}
              <ArrowRight className="ml-2 h-5 w-5" />
            </>
          )}
        </Button>
      </form>

      {/* Footer */}
      <div className="pt-4 border-t border-border">
        <p className="text-sm text-center text-muted-foreground">
          {t("Need access? Contact your administrator.")}

        </p>
      </div>
    </div>
  );
}

function LoginFormFallback() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-48 bg-muted rounded-lg animate-shimmer" />
        <div className="h-5 w-64 bg-muted rounded-lg animate-shimmer" />
      </div>
      <div className="space-y-4">
        <div className="h-12 w-full bg-tile-hi rounded-md animate-pulse" />
        <div className="h-12 w-full bg-tile-hi rounded-md animate-pulse" />
        <div className="h-12 w-full bg-tile-hi rounded-md animate-pulse" />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFormFallback />}>
      <LoginForm />
    </Suspense>
  );
}
