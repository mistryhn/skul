import { describe, expect, it } from "vitest";
import { LESSON_SCHEME, solvedState } from "./cube/model";
import { moveSay } from "./i18n";

const S = solvedState(LESSON_SCHEME);

describe("plain-language moves", () => {
  it("names the side by its colour", () => {
    expect(moveSay("R", S).en).toBe("Turn the orange side up.");
    expect(moveSay("R'", S).en).toBe("Turn the orange side down.");
    expect(moveSay("L", S).en).toBe("Turn the red side down.");
    expect(moveSay("U'", S).en).toBe("Turn the yellow top to the right.");
    expect(moveSay("D2", S).en).toBe("Turn the white bottom twice (either way).");
    expect(moveSay("F", S).en).toBe("Turn the green front clockwise.");
    expect(moveSay("y'", S).en).toBe("Turn the whole cube to the right.");
  });
  it("uses the feminine colour words in Hindi", () => {
    expect(moveSay("R", S).hi).toBe("नारंगी साइड को ऊपर घुमाइए।");
    expect(moveSay("U", S).hi).toBe("ऊपर की पीली परत को बाईं ओर घुमाइए।");
    expect(moveSay("F", S).hi).toBe("सामने की हरी साइड को घड़ी की दिशा में घुमाइए।");
  });
});
