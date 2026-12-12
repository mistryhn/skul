import { describe, expect, it } from "vitest";
import { isEcho, parseCommand } from "./voice";

describe("voice commands", () => {
  it("understands English commands", () => {
    expect(parseCommand("Next")).toBe("next");
    expect(parseCommand("go back")).toBe("back");
    expect(parseCommand("can you say that again")).toBe("repeat");
    expect(parseCommand("I'm done")).toBe("done");
    expect(parseCommand("what does this mean")).toBe("explain");
    expect(parseCommand("I'm stuck")).toBe("help");
    expect(parseCommand("I don't understand")).toBe("help");
    expect(parseCommand("yes it matches")).toBe("yes");
    expect(parseCommand("no it's different")).toBe("no");
    expect(parseCommand("capture")).toBe("capture");
    expect(parseCommand("let's go")).toBe("start");
    expect(parseCommand("stop")).toBe("stop");
  });

  it("understands Hindi commands", () => {
    expect(parseCommand("अगला")).toBe("next");
    expect(parseCommand("पीछे जाओ")).toBe("back");
    expect(parseCommand("फिर से बोलो")).toBe("repeat");
    expect(parseCommand("हो गया")).toBe("done");
    expect(parseCommand("इसका मतलब क्या है")).toBe("explain");
    expect(parseCommand("समझ नहीं आया")).toBe("help");
    expect(parseCommand("हाँ मिलता है")).toBe("yes");
    expect(parseCommand("नहीं")).toBe("no");
    expect(parseCommand("नेक्स्ट")).toBe("next");
  });

  it("ignores words that only look like commands", () => {
    expect(parseCommand("I know the colours")).toBeNull(); // "know" is not "no"
    expect(parseCommand("hello there")).toBeNull();
  });

  it("spots the tutor's own voice coming back through the mic", () => {
    const said = "Turn only the top (U) to bring the next twisted corner to the front-right-top.";
    expect(isEcho("turn only the top to bring the next twisted corner", said)).toBe(true);
    expect(isEcho("next", said)).toBe(false); // a short command is the learner
    expect(isEcho("what does this mean", said)).toBe(false);
  });
});
