import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, Check, ChevronRight, ClipboardList, Cloud, FileText, Headphones, Home, Info, Laptop, LockKeyhole, LogIn, LogOut, Menu, MessageSquare, Mic, Plus, Search, Settings, ShieldCheck, X } from "lucide-react";
import { createAccountRepository, createGuestRepository } from "./lib/storage.js";
import { readableError } from "./lib/agreement.js";
import { supabase } from "./lib/supabase.js";
import Auth, { useAccount } from "./components/Auth.jsx";
import Modal from "./components/Modal.jsx";
import CreateAgreement from "./components/CreateAgreement.jsx";
import AgreementDetail from "./components/AgreementDetail.jsx";
import "./styles.css";

function Brand() {
  return <div className="brand"><div className="brand-mark"><img src="/vachan-logo.png" alt="" /></div><div><b>Vachan<span>.</span></b><small>A promise you keep.</small></div></div>;
}

function Waveform() {
  return <div className="waveform" aria-hidden="true">{[12, 22, 34, 19, 42, 64, 36, 78, 50, 30, 60, 42, 20, 32, 14].map((height, index) => <i key={index} style={{ height }} />)}</div>;
}

function App() {
  const account = useAccount();
  const [lang, setLang] = useState("en");
  const [auth, setAuth] = useState("");
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [error, setError] = useState("");
  const tr = (english, hindi) => lang === "en" ? english : hindi;
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { setAuth(""); }, [account.session?.user.id]);
  async function signOut() {
    if (!supabase) return;
    setLogoutBusy(true); setError("");
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw new Error(error.message);
    } catch (error) { setError(readableError(error)); }
    finally { setLogoutBusy(false); }
  }
  if (!account.ready) return <div className="loading-screen"><Brand /><p role="status">{tr("Opening your workspace…", "कार्यस्थल खुल रहा है…")}</p></div>;
  if (account.error) return <div className="loading-screen"><Brand /><p className="error" role="alert">{account.error}</p><button className="secondary" onClick={() => location.reload()}>{tr("Retry session check", "सत्र फिर जाँचें")}</button></div>;
  return <>
    {error && <div className="global-error" role="alert">{error}<button className="icon-button" aria-label="Dismiss error" onClick={() => setError("")}><X size={18} /></button></div>}
    <Workspace key={account.session?.user.id || "guest"} user={account.session?.user || null} lang={lang} setLang={setLang} tr={tr} onAuth={setAuth} onSignOut={signOut} logoutBusy={logoutBusy} />
    {(auth || account.recovery) && <Auth key={account.recovery ? "recovery" : auth} initialMode={auth || "login"} recovery={account.recovery} tr={tr} onClose={() => { setAuth(""); account.finishRecovery(); }} />}
  </>;
}

