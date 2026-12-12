import { UI, type Lang } from "../i18n";
import { CubeIcon, MoreIcon } from "./icons";

export type Skill = "cube";

/** Pick what to learn. Only the Rubik's cube for now; more skills plug in here later. */
export function Dashboard({ lang, onPick }: { lang: Lang; onPick: (skill: Skill) => void }) {
  return (
    <main className="dashboard">
      <h2>{UI.dashTitle[lang]}</h2>
      <div className="cards">
        <button className="card" onClick={() => onPick("cube")}>
          <span className="card-icon">
            <CubeIcon size={40} />
          </span>
          <h3>{UI.cubeTitle[lang]}</h3>
          <p>{UI.cubeDesc[lang]}</p>
          <span className="card-cta">{UI.start[lang]} →</span>
        </button>
        <div className="card soon">
          <span className="card-icon">
            <MoreIcon size={40} />
          </span>
          <h3>{UI.soonTitle[lang]}</h3>
        </div>
      </div>
    </main>
  );
}
