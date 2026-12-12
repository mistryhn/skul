import { useEffect, useState } from "react";
import { UI, type Lang, type Text } from "../i18n";
import { CubeIcon, MicIcon } from "./icons";
import type { ListenError } from "./voice";

/** Read cube notation the way a tutor would say it: R' -> "R prime". */
export function spoken(text: string, lang: Lang = "en"): string {
  const [prime, two] = lang === "hi" ? [" प्राइम,", " दो बार,"] : [" prime,", " two,"];
  return text
    .replace(/\b([URFDLB])'/g, `$1${prime}`)
    .replace(/\b([URFDLB])2\b/g, `$1${two}`)
    .replace(/\b([URFDLB])\b(?=\s+[URFDLB]['2]?\b)/g, "$1,")
    .replace(/,:/g, ":");
}

function pickVoice(lang: Lang): SpeechSynthesisVoice | null {
  const mine = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
  return mine.find((v) => /natural|online|google|samantha|aria/i.test(v.name)) ?? mine[0] ?? null;
}

let lastSaid = ""; // so the microphone can ignore the tutor's own voice

/** What the tutor said last (in the words it actually spoke). */
export const lastSpoken = () => lastSaid;

export function speak(text: string, lang: Lang) {
  if (!("speechSynthesis" in window)) return;
  const voice = pickVoice(lang);
  if (lang === "hi" && !voice) return; // no Hindi voice on this device: text only
  const synth = window.speechSynthesis;
  synth.cancel();
  const words = spoken(text, lang);
  lastSaid = `${text} ${words}`;
  const u = new SpeechSynthesisUtterance(words);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? "en-US";
  u.rate = 0.95;
  synth.speak(u);
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

/** Voices load late in Chrome, so watch for them. */
function useHasVoice(lang: Lang): boolean {
  const [has, setHas] = useState(true);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return setHas(false);
    const check = () => setHas(pickVoice(lang) !== null);
    check();
    window.speechSynthesis.addEventListener("voiceschanged", check);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", check);
  }, [lang]);
  return has;
}

const LISTEN_ERROR: Record<ListenError, Text> = { blocked: UI.micBlocked, "no-mic": UI.noMic, network: UI.micNetwork };

const VOICES: [Lang, string][] = [
  ["en", "English"],
  ["hi", "हिंदी"],
];

interface Props {
  text: Text; // shown in English, spoken in `voice`
  voice: Lang;
  onVoice: (v: Lang) => void;
  muted: boolean;
  onToggleMute: () => void;
  mic: { supported: boolean; on: boolean; error: ListenError | null; heard: string; toggle: () => void };
}

export function Teacher({ text, voice, onVoice, muted, onToggleMute, mic }: Props) {
  const hasVoice = useHasVoice(voice);
  const lang: Lang = "en"; // labels are always English
  const pick = (v: Lang) => {
    onVoice(v);
    if (!muted) speak(text[v], v); // say the current line in the new voice
  };
  return (
    <div className="teacher">
      <div className="avatar" aria-hidden>
        <CubeIcon size={30} />
      </div>
      <div className="bubble">
        <small className="muted">{UI.tutor[lang]}</small>
        <p>{text[lang]}</p>
        {voice === "hi" && !hasVoice && <p className="muted small">{UI.noHindiVoice[lang]}</p>}
        <div className="row small">
          <button onClick={() => speak(text[voice], voice)} disabled={muted}>
            {UI.sayAgain[lang]}
          </button>
          <button onClick={onToggleMute}>{muted ? UI.unmute[lang] : UI.mute[lang]}</button>
          <div className="seg voice-pick" role="group" aria-label="Voice language">
            <span className="muted">Voice</span>
            {VOICES.map(([id, label]) => (
              <button key={id} className={voice === id ? "selected" : ""} aria-pressed={voice === id} onClick={() => pick(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="mic-row">
          {mic.supported ? (
            <button className={`mic ${mic.on ? "on" : ""}`} onClick={mic.toggle} aria-pressed={mic.on}>
              <MicIcon /> {mic.on ? UI.listening[lang] : UI.talk[lang]}
            </button>
          ) : (
            <span className="muted small">{UI.noVoiceInput[lang]}</span>
          )}
          {mic.error && <p className="error small">{LISTEN_ERROR[mic.error][lang]}</p>}
          {mic.on && mic.heard && (
            <p className="muted small">
              {UI.youSaid[lang]}: “{mic.heard}”
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
