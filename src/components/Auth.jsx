import { useEffect, useRef, useState } from "react";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { cloudConfigured, supabase } from "../lib/supabase.js";
import { readableError } from "../lib/agreement.js";
import Modal from "./Modal.jsx";

export function useAccount() {
  const [state, setState] = useState({ ready: !supabase, session: null, error: "", recovery: false });
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    let authEventReceived = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      authEventReceived = true;
      if (active) setState(previous => ({
        ready: true, session, error: "",
        recovery: event === "PASSWORD_RECOVERY" || (event !== "SIGNED_OUT" && previous.recovery),
      }));
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (active && !authEventReceived) setState({ ready: true, session: data.session, error: error?.message || "", recovery: false });
    }).catch(error => {
      if (active) setState({ ready: true, session: null, error: readableError(error), recovery: false });
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);
  return { ...state, finishRecovery: () => setState(previous => ({ ...previous, recovery: false })) };
}

export default function Auth({ onClose, tr, recovery = false, initialMode = "signup" }) {
  const [mode, setMode] = useState(recovery ? "update" : initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const title = mode === "signup" ? tr("Create your account", "अपना खाता बनाएं") : mode === "login" ? tr("Welcome back", "वापस स्वागत है") : tr("Reset your password", "पासवर्ड बदलें");

  async function submit(event) {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");
    setError(""); setMessage(""); setBusy(true);
    try {
      let response;
      if (mode === "signup") response = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/` } });
      if (mode === "login") response = await supabase.auth.signInWithPassword({ email, password });
      if (mode === "reset") response = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/` });
      if (mode === "update") response = await supabase.auth.updateUser({ password });
      if (response.error) throw new Error(response.error.message);
      if (!mounted.current) return;
      if (mode === "login" || mode === "update" || response.data?.session) onClose();
      else setMessage(mode === "signup"
        ? tr("Check your email to confirm your account. If you already have one, sign in instead.", "खाते की पुष्टि के लिए ईमेल देखें। पहले से खाता है तो साइन इन करें।")
        : tr("If this email has an account, a password reset link is on its way.", "इस ईमेल पर खाता है तो पासवर्ड बदलने का लिंक भेजा जाएगा।"));
    } catch (error) { if (mounted.current) setError(readableError(error)); }
    finally { if (mounted.current) setBusy(false); }
  }

  function switchMode(next) { setMode(next); setError(""); setMessage(""); }
  return <Modal title={title} onClose={() => { if (!busy) onClose(); }}>
    <div className="auth-intro"><span className="tile-icon"><LockKeyhole size={23} /></span>
      <p>{tr("A private home for your agreements, on every device.", "हर डिवाइस पर आपके समझौतों के लिए एक निजी जगह।")}</p></div>
    <div className="notice"><LockKeyhole size={17} /><p>{tr("Guest drafts stay in this browser. Signing in does not upload them or add them to your account.", "अतिथि ड्राफ्ट इसी ब्राउज़र में रहेंगे। साइन इन करने पर वे अपलोड नहीं होंगे।")}</p></div>
    {!cloudConfigured ? <div className="notice warning" role="status"><p>{tr("Account services are not configured yet. Add the Supabase project settings and run the database migration to enable registration. You can keep working as a guest.", "खाता सेवा अभी कॉन्फ़िगर नहीं है। Supabase सेटिंग और डेटाबेस माइग्रेशन के बाद पंजीकरण चालू होगा। अभी अतिथि के रूप में काम करें।")}</p></div> :
      <form onSubmit={submit} className="stack">
        {mode !== "update" && <label>{tr("Email address", "ईमेल")}<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" /></label>}
        {mode !== "reset" && <label>{tr("Password", "पासवर्ड")}<input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} maxLength={128} required /><small>{tr("At least 8 characters.", "कम से कम 8 अक्षर।")}</small></label>}
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="success" role="status"><Mail size={18} />{message}</p>}
        <button className="primary" disabled={busy}>{busy ? tr("Please wait…", "कृपया प्रतीक्षा करें…") : mode === "signup" ? tr("Create account", "खाता बनाएं") : mode === "login" ? tr("Sign in", "साइन इन") : tr("Reset password", "पासवर्ड बदलें")}<ArrowRight size={18} /></button>
      </form>}
    {mode !== "update" && <div className="auth-links">
      <button className="text-button" disabled={busy} onClick={() => switchMode(mode === "login" ? "signup" : "login")}>{mode === "login" ? tr("New here? Create an account", "नए हैं? खाता बनाएं") : tr("Already have an account? Sign in", "पहले से खाता है? साइन इन करें")}</button>
      {mode === "login" && <button className="text-button" disabled={busy} onClick={() => switchMode("reset")}>{tr("Forgot password?", "पासवर्ड भूल गए?")}</button>}
    </div>}
  </Modal>;
}
