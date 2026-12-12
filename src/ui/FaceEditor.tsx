import { useState } from "react";
import { COLORS, COLOR_NAMES, applyAlg, faceIndex, type Color, type Face } from "../cube/model";
import { COLOR_TEXT, UI, type Lang, type Text } from "../i18n";
import { DISPLAY } from "../vision/color";

const NET: (Face | null)[][] = [
  [null, "U", null, null],
  ["L", "F", "R", "B"],
  [null, "D", null, null],
];

const FACE_LABEL: Record<Face, Text> = { U: UI.top, D: UI.bottom, F: UI.front, B: UI.backFace, L: UI.left, R: UI.right };

export function FaceGrid({ colors, wrong = [], onPick, label }: { colors: Color[]; wrong?: number[]; onPick?: (i: number) => void; label?: string }) {
  return (
    <div className="face" title={label}>
      {colors.map((c, i) => (
        <button
          key={i}
          className={`sticker ${wrong.includes(i) ? "wrong" : ""}`}
          style={{ background: DISPLAY[c] }}
          onClick={onPick ? () => onPick(i) : undefined}
          disabled={!onPick}
          aria-label={`${label ?? ""} sticker ${i + 1}: ${COLOR_NAMES[c]}`}
        />
      ))}
    </div>
  );
}

export function CubeNet({ state, lang, onPick }: { state: Color[]; lang: Lang; onPick?: (index: number) => void }) {
  return (
    <div className="net">
      {NET.flat().map((face, k) =>
        face ? (
          <div key={k} className="net-cell">
            <small>{FACE_LABEL[face][lang]}</small>
            <FaceGrid
              label={FACE_LABEL[face].en}
              colors={state.slice(faceIndex(face) * 9, faceIndex(face) * 9 + 9)}
              onPick={onPick ? (i) => onPick(faceIndex(face) * 9 + i) : undefined}
            />
          </div>
        ) : (
          <div key={k} />
        ),
      )}
    </div>
  );
}

/** Paint stickers by hand, or type moves to get there. */
export function FaceEditor({ value, lang, onChange }: { value: Color[]; lang: Lang; onChange: (s: Color[]) => void }) {
  const [brush, setBrush] = useState<Color>("W");
  const [moves, setMoves] = useState("");
  const [moveError, setMoveError] = useState<string | null>(null);

  const paint = (i: number) => {
    const next = value.slice();
    next[i] = brush;
    onChange(next);
  };

  const applyMoves = () => {
    try {
      onChange(applyAlg(value, moves));
      setMoveError(null);
      setMoves("");
    } catch (e) {
      setMoveError((e as Error).message);
    }
  };

  return (
    <div className="editor">
      <div className="palette">
        {COLORS.map((c) => (
          <button
            key={c}
            className={`swatch ${brush === c ? "selected" : ""}`}
            style={{ background: DISPLAY[c] }}
            onClick={() => setBrush(c)}
            aria-label={`Paint ${COLOR_NAMES[c]}`}
            title={COLOR_TEXT[c][lang]}
          />
        ))}
        <span className="muted">{UI.pickColour[lang]}</span>
      </div>
      <CubeNet state={value} lang={lang} onPick={paint} />
      <div className="row">
        <input
          value={moves}
          onChange={(e) => setMoves(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && applyMoves()}
          placeholder={UI.movesPlaceholder[lang]}
          aria-label="Moves to apply"
        />
        <button onClick={applyMoves} disabled={!moves.trim()}>
          {UI.applyMoves[lang]}
        </button>
      </div>
      {moveError && <p className="error">{moveError}</p>}
      <p className="muted small">{UI.editorHelp[lang]}</p>
    </div>
  );
}
