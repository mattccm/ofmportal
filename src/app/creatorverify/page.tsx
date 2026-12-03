"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import { BRAND } from "@/lib/brand";
import { rich, useLang, useT } from "@/components/i18n/language-provider";

type Proxy = {
  host: string;
  port: string;
  username: string;
  password: string;
  app: string;
  expectIp: string;
};

const STEP_KEYS = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"] as const;
type StepKey = (typeof STEP_KEYS)[number];
const PROGRESS_KEY = "cv-progress-v1";

const CSS = `
.cv-root{
  --cv-bg:var(--background);--cv-surface:var(--card);--cv-raise:var(--muted);
  --cv-ink:var(--foreground);--cv-muted:var(--muted-foreground);--cv-line:var(--border);--cv-chip:var(--secondary);
  --cv-accent:var(--primary);--cv-accent-ink:var(--primary-foreground);
  --cv-soft:var(--accent);--cv-soft-ink:var(--accent-foreground);--cv-bad:var(--destructive);
  --cv-grad:var(--primary);
  --cv-fsans:var(--font-sans),-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  --cv-fhead:var(--font-display),var(--font-sans),sans-serif;--cv-mono:var(--font-mono),ui-monospace,Menlo,monospace;
  min-height:100%;background:var(--cv-bg);color:var(--cv-ink);font-family:var(--cv-fsans);line-height:1.5}
.cv-root *{box-sizing:border-box}

.cv-hero{position:relative;overflow:hidden;background:var(--tw-tile);
  padding:24px 16px 22px;color:#fff}
.cv-hero-in{position:relative;z-index:1;max-width:560px;margin:0 auto}
.cv-logo{filter:brightness(0) invert(1);opacity:.96}
.cv-kicker{margin:14px 0 0;font-family:var(--cv-fhead);font-weight:700;font-size:26px;line-height:1.08;letter-spacing:-.01em;color:#fff}
.cv-hero-sub{margin:7px 0 0;color:var(--tw-ink-2);font-size:13.5px;max-width:34rem}
.cv-hero-prog{margin-top:16px;display:flex;align-items:center;gap:11px}
.cv-hero-prog .track{flex:1;height:7px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden}
.cv-hero-prog .track>i{display:block;height:100%;width:0;border-radius:999px;background:var(--tw-ink);transition:width .35s ease}
.cv-hero-prog .lbl{font-variant-numeric:tabular-nums;font-size:12.5px;font-weight:600;color:var(--tw-ink)}

.cv-wrap{max-width:560px;margin:0 auto;padding:18px 16px 56px}
.cv-meta{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:4px}
.cv-pill{display:inline-flex;align-items:center;background:var(--cv-chip);color:var(--cv-muted);font-size:12.5px;font-weight:600;padding:6px 11px;border-radius:999px}
.cv-steps{list-style:none;margin:16px 0 0;padding:0;display:flex;flex-direction:column;gap:14px}
.cv-step{background:var(--cv-surface);border:1px solid var(--cv-line);border-radius:10px;padding:16px 15px}
.cv-step.done{border-color:color-mix(in srgb,var(--cv-accent) 45%,var(--cv-line))}
.cv-shead{display:flex;gap:12px;align-items:flex-start}
.cv-num{flex:0 0 auto;width:32px;height:32px;border-radius:8px;background:var(--tw-tile-hi);color:var(--tw-ink);
  font-family:var(--cv-fhead);font-weight:700;font-size:15px;display:grid;place-items:center;font-variant-numeric:tabular-nums}
.cv-stitle{font-family:var(--cv-fhead);font-weight:600;font-size:16.5px;margin:4px 0 0;flex:1;min-width:0}
.cv-sbody{margin:11px 0 0}
.cv-sbody p{margin:0 0 10px;color:var(--cv-muted)}
.cv-sbody p:last-child{margin-bottom:0}
.cv-sbody b{color:var(--cv-ink);font-weight:600}
.cv-note{display:flex;gap:9px;background:var(--cv-chip);border-radius:10px;padding:11px 12px;margin-top:11px;font-size:13.5px;color:var(--cv-ink)}
.cv-note.good{background:var(--cv-soft)}
.cv-note .ic{flex:0 0 auto;font-weight:800;color:var(--cv-muted)}
.cv-note.good .ic{color:var(--cv-accent)}
.cv-fields{margin-top:12px;border:1px solid var(--cv-line);border-radius:10px;overflow:hidden;background:var(--cv-raise)}
.cv-frow{display:flex;align-items:center;gap:10px;padding:10px 12px;border-top:1px solid var(--cv-line)}
.cv-frow:first-child{border-top:0}
.cv-flabel{flex:0 0 86px;font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--cv-muted);font-weight:700}
.cv-fval{flex:1;min-width:0;font-family:var(--cv-mono);font-size:14px;word-break:break-all}
.cv-copy{flex:0 0 auto;border:1px solid var(--cv-line);background:var(--cv-surface);color:var(--cv-accent);font-family:var(--cv-fsans);
  font-weight:600;font-size:12.5px;padding:7px 12px;border-radius:8px;cursor:pointer}
.cv-copy.ok{color:var(--cv-accent);border-color:color-mix(in srgb,var(--cv-accent) 45%,var(--cv-line))}
.cv-expect{display:flex;align-items:center;gap:10px;margin-top:12px;background:var(--cv-soft);border-radius:10px;padding:12px}
.cv-expect .ip{font-family:var(--cv-mono);font-weight:700;font-size:17px;color:var(--cv-accent)}
.cv-expect small{display:block;color:var(--cv-muted);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.05em}
.cv-check{display:flex;align-items:center;gap:10px;margin-top:14px;padding-top:13px;border-top:1px dashed var(--cv-line);cursor:pointer;user-select:none}
.cv-check input{width:20px;height:20px;accent-color:var(--cv-accent);flex:0 0 auto}
.cv-check span{font-size:14px;font-weight:600;color:var(--cv-muted)}
.cv-step.done .cv-check span{color:var(--cv-accent)}
.cv-ts{margin-top:18px;background:var(--cv-surface);border:1px solid var(--cv-line);border-radius:10px;padding:4px 15px}
.cv-ts summary{font-family:var(--cv-fhead);font-weight:600;font-size:15px;padding:13px 0;cursor:pointer;list-style:none}
.cv-ts summary::-webkit-details-marker{display:none}
.cv-ts summary::after{content:"+";float:right;color:var(--cv-muted);font-weight:700}
.cv-ts[open] summary::after{content:"\\2013"}
.cv-ts h4{margin:14px 0 4px;font-size:14px}
.cv-ts p{margin:0 0 6px;color:var(--cv-muted);font-size:13.5px}
.cv-foot{margin-top:22px;color:var(--cv-muted);font-size:12.5px;text-align:center}

.cv-gate{max-width:420px;margin:0 auto;padding:30px 16px 48px}
.cv-card{background:var(--cv-surface);border:1px solid var(--cv-line);border-radius:10px;padding:26px 22px;text-align:center;
  box-shadow:0 18px 40px -24px rgba(2,6,23,.4)}
.cv-lock{width:50px;height:50px;border-radius:10px;background:var(--tw-tile-hi);color:var(--tw-ink);display:grid;place-items:center;margin:0 auto 14px;font-size:22px;
  box-shadow:0 10px 20px -8px color-mix(in srgb,var(--cv-accent) 60%,transparent)}
.cv-card h2{font-family:var(--cv-fhead);font-size:20px;margin:0 0 6px}
.cv-card p{color:var(--cv-muted);font-size:13.5px;margin:0 0 18px}
.cv-input{width:100%;padding:12px 14px;border:1px solid var(--cv-line);border-radius:10px;background:var(--cv-raise);color:var(--cv-ink);font:inherit;font-size:16px;text-align:center}
.cv-input:focus{outline:2px solid var(--cv-accent);outline-offset:0;border-color:transparent}
.cv-btn{width:100%;margin-top:11px;border:none;border-radius:10px;padding:13px 14px;font-weight:700;font-size:15px;cursor:pointer;
  background:var(--cv-accent);color:var(--cv-accent-ink);font-family:var(--cv-fsans);transition:transform .15s ease,box-shadow .15s ease}
.cv-btn:not(:disabled):active{transform:translateY(1px)}
.cv-btn:disabled{opacity:.55;cursor:default}
.cv-err{color:var(--cv-bad);font-size:13px;min-height:18px;margin-top:10px}
.cv-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--tw-raised);color:var(--tw-ink);
  padding:9px 16px;border-radius:999px;font-size:13px;font-weight:600;opacity:0;transition:opacity .2s;pointer-events:none;z-index:50}
.cv-toast.show{opacity:1}
`;

