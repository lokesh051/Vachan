import { useEffect, useState } from "react";
import { ArrowLeft, Check, Download, FileText, Mic, Plus, Save, Trash2, Users } from "lucide-react";
import { downloadBlob, readableError, reviseAgreement } from "../lib/agreement.js";
import { AudioPlayer } from "./Recorder.jsx";
import Modal from "./Modal.jsx";

export default function AgreementDetail({ agreement, repository, onSave, onDelete, onBack, tr, isGuest }) {
  const [draft, setDraft] = useState(agreement);
  const [saved, setSaved] = useState(agreement);
  const [tab, setTab] = useState("checklist");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState("");
  const [audio, setAudio] = useState(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useEffect(() => {
    const warn = event => { if (dirty) { event.preventDefault(); event.returnValue = ""; } };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);
  function change(patch) { setDraft(previous => ({ ...previous, ...patch })); setMessage(""); }
  async function save(review = false) {
    setError(""); setMessage(""); setBusy(true);
    try {
      const updated = reviseAgreement(saved, review ? { status: "reviewed" } : draft);
      const persisted = await onSave(updated);
      setSaved(persisted); setDraft(persisted);
      setMessage(tr("Changes saved.", "बदलाव सहेजे गए।"));
    } catch (error) { setError(readableError(error)); }
    finally { setBusy(false); }
  }
  async function loadAudio() {
    setError(""); setBusy(true);
    try { setAudio(await repository.audio(saved.id)); }
    catch (error) { setError(readableError(error)); }
    finally { setBusy(false); }
  }
  async function remove() {
    setError(""); setBusy(true);
    try { await onDelete(saved.id); }
    catch (error) { setConfirm(""); setError(readableError(error)); setBusy(false); }
  }

  return <article className="detail">
    <button className="text-button back-link" onClick={() => dirty ? setConfirm("back") : onBack()} disabled={busy}><ArrowLeft size={17} />{tr("Back to workspace", "कार्यस्थल पर वापस")}</button>
    <div className="page-heading"><div><p className="eyebrow">{draft.mode === "routine" ? "Routine" : "V-Agree"} / {tr("YOUR AGREEMENT", "आपका समझौता")}</p><h1>{saved.title}</h1><p className="muted inline"><Users size={16} />{saved.parties.join(" & ")}</p></div><span className={`badge ${saved.status === "reviewed" ? "green" : ""}`}>{saved.status === "reviewed" ? tr("Reviewed by you", "आपने समीक्षा की") : tr("Draft", "ड्राफ्ट")}</span></div>
    <div className="notice"><FileText size={18} /><p>{tr("This is your personal record, not a two-party confirmation or a signed contract. Email invitations and verified signing are not connected yet.", "यह आपका व्यक्तिगत रिकॉर्ड है, दोनों पक्षों की पुष्टि या हस्ताक्षरित अनुबंध नहीं। ईमेल निमंत्रण और सत्यापित हस्ताक्षर अभी उपलब्ध नहीं हैं।")}</p></div>
    <div className="detail-layout">
      <section className="panel editor-panel">
        <div className="tabs" role="tablist" aria-label={tr("Agreement sections", "समझौते के भाग")}>
          <button id="checklist-tab" role="tab" aria-selected={tab === "checklist"} aria-controls="agreement-content" className={tab === "checklist" ? "active" : ""} onClick={() => setTab("checklist")}>{tr("Checklist", "चेकलिस्ट")} <span>{draft.items.length}</span></button>
          <button id="conversation-tab" role="tab" aria-selected={tab === "conversation"} aria-controls="agreement-content" className={tab === "conversation" ? "active" : ""} onClick={() => setTab("conversation")}>{tr("Conversation", "बातचीत")}</button>
        </div>
        <div id="agreement-content" role="tabpanel" aria-labelledby={`${tab}-tab`} className="stack editor-body">
          <label>{tr("Agreement title", "समझौते का शीर्षक")}<input maxLength={160} value={draft.title} onChange={event => change({ title: event.target.value })} disabled={busy} /></label>
          {tab === "checklist" ? <>
            <p className="small-note">{tr("Edit what was agreed. Changing terms returns a reviewed record to draft.", "सहमत शर्तें संपादित करें। शर्तें बदलने पर समीक्षा किया रिकॉर्ड फिर ड्राफ्ट होगा।")}</p>
            {draft.items.length === 0 && <div className="inline-empty"><p>{tr("No checklist points yet.", "अभी कोई चेकलिस्ट बिंदु नहीं।")}</p><small>{tr("Add only what you actually agreed on.", "केवल वास्तव में सहमत बात जोड़ें।")}</small></div>}
            {draft.items.map((item, index) => <div className="check-item" key={item.id}>
              <label className="check-control"><input type="checkbox" aria-label={`${tr("Complete point", "बिंदु पूरा करें")} ${index + 1}`} checked={item.done} disabled={busy} onChange={event => change({ items: draft.items.map(current => current.id === item.id ? { ...current, done: event.target.checked } : current) })} /><span><Check size={15} /></span></label>
              <textarea aria-label={`${tr("Point", "बिंदु")} ${index + 1}`} value={item.text} maxLength={4000} rows={2} disabled={busy} onChange={event => change({ items: draft.items.map(current => current.id === item.id ? { ...current, text: event.target.value } : current) })} />
              <button className="icon-button" aria-label={`${tr("Delete point", "बिंदु हटाएं")} ${index + 1}`} disabled={busy} onClick={() => change({ items: draft.items.filter(current => current.id !== item.id) })}><Trash2 size={17} /></button>
            </div>)}
            <button className="secondary add-point" disabled={busy || draft.items.length >= 100} onClick={() => change({ items: [...draft.items, { id: crypto.randomUUID(), text: "", done: false }] })}><Plus size={18} />{tr("Add a point", "बिंदु जोड़ें")}</button>
          </> : <>
            <label>{tr("Conversation notes / transcript", "बातचीत के नोट्स / ट्रांसक्रिप्ट")}<textarea rows={10} maxLength={60000} value={draft.transcript} onChange={event => change({ transcript: event.target.value })} disabled={busy} /></label>
            {saved.hasAudio ? <div className="audio-section"><h3>{tr("Original recording", "मूल रिकॉर्डिंग")}</h3>{audio ? <><AudioPlayer blob={audio} /><button className="secondary" onClick={() => downloadBlob(audio, `vachan-${saved.id}.${audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm"}`)}><Download size={17} />{tr("Download audio", "ऑडियो डाउनलोड करें")}</button></> : <button className="secondary" disabled={busy} onClick={loadAudio}><Mic size={17} />{tr("Load recording", "रिकॉर्डिंग खोलें")}</button>}</div> : <p className="small-note">{tr("No audio was attached to this agreement.", "इस समझौते में कोई ऑडियो नहीं है।")}</p>}
          </>}
          {error && <p className="error" role="alert">{error}</p>}
          {message && <p className="success" role="status">{message}</p>}
          <div className="editor-footer"><span className="small-note">{dirty ? tr("Unsaved changes", "बदलाव सहेजे नहीं गए") : isGuest ? tr("Saved in this browser", "इस ब्राउज़र में सहेजा गया") : tr("Saved to your account", "आपके खाते में सहेजा गया")}</span><button className="primary" disabled={busy || !dirty} onClick={() => save()}><Save size={17} />{busy ? tr("Saving…", "सहेज रहे हैं…") : tr("Save changes", "बदलाव सहेजें")}</button></div>
        </div>
      </section>
      <aside className="detail-aside">
        <section className="panel stack"><h3>{tr("Your record", "आपका रिकॉर्ड")}</h3>
          <dl><div><dt>{tr("Created", "बनाया गया")}</dt><dd>{new Date(saved.createdAt).toLocaleDateString()}</dd></div><div><dt>{tr("Progress", "प्रगति")}</dt><dd>{draft.items.filter(item => item.done).length} / {draft.items.length}</dd></div><div><dt>{tr("Recording consent", "रिकॉर्डिंग अनुमति")}</dt><dd>{saved.consentAt ? tr("Acknowledged in person", "सामने से अनुमति दर्ज") : tr("Not recorded", "दर्ज नहीं")}</dd></div></dl>
          {saved.status === "draft" && <button className="secondary" disabled={busy || dirty || !saved.items.length} onClick={() => save(true)}><Check size={17} />{tr("Mark reviewed by me", "मेरी समीक्षा पूरी")}</button>}
          <button className="secondary" disabled={busy || dirty} onClick={() => downloadBlob(new Blob([JSON.stringify(saved, null, 2)], { type: "application/json" }), `vachan-${saved.id}.json`)}><Download size={17} />{tr("Export my record", "मेरा रिकॉर्ड डाउनलोड करें")}</button>
          <p className="small-note">{tr("Exports contain your notes, not a certified evidence pack. Download audio separately from Conversation.", "डाउनलोड में आपके नोट्स हैं, प्रमाणित साक्ष्य पैक नहीं। ऑडियो बातचीत टैब से डाउनलोड करें।")}</p>
        </section>
        {draft.mode === "vagree" && <div className="notice warning"><p>{tr("V-Agree draft only. Verified signatures, OTP and legal evidence packaging are not enabled. Seek legal advice for formal contracts.", "केवल V-Agree ड्राफ्ट। सत्यापित हस्ताक्षर, OTP और कानूनी साक्ष्य पैक उपलब्ध नहीं। औपचारिक अनुबंध के लिए कानूनी सलाह लें।")}</p></div>}
        <button className="text-button danger-text" onClick={() => setConfirm("delete")} disabled={busy}><Trash2 size={17} />{tr("Delete agreement", "समझौता हटाएं")}</button>
      </aside>
    </div>
    {confirm && <Modal title={confirm === "delete" ? tr("Delete this agreement?", "यह समझौता हटाएं?") : tr("Leave without saving?", "बिना सहेजे वापस जाएं?")} onClose={() => { if (!busy) setConfirm(""); }}>
      <p>{confirm === "delete" ? tr("This removes the agreement and its recording. This cannot be undone.", "समझौता और उसकी रिकॉर्डिंग हट जाएंगे। इसे वापस नहीं ला सकते।") : tr("Your latest changes will be discarded. Your saved agreement stays safe.", "नए बदलाव हट जाएंगे। सहेजा गया समझौता सुरक्षित रहेगा।")}</p>
      <div className="button-row"><button className="secondary" disabled={busy} onClick={() => setConfirm("")}>{tr("Cancel", "रद्द करें")}</button><button className="danger-button" disabled={busy} onClick={confirm === "delete" ? remove : onBack}>{confirm === "delete" ? tr("Delete permanently", "हमेशा के लिए हटाएं") : tr("Discard changes", "बदलाव हटाएं")}</button></div>
    </Modal>}
  </article>;
}
