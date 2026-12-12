// Talking to the tutor. The browser's own speech recognition (Chrome / Edge)
// turns what you say into text; we match a few command words in English or
// Hindi. No API key, but the browser sends the audio to Google / Microsoft,
// so it needs internet.

import { useEffect, useRef, useState } from "react";
import type { Lang } from "../i18n";

export type VoiceCommand = "stop" | "help" | "repeat" | "explain" | "back" | "next" | "done" | "capture" | "start" | "yes" | "no";

// Checked in this order: the first match wins ("समझ नहीं आया" is help, not "no").
const PATTERNS: [VoiceCommand, RegExp][] = [
  ["stop", /\b(stop|quiet|silence|shut up)\b|रुको|रुकिए|चुप|स्टॉप/],
  ["help", /\b(help|stuck|confused|lost|(don'?t|didn'?t|do not) (get|understand))\b|मदद|हेल्प|समझ नहीं|समझ में नहीं|फंस|फँस|अटक/],
  ["repeat", /\b(repeat|again|pardon|say that)\b|फिर से|फिरसे|दोबारा|दुबारा|रिपीट/],
  ["explain", /\b(explain|mean|meaning|which way|what is this|what's this|how do i)\b|मतलब|समझाओ|समझाइए|समझाइये|एक्सप्लेन/],
  ["back", /\b(back|previous|undo)\b|पीछे|पिछला|पिछली|वापस|बैक/],
  ["next", /\b(next|continue|go on|forward)\b|अगला|अगली|आगे|नेक्स्ट/],
  ["done", /\b(done|did it|finished|i did|completed)\b|हो गया|हो गई|कर लिया|कर दिया|डन/],
  ["capture", /\b(capture|take it|snap|photo|scan)\b|कैप्चर|फोटो|फ़ोटो|स्कैन/],
  ["start", /\b(start|begin|let'?s go|ready)\b|शुरू|स्टार्ट|चलो|चलिए|तैयार/],
  ["yes", /\b(yes|yeah|yep|yup|matches|same|correct)\b|हाँ|हां|मिलता|सही/],
  ["no", /\b(no|nope|different|wrong)\b|नहीं|नही|अलग|ग़लत|गलत/],
];

export function parseCommand(heard: string): VoiceCommand | null {
  const s = heard.toLowerCase();
  return PATTERNS.find(([, re]) => re.test(s))?.[0] ?? null;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[.,!?।'"“”‘’:;()]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * The microphone also hears the tutor's own voice. A phrase of several words
 * that mostly repeats what the tutor just said is its echo, not the learner.
 */
export function isEcho(heard: string, said: string): boolean {
  const h = words(heard);
  if (h.length < 3) return false;
  const s = new Set(words(said));
  return h.filter((w) => s.has(w)).length / h.length >= 0.6;
}

export type ListenError = "blocked" | "no-mic" | "network";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

const recognitionCtor = (): RecognitionCtor | undefined =>
  (window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition;

/** Keeps listening while `on`, calling onPhrase with each finished phrase. */
export function useListener(lang: Lang, onPhrase: (heard: string) => void) {
  const supported = typeof window !== "undefined" && !!recognitionCtor();
  const [on, setOn] = useState(false);
  const [error, setError] = useState<ListenError | null>(null);
  const cb = useRef(onPhrase);
  cb.current = onPhrase;

  useEffect(() => {
    const Ctor = recognitionCtor();
    if (!on || !Ctor) return;
    setError(null);
    const rec = new Ctor();
    rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
    rec.continuous = true;
    rec.interimResults = false;
    let alive = true;
    let timer = 0;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal && r[0].transcript.trim()) cb.current(r[0].transcript.trim());
      }
    };
    rec.onerror = (e) => {
      const stopWith = (err: ListenError) => {
        alive = false;
        setError(err);
        setOn(false);
      };
      if (e.error === "not-allowed" || e.error === "service-not-allowed") stopWith("blocked");
      else if (e.error === "audio-capture") stopWith("no-mic");
      else if (e.error === "network") stopWith("network");
      // "no-speech" and "aborted" are normal: we just start again
    };
    // the browser stops listening after a while; keep it going while the mic is on
    rec.onend = () => {
      if (alive) timer = window.setTimeout(() => alive && rec.start(), 250);
    };
    rec.start();
    return () => {
      alive = false;
      clearTimeout(timer);
      rec.onend = null;
      rec.abort();
    };
  }, [on, lang]);

  return { supported, on, error, toggle: () => setOn((v) => !v) };
}
