import { useEffect, useState, type ReactNode } from "react";
import type { Lang } from "./i18n";
import { CubeCoach } from "./ui/CubeCoach";
import { CubeLesson } from "./ui/CubeLesson";
import { Dashboard, type Skill } from "./ui/Dashboard";
import { MonitorIcon, MoonIcon, SunIcon } from "./ui/icons";

type Theme = "light" | "dark" | "system";

const THEME_KEY = "skul.theme";
const VOICE_KEY = "skul.voice";

const THEMES: [Theme, string, ReactNode][] = [
  ["light", "Light", <SunIcon />],
  ["dark", "Dark", <MoonIcon />],
  ["system", "System", <MonitorIcon />],
];

export function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  });
  // the screen is in English; this only picks the language the tutor speaks and listens in
  const [voice, setVoice] = useState<Lang>(() => (localStorage.getItem(VOICE_KEY) === "hi" ? "hi" : "en"));
  const [skill, setSkill] = useState<Skill | null>(null);
  const [drawings, setDrawings] = useState(false); // the cube lesson without a camera

  useEffect(() => {
    localStorage.setItem(THEME_KEY, theme);
    document.documentElement.dataset.theme = theme; // styles.css picks the colours from this
  }, [theme]);
  useEffect(() => {
    localStorage.setItem(VOICE_KEY, voice);
  }, [voice]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <b>skul</b>
        </div>
        <div className="seg" role="group" aria-label="Theme">
          {THEMES.map(([id, label, icon]) => (
            <button key={id} className={theme === id ? "selected" : ""} aria-pressed={theme === id} onClick={() => setTheme(id)}>
              {icon} {label}
            </button>
          ))}
        </div>
      </header>
      {skill === "cube" && drawings ? (
        <CubeLesson voice={voice} onVoice={setVoice} onExit={() => (setSkill(null), setDrawings(false))} />
      ) : skill === "cube" ? (
        <CubeCoach voice={voice} onVoice={setVoice} onExit={() => setSkill(null)} onDrawings={() => setDrawings(true)} />
      ) : (
        <Dashboard lang="en" onPick={setSkill} />
      )}
    </div>
  );
}
