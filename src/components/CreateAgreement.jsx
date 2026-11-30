import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ClipboardList, FileSignature, LockKeyhole } from "lucide-react";
import { createAgreement, readableError } from "../lib/agreement.js";
import Modal from "./Modal.jsx";
import Recorder from "./Recorder.jsx";

export default function CreateAgreement({ onClose, onSave, isGuest, tr }) {
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState("routine");
  const [title, setTitle] = useState("");
  const [parties, setParties] = useState(["", ""]);
  const [consent, setConsent] = useState([false, false]);
  const [consentAt, setConsentAt] = useState(null);
  const [transcript, setTranscript] = useState("");
  const [terms, setTerms] = useState("");
  const [audio, setAudio] = useState(null);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [error, setError] = useState("");
  const dirty = Boolean(title || parties.some(Boolean) || transcript || terms || audio);
  useEffect(() => {
    const warn = event => { if (dirty || recording) { event.preventDefault(); event.returnValue = ""; } };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty, recording]);

  function close() {
    if (saving) return;
    if (dirty || recording) setDiscard(true); else onClose();
  }
  async function save(event) {
    event.preventDefault();
    setError("");
    if (!terms.trim() && !transcript.trim() && !audio) {
      setError(tr("Add a conversation, a recording, or at least one checklist point.", "बातचीत, रिकॉर्डिंग या कम से कम एक चेकलिस्ट बिंदु जोड़ें।")); return;
    }
    setSaving(true);
    try {
      const agreement = createAgreement({ title, mode, parties, transcript, terms, consentAt, hasAudio: Boolean(audio) });
      await onSave(agreement, audio);
    } catch (error) { setError(readableError(error)); setSaving(false); }
  }

  return <Modal title={tr("New agreement", "नया समझौता")} onClose={close} wide>
    {discard && <div className="stack"><h3>{tr("Discard this unsaved draft?", "यह बिना सहेजा ड्राफ्ट हटाएं?")}</h3>
      <p>{tr("Your unsaved text and recording will be lost. Nothing has been uploaded.", "बिना सहेजा टेक्स्ट और रिकॉर्डिंग खो जाएंगे। कुछ भी अपलोड नहीं हुआ है।")}</p>
      <div className="button-row"><button className="secondary" onClick={() => setDiscard(false)}>{tr("Keep editing", "संपादन जारी रखें")}</button><button className="danger-button" onClick={onClose}>{tr("Discard draft", "ड्राफ्ट हटाएं")}</button></div>
    </div>}
    <div hidden={discard}>
      <ol className="steps" aria-label={tr("Creation steps", "चरण")}>
        {[tr("Choose mode", "मोड चुनें"), tr("Introduce", "परिचय"), tr("Capture & review", "बातचीत और समीक्षा")].map((label, index) =>
          <li key={label} className={index === step ? "current" : index < step ? "complete" : ""} aria-current={index === step ? "step" : undefined}><span>{index < step ? <Check size={14} /> : index + 1}</span>{label}</li>)}
      </ol>
      {step === 0 && <div className="stack">
        <p className="muted">{tr("Choose once. Both start with a clear checklist of what you discussed.", "एक बार चुनें। दोनों में बातचीत की स्पष्ट चेकलिस्ट बनती है।")}</p>
        <button className="mode-card" onClick={() => { setMode("routine"); setStep(1); }}><span className="tile-icon"><ClipboardList size={24} /></span><span><b>Routine</b><small>{tr("An everyday checklist", "रोज़मर्रा की चेकलिस्ट")}</small><p>{tr("Keep track of work, payments and promises. Simple and practical.", "काम, भुगतान और वादों का रिकॉर्ड रखें। आसान और उपयोगी।")}</p></span><ArrowRight size={19} /></button>
        <button className="mode-card" onClick={() => { setMode("vagree"); setStep(1); }}><span className="tile-icon navy"><FileSignature size={24} /></span><span><b>V-Agree <em>{tr("Draft", "ड्राफ्ट")}</em></b><small>{tr("A formal agreement draft", "औपचारिक समझौते का ड्राफ्ट")}</small><p>{tr("Prepare important terms. Verified e-signing is not connected yet.", "महत्वपूर्ण शर्तें तैयार करें। सत्यापित ई-साइन अभी उपलब्ध नहीं है।")}</p></span><ArrowRight size={19} /></button>
        <p className="small-note"><LockKeyhole size={15} />{isGuest ? tr("Your draft stays in this browser. No account required.", "ड्राफ्ट इसी ब्राउज़र में रहेगा। खाता ज़रूरी नहीं।") : tr("Saved only to your private account when you choose Save.", "सहेजने पर केवल आपके निजी खाते में जाएगा।")}</p>
      </div>}
      {step === 1 && <form className="stack" onSubmit={event => { event.preventDefault(); setStep(2); }}>
        <span className="badge">{mode === "routine" ? "Routine" : "V-Agree"}</span>
        <label>{tr("Give this agreement a title", "समझौते का शीर्षक")}<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={160} placeholder={tr("What are you agreeing on?", "आप किस बात पर सहमत हैं?")} autoFocus /></label>
        <div className="field-grid">{parties.map((person, index) => <label key={index}>{index === 0 ? tr("Your name", "आपका नाम") : tr("Other person's name", "दूसरे व्यक्ति का नाम")}<input required maxLength={100} value={person} onChange={event => {
          setParties(previous => previous.map((name, i) => i === index ? event.target.value : name));
          setConsent([false, false]); setConsentAt(null);
        }} /></label>)}</div>
        <p className="muted">{tr("Names identify the participants in your notes; they do not verify anyone's identity.", "नाम आपके नोट्स में प्रतिभागियों को पहचानते हैं; वे पहचान का सत्यापन नहीं हैं।")}</p>
        <div className="button-row"><button type="button" className="secondary" onClick={() => setStep(0)}><ArrowLeft size={17} />{tr("Back", "वापस")}</button><button className="primary">{tr("Continue", "आगे बढ़ें")}<ArrowRight size={17} /></button></div>
      </form>}
      {step === 2 && <form className="stack" onSubmit={save}>
        <div className="notice"><LockKeyhole size={18} /><p>{isGuest ? tr("Browser-only: audio and text never leave this device. Automatic transcription is off; enter the terms you actually agreed on below.", "केवल ब्राउज़र: ऑडियो और टेक्स्ट इस डिवाइस से बाहर नहीं जाएंगे। स्वचालित ट्रांसक्रिप्शन बंद है; सहमत शर्तें नीचे लिखें।") : tr("Audio stays on this device until you save it to your private account. Automatic transcription is not configured; type the agreed terms below.", "ऑडियो निजी खाते में सहेजने तक इसी डिवाइस पर रहेगा। स्वचालित ट्रांसक्रिप्शन सेट नहीं है; सहमत शर्तें नीचे लिखें।")}</p></div>
        <fieldset disabled={recording || Boolean(audio) || saving}><legend>{tr("Permission to record", "रिकॉर्डिंग की अनुमति")}</legend>
          {parties.map((person, index) => <label className="checkbox-label" key={index}><input type="checkbox" checked={consent[index]} onChange={event => {
            const next = consent.map((value, i) => i === index ? event.target.checked : value);
            setConsent(next); setConsentAt(next.every(Boolean) ? new Date().toISOString() : null);
          }} /><span>{tr(`I am ${person.trim()} and I agree to this conversation being recorded.`, `मैं ${person.trim()} हूँ और इस बातचीत की रिकॉर्डिंग के लिए सहमत हूँ।`)}</span></label>)}
        </fieldset>
        <Recorder consent={consent.every(Boolean)} blob={audio} onChange={setAudio} onBusy={setRecording} tr={tr} />
        <label>{tr("Conversation notes / transcript", "बातचीत के नोट्स / ट्रांसक्रिप्ट")}<textarea rows={4} maxLength={60000} value={transcript} onChange={event => setTranscript(event.target.value)} placeholder={tr("Type or paste what was said. Hindi and English can be mixed.", "जो कहा गया उसे लिखें या पेस्ट करें। हिंदी और अंग्रेज़ी मिला सकते हैं।")} /></label>
        <label>{tr("Checklist points", "चेकलिस्ट बिंदु")}<textarea rows={5} maxLength={60000} value={terms} onChange={event => setTerms(event.target.value)} placeholder={tr("One agreed point per line. Include amounts, dates and who is responsible.", "हर पंक्ति में एक सहमत बिंदु। राशि, तारीख और ज़िम्मेदारी लिखें।")} /><small>{tr("Only your words become checklist items. Nothing is invented or automatically confirmed.", "केवल आपके शब्द चेकलिस्ट बनेंगे। कुछ भी गढ़ा या अपने आप पुष्ट नहीं होगा।")}</small></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="button-row"><button className="secondary" type="button" disabled={recording || saving || Boolean(audio)} onClick={() => setStep(1)}><ArrowLeft size={17} />{tr("Back", "वापस")}</button><button className="primary" disabled={recording || saving}>{saving ? tr("Saving…", "सहेज रहे हैं…") : tr("Save draft", "ड्राफ्ट सहेजें")}<ArrowRight size={17} /></button></div>
      </form>}
    </div>
  </Modal>;
}