function Field({
  label,
  value,
  onCopy,
}: {
  label: string;
  value: string;
  onCopy: (v: string, el: HTMLButtonElement) => void;
}) {
  const t = useT();
  return (
    <div className="cv-frow">
      <span className="cv-flabel">{label}</span>
      <span className="cv-fval">{value}</span>
      <button className="cv-copy" type="button" onClick={(e) => onCopy(value, e.currentTarget)}>
        {t("Copy")}
      </button>
    </div>
  );
}

function Hero({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  return (
    <div className="cv-hero">
      <div className="cv-hero-in">
        <Image className="cv-logo" src={BRAND.logoPath} alt={BRAND.name} width={38} height={38} priority />
        <h1 className="cv-kicker">{title}</h1>
        <p className="cv-hero-sub">{sub}</p>
        {children}
      </div>
    </div>
  );
}

export default function CreatorVerifyPage() {
  const { t } = useLang();
  const [locked, setLocked] = useState(true);
  const [pw, setPw] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // English as written here; shown through t() so the picker switches it too
  const [error, setError] = useState("");
  const [proxy, setProxy] = useState<Proxy | null>(null);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      if (raw) setDone(JSON.parse(raw) as Record<string, boolean>);
    } catch {
      // storage unavailable; start fresh
    }
  }, []);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 1500);
  }, []);

  const copy = useCallback(
    (text: string, el?: HTMLButtonElement) => {
      const ok = () => {
        flash(t("Copied"));
        if (el) {
          const original = el.textContent;
          el.classList.add("ok");
          el.textContent = t("Copied");
          window.setTimeout(() => {
            el.classList.remove("ok");
            el.textContent = original;
          }, 1400);
        }
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(ok, () => fallback(text) && ok());
      } else if (fallback(text)) {
        ok();
      }
    },
    [flash, t],
  );

  const unlock = useCallback(async () => {
    if (!pw || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/creatorverify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: pw }),
      });
      if (res.ok) {
        const data = (await res.json()) as { proxy: Proxy };
        setProxy(data.proxy);
        setLocked(false);
      } else {
        setError("That password isn't right. Check with Matt.");
      }
    } catch {
      setError("Connection problem. Try again.");
    } finally {
      setSubmitting(false);
    }
  }, [pw, submitting]);

  const toggle = useCallback((key: StepKey, checked: boolean) => {
    setDone((prev) => {
      const next = { ...prev, [key]: checked };
      try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const completed = STEP_KEYS.filter((k) => done[k]).length;
  const pct = Math.round((completed / STEP_KEYS.length) * 100);

  if (locked) {
    return (
      <div className="cv-root">
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <Hero
          title={t("Creator Verification")}
          sub={t("Enter the access password Matt gave you to open your setup guide.")}
        />
        <div className="cv-gate">
          <div className="cv-card">
            <div className="cv-lock" aria-hidden>
              &#128274;
            </div>
            <h2>{t("Enter your password")}</h2>
            <p>{t("This keeps your setup details private.")}</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void unlock();
              }}
            >
              <input
                className="cv-input"
                id="cv-password"
                type="password"
                inputMode="text"
                autoComplete="off"
                placeholder={t("Access password")}
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoFocus
              />
              <button className="cv-btn" type="submit" disabled={submitting || !pw}>
                {t(submitting ? "Checking…" : "Unlock guide")}
              </button>
            </form>
            <div className="cv-err">{error && t(error)}</div>
          </div>
        </div>
        <div className={`cv-toast${toast ? " show" : ""}`}>{toast}</div>
      </div>
    );
  }

  const p = proxy as Proxy;
  const step = (key: StepKey, label: string) => (
    <label className="cv-check">
      <input type="checkbox" checked={!!done[key]} onChange={(e) => toggle(key, e.target.checked)} />
      <span>{label}</span>
    </label>
  );
  const allow = <b>{t("Allow")}</b>;
  const safari = <b>Safari</b>;
  const on = <b>{t("ON")}</b>;

  return (
    <div className="cv-root">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <Hero
        title={t("Selfie Verification")}
        sub={t("Set up the proxy, then do your selfie check. About 10 minutes.")}
      >
        <div className="cv-hero-prog">
          <div className="track">
            <i style={{ width: `${pct}%` }} />
          </div>
          <span className="lbl">
            {completed}/{STEP_KEYS.length}
          </span>
        </div>
      </Hero>

      <div className="cv-wrap">
        <div className="cv-meta">
          <span className="cv-pill">{t("~10 minutes")}</span>
          <span className="cv-pill">{t("Just a quick selfie")}</span>
          <span className="cv-pill">{t("Good lighting")}</span>
          <span className="cv-pill">{t("Keep the proxy ON the whole time")}</span>
        </div>

        <ol className="cv-steps">
          <li className={`cv-step${done.s1 ? " done" : ""}`}>
            <div className="cv-shead">
              <div className="cv-num">1</div>
              <h3 className="cv-stitle">{t("Install the proxy app")}</h3>
            </div>
            <div className="cv-sbody">
              <p>
                {rich(t("On the iPhone, open the {store} and install {app} (free). It lets the phone use a proxy."), {
                  store: <b>App Store</b>,
                  app: <b>{p.app}</b>,
                })}
              </p>
            </div>
            {step("s1", t("Installed"))}
          </li>

          <li className={`cv-step${done.s2 ? " done" : ""}`}>
            <div className="cv-shead">
              <div className="cv-num">2</div>
              <h3 className="cv-stitle">{t("Add the proxy")}</h3>
            </div>
            <div className="cv-sbody">
              <p>
                {rich(
                  t(
                    "Open {app} and add a new proxy. Choose type {socks}, turn {auth}, and enter the details below. Tap Copy and paste each one.",
                    { app: p.app }
                  ),
                  { socks: <b>SOCKS5</b>, auth: <b>{t("authentication on")}</b> }
                )}
              </p>
              <div className="cv-fields">
                <div className="cv-frow">
                  <span className="cv-flabel">{t("Type")}</span>
                  <span className="cv-fval">SOCKS5</span>
                </div>
                <Field label={t("Server")} value={p.host} onCopy={copy} />
                <Field label={t("Port")} value={p.port} onCopy={copy} />
                <Field label={t("Username")} value={p.username} onCopy={copy} />
                <Field label={t("Password")} value={p.password} onCopy={copy} />
              </div>
              <p style={{ marginTop: 11 }}>
                {rich(t("Give it any name you like, then {save}."), { save: <b>{t("Save")}</b> })}
              </p>
            </div>
            {step("s2", t("Proxy added"))}
          </li>

          <li className={`cv-step${done.s3 ? " done" : ""}`}>
            <div className="cv-shead">
              <div className="cv-num">3</div>
              <h3 className="cv-stitle">{t("Turn it on")}</h3>
            </div>
            <div className="cv-sbody">
              <p>
                {rich(t("Select the proxy you just added and tap the {toggle} so it turns on."), {
                  toggle: <b>{t("connect toggle")}</b>,
                })}
              </p>
              <p>
                {rich(
                  t("The first time, iPhone asks to {add}. Tap {allow} and confirm with Face ID or your passcode."),
                  { add: <b>{t("Add VPN Configuration")}</b>, allow }
                )}
              </p>
              <div className="cv-note good">
                <span className="ic">&#10003;</span>
                <span>
                  {rich(t("You’ll see a small {vpn} badge at the top of the screen. That means it’s on."), {
                    vpn: <b>VPN</b>,
                  })}
                </span>
              </div>
            </div>
            {step("s3", t("Connected (VPN badge showing)"))}
          </li>

          <li className={`cv-step${done.s4 ? " done" : ""}`}>
            <div className="cv-shead">
              <div className="cv-num">4</div>
              <h3 className="cv-stitle">{t("Check it’s working")}</h3>
            </div>
            <div className="cv-sbody">
              <p>
                {rich(t("Open {safari} and go to {site}. It should show this exact number:"), {
                  safari,
                  site: <b>api.ipify.org</b>,
                })}
              </p>
              <div className="cv-expect">
                <div>
                  <small>{t("You should see")}</small>
                  <span className="ip">{p.expectIp || t("the IP Matt gave you")}</span>
                </div>
              </div>
              <div className="cv-note">
                <span className="ic">!</span>
                <span>
                  {t("If it shows a different number, the proxy isn’t on. Go back to step 3 and connect, then check again.")}
                </span>
              </div>
            </div>
            {step("s4", t("Shows the right IP"))}
          </li>

          <li className={`cv-step${done.s5 ? " done" : ""}`}>
            <div className="cv-shead">
              <div className="cv-num">5</div>
              <h3 className="cv-stitle">{t("Get the verification link from Matt")}</h3>
            </div>
            <div className="cv-sbody">
              <p>
                {rich(
                  t("{ask} These links refresh within about {time}, so message him once the proxy is on and you’re ready."),
                  { ask: <b>{t("Ask Matt for the verification link.")}</b>, time: <b>{t("10 minutes")}</b> }
                )}
              </p>
              <div className="cv-note">
                <span className="ic">!</span>
                <span>
                  {rich(
                    t("Make sure you’re {both} so he can send a fresh link and you can open it right away before it expires."),
                    { both: <b>{t("both online at the same time")}</b> }
                  )}
                </span>
              </div>
              <p style={{ marginTop: 11 }}>
                {rich(t("Open the link he sends in {safari}, with the proxy still {on}."), { safari, on })}
              </p>
            </div>
            {step("s5", t("Opened Matt's link in Safari"))}
          </li>

          <li className={`cv-step${done.s6 ? " done" : ""}`}>
            <div className="cv-shead">
              <div className="cv-num">6</div>
              <h3 className="cv-stitle">{t("Allow the camera")}</h3>
            </div>
            <div className="cv-sbody">
              <p>
                {rich(t("When Safari asks to use the {camera}, tap {allow}. The page needs it for your selfie."), {
                  camera: <b>{t("camera")}</b>,
                  allow,
                })}
              </p>
              <div className="cv-note">
                <span className="ic">!</span>
                <span>
                  {rich(t("Tapped Don’t Allow by accident? Go to {path}, then reopen the link."), {
                    path: <b>{t("Settings › Safari › Camera › Allow")}</b>,
                  })}
                </span>
              </div>
            </div>
            {step("s6", t("Camera allowed"))}
          </li>

          <li className={`cv-step${done.s7 ? " done" : ""}`}>
            <div className="cv-shead">
              <div className="cv-num">7</div>
              <h3 className="cv-stitle">{t("Take the selfie")}</h3>
            </div>
            <div className="cv-sbody">
              <p>
                {rich(
                  t(
                    "It’s a quick {check} only. Center your face in the frame and follow the on-screen prompts (look straight at the camera, and move your head or blink if it asks)."
                  ),
                  { check: <b>{t("selfie check")}</b> }
                )}
              </p>
              <div className="cv-note good">
                <span className="ic">&#10003;</span>
                <span>
                  {t(
                    "For the cleanest pass: bright, even light on your face; no hat, mask, or glasses glare; plain background; hold the phone steady at eye level."
                  )}
                </span>
              </div>
            </div>
            {step("s7", t("Selfie submitted"))}
          </li>

          <li className={`cv-step${done.s8 ? " done" : ""}`}>
            <div className="cv-shead">
              <div className="cv-num">8</div>
              <h3 className="cv-stitle">{t("Finish")}</h3>
            </div>
            <div className="cv-sbody">
              <p>
                {rich(t("Wait for the page to say {submitted} or {complete}. Keep the proxy {on} until you see that."), {
                  submitted: <b>{t("submitted")}</b>,
                  complete: <b>{t("complete")}</b>,
                  on,
                })}
              </p>
              <p>
                {rich(t("Once it’s confirmed, you can open {app} and {off}. Done.", { app: p.app }), {
                  off: <b>{t("toggle it off")}</b>,
                })}
              </p>
            </div>
            {step("s8", t("Confirmation received"))}
          </li>
        </ol>

        <details className="cv-ts">
          <summary>{t("Something not working?")}</summary>
          <div>
            <h4>{t("The page won’t load or says verification failed")}</h4>
            <p>
              {t(
                "Check the proxy is on (VPN badge showing) and step 4 shows the right IP. Fully close Safari, reopen the link, and try again in a minute."
              )}
            </p>
            <h4>{t("Stay on one connection")}</h4>
            <p>{t("Don’t switch between Wi-Fi and mobile data during the process. Pick one and keep it the whole time.")}</p>
            <h4>{t("Camera is black or blocked")}</h4>
            <p>{t("Settings › Safari › Camera › Allow. Also close other apps that might be using the camera.")}</p>
          </div>
        </details>

        <div className="cv-foot">{t("Keep this page and password private.")}</div>
      </div>
      <div className={`cv-toast${toast ? " show" : ""}`}>{toast}</div>
    </div>
  );
}

function fallback(text: string): boolean {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
