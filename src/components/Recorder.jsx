import { useEffect, useRef, useState } from "react";
import { Mic, Square, RotateCcw } from "lucide-react";
import { readableError } from "../lib/agreement.js";

export const MAX_RECORDING_MS = 15 * 60 * 1000;

export function AudioPlayer({ blob }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) return;
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  return blob && url ? <audio controls src={url} aria-label="Your recorded conversation" /> : null;
}

export default function Recorder({ consent, blob, onChange, onBusy, tr }) {
  const [state, setState] = useState("idle");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const recorder = useRef(null);
  const stream = useRef(null);
  const mounted = useRef(true);
  const limitTimer = useRef(null);
  const tickTimer = useRef(null);
  const busyRef = useRef(false);
  const change = useRef(onChange);
  change.current = onChange;
  const notifyBusy = useRef(onBusy);
  notifyBusy.current = onBusy;

  function release() {
    clearTimeout(limitTimer.current);
    clearInterval(tickTimer.current);
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  }

  useEffect(() => () => {
    mounted.current = false;
    if (recorder.current?.state === "recording") recorder.current.stop();
    release();
  }, []);

  function stop() {
    if (recorder.current?.state === "recording") {
      setState("stopping");
      recorder.current.stop();
      release();
    }
  }

  async function start() {
    if (busyRef.current) return;
    if (!consent) { setError(tr("Both people must consent before recording.", "रिकॉर्डिंग से पहले दोनों लोगों की अनुमति ज़रूरी है।")); return; }
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) {
      setError(tr("Recording is not supported here. Use HTTPS in a supported browser, or type your agreement below.", "यहाँ रिकॉर्डिंग उपलब्ध नहीं है। HTTPS और समर्थित ब्राउज़र इस्तेमाल करें, या नीचे टाइप करें।")); return;
    }
    setError(""); setState("requesting"); busyRef.current = true; notifyBusy.current(true);
    try {
      const source = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true }, video: false,
      });
      if (!mounted.current) { source.getTracks().forEach(track => track.stop()); return; }
      stream.current = source;
      const media = new MediaRecorder(source, { audioBitsPerSecond: 64000 });
      recorder.current = media;
      const chunks = [];
      let failed = false;
      media.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      media.onerror = () => {
        failed = true;
        if (mounted.current) {
          setError(tr("Recording failed. Please record again or type the terms instead.", "रिकॉर्डिंग विफल। फिर कोशिश करें या शर्तें टाइप करें।"));
          setState("idle"); busyRef.current = false; notifyBusy.current(false);
        }
        release();
      };
      media.onstop = () => {
        release();
        if (!mounted.current) return;
        busyRef.current = false; notifyBusy.current(false); setState("idle");
        if (failed) return;
        const audio = new Blob(chunks, { type: media.mimeType });
        if (!audio.size) { setError(tr("No audio was captured. Try again or type instead.", "ऑडियो रिकॉर्ड नहीं हुआ। फिर कोशिश करें या टाइप करें।")); return; }
        if (audio.size > 50 * 1024 * 1024) { setError(tr("The recording exceeds 50 MB. Please record a shorter conversation.", "रिकॉर्डिंग 50 MB से बड़ी है। छोटी बातचीत रिकॉर्ड करें।")); return; }
        change.current(audio);
      };
      media.start(1000);
      setElapsed(0); setState("recording");
      const started = Date.now();
      tickTimer.current = setInterval(() => setElapsed(Math.min(900, Math.floor((Date.now() - started) / 1000))), 250);
      limitTimer.current = setTimeout(stop, MAX_RECORDING_MS);
    } catch (error) {
      release(); busyRef.current = false;
      if (mounted.current) {
        notifyBusy.current(false); setState("idle");
        setError(`${tr("Microphone unavailable. Check your browser permissions or type instead.", "माइक्रोफ़ोन उपलब्ध नहीं है। अनुमति जाँचें या टाइप करें।")} ${readableError(error)}`);
      }
    }
  }

  return <section className={`recorder ${state === "recording" ? "is-recording" : ""}`}>
    <div className="recorder-heading"><span className="mic-icon"><Mic size={25} /></span><div>
      <h3>{state === "recording" ? tr("Listening to your conversation", "आपकी बातचीत रिकॉर्ड हो रही है") : tr("Keep the original conversation", "मूल बातचीत सहेजें")}</h3>
      <p>{tr("Optional audio · 15-minute limit · Consent first", "वैकल्पिक ऑडियो · अधिकतम 15 मिनट · पहले अनुमति")}</p>
    </div></div>
    {state === "recording" && <p className="recording-time" role="timer">{String(Math.floor(elapsed / 60)).padStart(2, "0")}:{String(elapsed % 60).padStart(2, "0")}</p>}
    {blob && state === "idle" && <AudioPlayer blob={blob} />}
    <button type="button" className={state === "recording" ? "danger-button" : "secondary"}
      disabled={!consent || state === "requesting" || state === "stopping"}
      onClick={state === "recording" ? stop : start}>
      {state === "recording" ? <Square size={17} /> : blob ? <RotateCcw size={17} /> : <Mic size={17} />}
      {state === "requesting" ? tr("Waiting for microphone…", "माइक्रोफ़ोन की प्रतीक्षा…") : state === "stopping" ? tr("Finishing recording…", "रिकॉर्डिंग पूरी हो रही है…") : state === "recording" ? tr("Stop recording", "रिकॉर्डिंग रोकें") : blob ? tr("Record again", "फिर रिकॉर्ड करें") : tr("Start recording", "रिकॉर्डिंग शुरू करें")}
    </button>
    {!consent && <small>{tr("Both consent boxes must be checked to enable the microphone.", "माइक्रोफ़ोन के लिए दोनों अनुमति बॉक्स चुनें।")}</small>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