function Workspace({ user, lang, setLang, tr, onAuth, onSignOut, logoutBusy }) {
  const repository = useMemo(() => user ? createAccountRepository(supabase, user.id) : createGuestRepository(), [user?.id]);
  const [agreements, setAgreements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState("home");
  const [selected, setSelected] = useState(null);
  const [creating, setCreating] = useState(false);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [clear, setClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    repository.list().then(data => { if (active) setAgreements(data); })
      .catch(error => { if (active) setError(readableError(error)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [repository, revision]);
  useEffect(() => () => { if (!user) repository.close().catch(error => console.error("Could not close guest storage:", error)); }, [repository, user?.id]);

  const nav = [
    ["home", Home, tr("Overview", "अवलोकन")],
    ["agreements", ClipboardList, tr("Agreements", "समझौते")],
    ["chats", MessageSquare, tr("Conversations", "बातचीत")],
    ["settings", Settings, tr("Storage & account", "स्टोरेज और खाता")],
  ];
  const pageTitle = nav.find(([id]) => id === page)?.[2];
  function navigate(next) { setPage(next); setSelected(null); setMenu(false); setSearch(""); setFilter("all"); }
  async function save(agreement, audio) {
    const saved = await repository.save(agreement, audio);
    setAgreements(previous => [saved, ...previous.filter(item => item.id !== saved.id)]);
    return saved;
  }
  async function create(agreement, audio) {
    const saved = await save(agreement, audio);
    setCreating(false); setSelected(saved);
  }
  async function remove(id) {
    await repository.remove(id);
    setAgreements(previous => previous.filter(item => item.id !== id)); setSelected(null);
  }
  async function clearGuest() {
    setClearing(true); setError("");
    try { await repository.clear(); setAgreements([]); setClear(false); }
    catch (error) { setError(readableError(error)); setClear(false); }
    finally { setClearing(false); }
  }
  const filtered = agreements.filter(agreement => (filter === "all" || agreement.mode === filter) &&
    `${agreement.title} ${agreement.parties.join(" ")}`.toLowerCase().includes(search.toLowerCase()));

  return <div className="app-shell">
    <a className="skip-link" href="#main">{tr("Skip to content", "मुख्य सामग्री पर जाएं")}</a>
    {menu && <button className="menu-scrim" aria-label={tr("Close navigation", "नेविगेशन बंद करें")} onClick={() => setMenu(false)} />}
    <aside className={`sidebar ${menu ? "open" : ""}`}>
      <div className="sidebar-brand"><Brand /><button className="icon-button mobile-only" aria-label={tr("Close navigation", "नेविगेशन बंद करें")} onClick={() => setMenu(false)}><X size={21} /></button></div>
      <p className="nav-label">{tr("YOUR WORKSPACE", "आपका कार्यस्थल")}</p>
      <nav aria-label={tr("Main navigation", "मुख्य नेविगेशन")}>{nav.map(([id, Icon, label]) => <button key={id} className={page === id ? "active" : ""} aria-current={page === id ? "page" : undefined} disabled={Boolean(selected)} onClick={() => navigate(id)}><Icon size={19} />{label}{id === "agreements" && agreements.length > 0 && <span className="nav-count">{agreements.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom">
        <div className="sidebar-note"><ShieldCheck size={23} /><b>{tr("Clarity starts with consent.", "स्पष्टता की शुरुआत अनुमति से।")}</b><p>{tr("Listen. Review. Keep your word.", "सुनें। समीक्षा करें। वचन निभाएं।")}</p></div>
        <div className="sidebar-account"><span className="avatar">{user ? user.email?.slice(0, 1).toUpperCase() || "U" : <Laptop size={19} />}</span><div><b>{user ? tr("Personal workspace", "निजी कार्यस्थल") : tr("Guest workspace", "अतिथि कार्यस्थल")}</b><small>{user ? user.email : tr("On this browser only", "केवल इस ब्राउज़र में")}</small></div></div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="topbar-left"><button className="icon-button mobile-only" aria-label={tr("Open navigation", "नेविगेशन खोलें")} onClick={() => setMenu(true)}><Menu size={22} /></button><span className="breadcrumb">{tr("Workspace", "कार्यस्थल")}<ChevronRight size={14} /><b>{selected ? tr("Agreement", "समझौता") : pageTitle}</b></span></div>
        <div className="topbar-actions"><div className="language-switch" aria-label="Language"><button aria-pressed={lang === "en"} className={lang === "en" ? "active" : ""} onClick={() => setLang("en")}>EN</button><button aria-pressed={lang === "hi"} className={lang === "hi" ? "active" : ""} onClick={() => setLang("hi")}>हिं</button></div>
          {user ? <button className="text-button" disabled={logoutBusy || Boolean(selected)} onClick={onSignOut}><LogOut size={17} /><span>{tr("Sign out", "साइन आउट")}</span></button> : <button className="text-button" disabled={Boolean(selected)} onClick={() => onAuth("login")}><LogIn size={17} /><span>{tr("Sign in", "साइन इन")}</span></button>}
        </div>
      </header>
      <main id="main" className="main-content">
        <div className={`storage-strip ${user ? "cloud" : ""}`}><span className="storage-status"><i />{user ? <Cloud size={15} /> : <Laptop size={15} />}{user ? tr("Private account storage", "निजी खाता स्टोरेज") : tr("Guest workspace", "अतिथि कार्यस्थल")}</span><span>{user ? tr("Only your account can access these records.", "केवल आपका खाता इन रिकॉर्ड तक पहुँच सकता है।") : tr("Your agreements stay in this browser. Nothing is uploaded.", "समझौते इसी ब्राउज़र में रहते हैं। कुछ भी अपलोड नहीं होता।")}</span></div>
        {selected ? <AgreementDetail key={selected.id} agreement={selected} repository={repository} onSave={save} onDelete={remove} onBack={() => setSelected(null)} tr={tr} isGuest={!user} /> : <>
          {page !== "settings" && <div className="page-heading"><div><p className="eyebrow">{tr("A LITTLE CLARITY. A LOT OF TRUST.", "थोड़ी स्पष्टता। बहुत सारा भरोसा।")}</p><h1>{page === "home" ? tr("Good words. Kept together.", "अच्छी बातें। साथ सहेजें।") : pageTitle}</h1><p className="muted">{tr("A clear record of what you said, agreed and plan to do.", "जो कहा, सहमति हुई और करना है — उसका स्पष्ट रिकॉर्ड।")}</p></div>
            <button className="primary new-agreement" disabled={loading || Boolean(error)} onClick={() => setCreating(true)}><Plus size={20} />{tr("New agreement", "नया समझौता")}</button>
          </div>}
          {error && <div className="error error-panel" role="alert"><p>{error}</p><button className="secondary" onClick={() => setRevision(value => value + 1)}>{tr("Try again", "फिर कोशिश करें")}</button></div>}
          {loading ? <div className="panel loading-state" role="status">{tr("Loading your agreements…", "समझौते लोड हो रहे हैं…")}</div> : !error && page !== "settings" && <>
            {agreements.length === 0 ? <section className="empty-panel panel">
              <div className="empty-art"><Waveform /><span className="art-orbit"><Mic size={25} /></span></div>
              <span className="badge subtle">{tr("A fresh start", "नई शुरुआत")}</span>
              <h2>{page === "chats" ? tr("Your conversations will live here.", "आपकी बातचीत यहाँ रहेगी।") : tr("Every promise starts with a conversation.", "हर वचन की शुरुआत बातचीत से होती है।")}</h2>
              <p>{tr("No agreements yet. Start with your own conversation, add the agreed points, and keep everything in one place.", "अभी कोई समझौता नहीं। अपनी बातचीत से शुरू करें, सहमत बिंदु जोड़ें और सब एक जगह सहेजें।")}</p>
              <div className="empty-steps"><span><Mic size={16} />{tr("Talk or type", "बोलें या लिखें")}</span><ChevronRight size={14} /><span><ClipboardList size={16} />{tr("Review the points", "बिंदुओं की समीक्षा")}</span><ChevronRight size={14} /><span><Check size={16} />{tr("Track your progress", "प्रगति देखें")}</span></div>
            </section> : <section className="panel list-panel">
              <div className="list-toolbar"><div className="filter-tabs" aria-label={tr("Filter agreements", "समझौते फ़िल्टर करें")}>{["all", "routine", "vagree"].map(value => <button key={value} className={filter === value ? "active" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === "all" ? tr("All", "सभी") : value === "routine" ? "Routine" : "V-Agree"}</button>)}</div><label className="search-field"><Search size={17} /><input aria-label={tr("Search agreements", "समझौते खोजें")} value={search} onChange={event => setSearch(event.target.value)} placeholder={tr("Search your agreements", "समझौते खोजें")} /></label></div>
              {filtered.length === 0 ? <div className="inline-empty">{tr("No matching agreements. Try another search or filter.", "कोई समझौता नहीं मिला। दूसरी खोज या फ़िल्टर आज़माएं।")}</div> : filtered.map(agreement => <button className="agreement-row" key={agreement.id} onClick={() => setSelected(agreement)}>
                <span className={`tile-icon ${agreement.mode === "vagree" ? "navy" : ""}`}>{page === "chats" ? <Headphones size={23} /> : <FileText size={23} />}</span><div className="row-copy"><b>{agreement.title}</b><small>{page === "chats" ? agreement.transcript.slice(0, 100) || tr("No written transcript", "लिखित ट्रांसक्रिप्ट नहीं") : agreement.parties.join(" & ")}</small><span>{agreement.mode === "routine" ? "Routine" : "V-Agree"} · {new Date(agreement.updatedAt).toLocaleDateString(lang === "en" ? "en-IN" : "hi-IN")}</span></div><div className="row-status"><span className={`badge ${agreement.status === "reviewed" ? "green" : ""}`}>{agreement.status === "reviewed" ? tr("Reviewed by you", "आपने समीक्षा की") : tr("Draft", "ड्राफ्ट")}</span><small>{agreement.items.filter(item => item.done).length}/{agreement.items.length} {tr("completed", "पूरे")}</small></div><ChevronRight size={19} />
              </button>)}
            </section>}
            {page === "home" && <div className="bottom-grid"><section className="quiet-card"><span className="tile-icon"><LockKeyhole size={23} /></span><div><h3>{user ? tr("Private by design", "शुरू से निजी") : tr("Your browser. Your workspace.", "आपका ब्राउज़र। आपका कार्यस्थल।")}</h3><p>{user ? tr("Your account records are protected by owner-only access. Guest drafts stay separate.", "आपके खाते के रिकॉर्ड केवल आपके लिए हैं। अतिथि ड्राफ्ट अलग रहते हैं।") : tr("No login needed to start. On a shared device, anyone using this browser can see guest records. Export important drafts before clearing browser data.", "शुरू करने के लिए लॉगिन नहीं चाहिए। साझा डिवाइस पर इस ब्राउज़र का उपयोग करने वाला कोई भी अतिथि रिकॉर्ड देख सकता है। ब्राउज़र डेटा हटाने से पहले ज़रूरी ड्राफ्ट डाउनलोड करें।")}</p></div></section>
              {!user && <section className="quiet-card account-promo"><span className="tile-icon navy"><Cloud size={23} /></span><div><h3>{tr("Keep it with you, everywhere.", "हर जगह साथ रखें।")}</h3><p>{tr("Create a private account to save new agreements across devices. Guest drafts are never moved automatically.", "डिवाइसों के बीच नए समझौते सहेजने के लिए निजी खाता बनाएं। अतिथि ड्राफ्ट अपने आप नहीं भेजे जाते।")}</p><button className="text-button" onClick={() => onAuth("signup")}>{tr("Create an account", "खाता बनाएं")}<ArrowRight size={16} /></button></div></section>}
            </div>}
          </>}
          {page === "settings" && <section className="settings-page"><div className="page-heading"><div><p className="eyebrow">{tr("YOU'RE IN CONTROL", "नियंत्रण आपके हाथ")}</p><h1>{tr("Storage & account", "स्टोरेज और खाता")}</h1></div></div><div className="panel stack"><h2>{user ? tr("Your private account", "आपका निजी खाता") : tr("Browser-only workspace", "केवल ब्राउज़र कार्यस्थल")}</h2><p>{user ? user.email : tr("Drafts and audio are stored in IndexedDB on this browser, not on a server. Clearing site data or private-browsing storage removes them. Other people using this browser can access them.", "ड्राफ्ट और ऑडियो इस ब्राउज़र के IndexedDB में हैं, सर्वर पर नहीं। साइट डेटा या निजी ब्राउज़िंग स्टोरेज हटाने पर वे मिट जाते हैं। इस ब्राउज़र का उपयोग करने वाले अन्य लोग उन्हें देख सकते हैं।")}</p><p className="muted">{tr("Guest and account workspaces are separate. Signing in never uploads guest drafts; signing out never copies account records into guest storage.", "अतिथि और खाते के कार्यस्थल अलग हैं। साइन इन पर अतिथि ड्राफ्ट अपलोड नहीं होते; साइन आउट पर खाते के रिकॉर्ड अतिथि स्टोरेज में नहीं आते।")}</p><div className="button-row">{user ? <button className="secondary" disabled={logoutBusy} onClick={onSignOut}><LogOut size={17} />{tr("Sign out on this device", "इस डिवाइस से साइन आउट")}</button> : <><button className="primary" onClick={() => onAuth("signup")}>{tr("Create account", "खाता बनाएं")}<ArrowRight size={17} /></button><button className="secondary" disabled={loading || !agreements.length} onClick={() => setClear(true)}>{tr("Clear guest data", "अतिथि डेटा हटाएं")}</button></>}</div></div>
            <div className="notice warning"><Info size={19} /><p>{tr("Available now: personal drafts, consent-based recording, checklists, exports and private account storage after setup. AI transcription, email invitations and verified e-signatures are not connected. No action in this app claims that another person has confirmed or signed.", "अभी उपलब्ध: व्यक्तिगत ड्राफ्ट, अनुमति से रिकॉर्डिंग, चेकलिस्ट, डाउनलोड और सेटअप के बाद निजी खाता स्टोरेज। AI ट्रांसक्रिप्शन, ईमेल निमंत्रण और सत्यापित ई-साइन उपलब्ध नहीं हैं। ऐप दूसरे व्यक्ति की पुष्टि या हस्ताक्षर का दावा नहीं करता।")}</p></div>
          </section>}
        </>}
        <footer className="workspace-footer"><span>Vachan · {tr("A promise you keep.", "एक वचन जो आप निभाते हैं।")}</span><span><LockKeyhole size={13} />{user ? tr("Private account", "निजी खाता") : tr("No uploads in guest mode", "अतिथि मोड में अपलोड नहीं")}</span></footer>
      </main>
    </div>
    {creating && <CreateAgreement onClose={() => setCreating(false)} onSave={create} isGuest={!user} tr={tr} />}
    {clear && <Modal title={tr("Clear all guest data?", "सभी अतिथि डेटा हटाएं?")} onClose={() => { if (!clearing) setClear(false); }}><p>{tr("All guest agreements and audio in this browser will be permanently deleted. Your account data is not affected. Export anything you need first.", "इस ब्राउज़र के सभी अतिथि समझौते और ऑडियो हमेशा के लिए हट जाएंगे। खाते का डेटा नहीं बदलेगा। पहले ज़रूरी रिकॉर्ड डाउनलोड करें।")}</p><div className="button-row"><button className="secondary" disabled={clearing} onClick={() => setClear(false)}>{tr("Cancel", "रद्द करें")}</button><button className="danger-button" disabled={clearing} onClick={clearGuest}>{tr("Delete guest data", "अतिथि डेटा हटाएं")}</button></div></Modal>}
  </div>;
}

createRoot(document.getElementById("root")).render(<App />);
