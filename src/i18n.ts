// English and Hindi text. Anything the tutor says is built in both languages at
// once (a Text), so switching language mid-lesson just re-renders the same line.
// Cube notation (R U F'…) stays in Latin letters in both: it's the universal notation.

import { center, type Color, type Face, type State } from "./cube/model";

export type Lang = "en" | "hi";
export type Text = Record<Lang, string>;

export const tx = (en: string, hi: string): Text => ({ en, hi });

/** Glue texts (or language-neutral strings like "R U R'") with spaces, skipping empty parts. */
export function cat(...parts: (Text | string | false | null | undefined)[]): Text {
  const pick = (l: Lang) =>
    parts
      .map((p) => (!p ? "" : typeof p === "string" ? p : p[l]))
      .filter(Boolean)
      .join(" ");
  return { en: pick("en"), hi: pick("hi") };
}

/**
 * Hindi colour words like हरा / नीला / पीला change to हरे / नीले / पीले before के, को, से
 * and in the plural ("नीले सेंटर के ऊपर"). The others (सफ़ेद, लाल, नारंगी) stay the same.
 */
export const oblique = (hi: string) => hi.replace(/ा(?=$|-)/g, "े");

export const COLOR_TEXT: Record<Color, Text> = {
  W: tx("white", "सफ़ेद"),
  Y: tx("yellow", "पीला"),
  G: tx("green", "हरा"),
  B: tx("blue", "नीला"),
  R: tx("red", "लाल"),
  O: tx("orange", "नारंगी"),
};

const MOVE_WORDS: Record<string, Text> = {
  R: tx("right face up, away from you", "दायाँ हिस्सा ऊपर, आपसे दूर"),
  "R'": tx("right face down, toward you", "दायाँ हिस्सा नीचे, आपकी ओर"),
  L: tx("left face down, toward you", "बायाँ हिस्सा नीचे, आपकी ओर"),
  "L'": tx("left face up, away from you", "बायाँ हिस्सा ऊपर, आपसे दूर"),
  U: tx("top layer to the left", "ऊपर की परत बाईं ओर"),
  "U'": tx("top layer to the right", "ऊपर की परत दाईं ओर"),
  D: tx("bottom layer to the right", "नीचे की परत दाईं ओर"),
  "D'": tx("bottom layer to the left", "नीचे की परत बाईं ओर"),
  F: tx("front face clockwise", "सामने का हिस्सा घड़ी की दिशा में"),
  "F'": tx("front face anticlockwise", "सामने का हिस्सा घड़ी की उल्टी दिशा में"),
  B: tx("back face, its top row goes left", "पीछे का हिस्सा, उसकी ऊपर की लाइन बाईं ओर"),
  "B'": tx("back face, its top row goes right", "पीछे का हिस्सा, उसकी ऊपर की लाइन दाईं ओर"),
  y: tx("turn the whole cube, the right side comes to the front", "पूरा क्यूब घुमाइए, दायाँ हिस्सा सामने आए"),
  "y'": tx("turn the whole cube, the left side comes to the front", "पूरा क्यूब घुमाइए, बायाँ हिस्सा सामने आए"),
};

/** "R2" -> "R2: right face up, away from you, twice". */
export function moveWords(move: string): Text {
  const twice = move.endsWith("2");
  const base = twice ? move[0] : move;
  const words = MOVE_WORDS[base] ?? tx("", "");
  return twice ? tx(`${move}: ${words.en}, twice`, `${move}: ${words.hi}, दो बार`) : tx(`${move}: ${words.en}`, `${move}: ${words.hi}`);
}

export const UI = {
  // shell and dashboard
  dashTitle: tx("What do you want to learn today?", "आज आप क्या सीखना चाहेंगे?"),
  cubeTitle: tx("Rubik's Cube", "रूबिक्स क्यूब"),
  cubeDesc: tx(
    "Solve a 3x3 cube step by step, with a tutor who watches your cube through the camera.",
    "3x3 क्यूब कदम-दर-कदम हल करना सीखिए, ऐसे ट्यूटर के साथ जो कैमरे से आपका क्यूब देखता है।",
  ),
  start: tx("Start", "शुरू करें"),
  soonTitle: tx("More skills coming soon", "और स्किल जल्द आ रही हैं"),
  leave: tx("Leave", "बाहर निकलें"),

  // lesson
  hello: tx(
    "Hi! Let's learn to solve a Rubik's cube, one step at a time. Grab your cube and hold it with the yellow centre on top.",
    "नमस्ते! चलिए रूबिक्स क्यूब हल करना सीखते हैं, एक-एक कदम करके। अपना क्यूब लीजिए और उसे ऐसे पकड़िए कि पीला सेंटर ऊपर हो।",
  ),
  heroTitle: tx("Learn to solve the cube with a live tutor", "लाइव ट्यूटर के साथ क्यूब हल करना सीखिए"),
  heroText: tx(
    "Hold your cube with the yellow centre on top. Every move is shown with an arrow, and the camera checks your cube before we go on.",
    "क्यूब को पीला सेंटर ऊपर रखकर पकड़िए। हर चाल तीर से दिखाई जाएगी, और आगे बढ़ने से पहले कैमरा आपका क्यूब जाँचेगा।",
  ),
  startCamera: tx("Start with camera", "कैमरे के साथ शुरू करें"),
  byHand: tx("Enter colours by hand", "रंग ख़ुद भरें"),
  learnMoves: tx("Learn the moves first", "पहले चालें सीखें"),
  cameraBlocked: tx(
    "The camera is blocked. Allow it for this site (camera icon in the address bar), then press Try again. Some built-in app browsers never allow it: open this page in Chrome or Edge.",
    "कैमरा बंद है। इस साइट के लिए कैमरा चालू कीजिए (एड्रेस बार में कैमरे का आइकन), फिर 'फिर से कोशिश' दबाइए। कुछ ऐप के अंदर वाले ब्राउज़र कैमरा कभी नहीं देते: यह पेज Chrome या Edge में खोलिए।",
  ),
  cameraWaiting: tx("Waiting for the camera… allow it if the browser asks.", "कैमरे का इंतज़ार… ब्राउज़र पूछे तो अनुमति दीजिए।"),
  retryCamera: tx("Try again", "फिर से कोशिश"),
  cameraUnsupported: tx("This browser can't use the camera. Try Chrome or Edge.", "यह ब्राउज़र कैमरा इस्तेमाल नहीं कर सकता। Chrome या Edge आज़माइए।"),
  cameraFailed: tx("Couldn't start the camera. You can enter the colours by hand.", "कैमरा शुरू नहीं हो सका। आप रंग ख़ुद भर सकते हैं।"),
  firstLook: tx("First, let me see your cube.", "पहले अपना क्यूब दिखाइए।"),
  readyLook: tx("Great. Now let me see your cube.", "बढ़िया। अब अपना क्यूब दिखाइए।"),
  notationIntro: tx(
    "Each letter is a face. A letter alone means clockwise, as if you look straight at that face.",
    "हर अक्षर एक साइड है। अकेले अक्षर का मतलब है घड़ी की दिशा में, जैसे आप सीधे उस साइड को देख रहे हों।",
  ),
  readyScan: tx("I'm ready: scan my cube", "मैं तैयार हूँ: क्यूब स्कैन करें"),
  yourCube: tx("Your cube", "आपका क्यूब"),
  yourCubeNow: tx("Your cube now", "आपका क्यूब अभी"),
  continue: tx("Continue", "आगे बढ़ें"),
  scanAgain: tx("Scan again", "फिर से स्कैन करें"),
  solvedTitle: tx("Solved!", "हल हो गया!"),
  time: tx("Time", "समय"),
  steps: tx("Steps", "कदम"),
  fixes: tx("Slips fixed", "ठीक की गई ग़लतियाँ"),
  solveAgain: tx("Solve again", "फिर से हल करें"),
  scrambleShow: tx("Scramble your cube, then show me.", "क्यूब को बिगाड़िए, फिर दिखाइए।"),
  letsGo: tx("Let's go!", "चलिए शुरू करें!"),
  praise: [
    tx("Nice!", "बढ़िया!"),
    tx("Great!", "शानदार!"),
    tx("Perfect.", "एकदम सही।"),
    tx("Good job!", "बहुत अच्छे!"),
    tx("Well done.", "वाह!"),
  ],
  solvedSay: tx(
    "You solved it! Amazing work. Scramble it and try again. Every time gets easier.",
    "आपने हल कर लिया! कमाल का काम। इसे फिर से बिगाड़िए और दोबारा कोशिश कीजिए। हर बार आसान होता जाएगा।",
  ),
  checkManualSay: tx("Does the face toward you look like this now?", "क्या आपकी तरफ़ वाली साइड अब ऐसी दिखती है?"),
  checkManual: tx("Does the face toward you look like this?", "क्या आपकी तरफ़ वाली साइड ऐसी दिखती है?"),
  expectedFront: tx("Expected front", "सामने ऐसा होना चाहिए"),
  yesMatches: tx("Yes, it matches", "हाँ, मिलता है"),
  noDifferent: tx("No, it's different", "नहीं, अलग है"),
  notExpected: tx(
    "Hmm, that's not what I expected. Let's look at the whole cube.",
    "हम्म, यह वैसा नहीं दिख रहा जैसा होना चाहिए। चलिए पूरा क्यूब देखते हैं।",
  ),
  fixColours: tx(
    "Change the colours below so they match your cube, then press Continue.",
    "नीचे के रंग बदलकर अपने क्यूब जैसे कीजिए, फिर 'आगे बढ़ें' दबाइए।",
  ),
  scanUnsure: tx(
    "I couldn't read every sticker. Fix the ones that look wrong, then press Continue.",
    "हर स्टिकर साफ़ नहीं पढ़ा जा सका। जो ग़लत लगें उन्हें ठीक कीजिए, फिर 'आगे बढ़ें' दबाइए।",
  ),
  scanOk: tx(
    "Here's what I saw. If a sticker is wrong, click it to fix it, then press Continue.",
    "कैमरे ने यह देखा। कोई स्टिकर ग़लत हो तो उस पर क्लिक करके ठीक कीजिए, फिर 'आगे बढ़ें' दबाइए।",
  ),
  allGood: tx("All good!", "सब ठीक है!"),
  sameAsBefore: tx(
    "Your cube looks the same as before this step. Let's do it again.",
    "आपका क्यूब इस कदम से पहले जैसा ही दिख रहा है। चलिए इसे फिर से करते हैं।",
  ),
  heldDifferently: tx(
    "Your cube is just held a different way. Turn the whole cube like the drawing shows.",
    "आपने क्यूब बस अलग तरह से पकड़ा है। पूरे क्यूब को वैसे घुमाइए जैसे ड्रॉइंग में दिखाया है।",
  ),
  noProblem: tx("No problem. Let's carry on from where your cube is now.", "कोई बात नहीं। आपका क्यूब अभी जहाँ है, वहीं से आगे बढ़ते हैं।"),
  paintIntro: tx(
    "Paint each sticker to match your cube, holding it with yellow on top. Or type the scramble moves you used.",
    "पीला ऊपर रखकर हर स्टिकर को अपने क्यूब जैसा रंगिए। या क्यूब बिगाड़ने के लिए की गई चालें टाइप कीजिए।",
  ),

  // move guide
  lineUp: tx("Line up", "सेट करें"),
  moves: tx("Moves", "चालें"),
  next: tx("Next ▶", "अगली ▶"),
  back: tx("◀ Back", "◀ पीछे"),
  didIt: tx("I did it ✓", "हो गया ✓"),
  allMovesDone: tx("That's all the moves. Press “I did it”.", "बस इतनी ही चालें। “हो गया” दबाइए।"),
  wholeCube: tx("whole cube", "पूरा क्यूब"),
  watch3d: tx("Watch in 3D", "3D में देखें"),
  hide3d: tx("Hide 3D", "3D छिपाएँ"),
  playAgain: tx("▶ Play again", "▶ फिर चलाएँ"),
  slow: tx("Slow", "धीमा"),
  keyHint: tx("Tip: the ← → keys work too, or turn on the mic and say “next”.", "सुझाव: ← → कुंजियाँ भी काम करती हैं, या माइक चालू करके “अगला” बोलिए।"),

  // tutor
  tutor: tx("Tutor", "ट्यूटर"),
  you: tx("You", "आप"),
  sayAgain: tx("Say it again", "फिर से बोलें"),
  mute: tx("Mute voice", "आवाज़ बंद करें"),
  unmute: tx("Turn voice on", "आवाज़ चालू करें"),
  noHindiVoice: tx(
    "This browser has no Hindi voice, so the tutor can't speak. Chrome and Edge both include one.",
    "इस ब्राउज़र में हिंदी आवाज़ नहीं है, इसलिए ट्यूटर बोल नहीं सकता। Chrome और Edge दोनों में हिंदी आवाज़ होती है।",
  ),
  talk: tx("Talk to me", "मुझसे बात करें"),
  listening: tx("Listening… (tap to stop)", "सुना जा रहा है… (रोकने के लिए दबाएँ)"),
  youSaid: tx("You said", "आपने कहा"),
  micBlocked: tx("The microphone is blocked. Allow it for this site, then try again.", "माइक्रोफ़ोन बंद है। इस साइट के लिए अनुमति दीजिए, फिर कोशिश कीजिए।"),
  noMic: tx("No microphone found.", "कोई माइक्रोफ़ोन नहीं मिला।"),
  micNetwork: tx("Voice commands need internet.", "वॉइस कमांड के लिए इंटरनेट चाहिए।"),
  noVoiceInput: tx("Voice commands work in Chrome or Edge.", "वॉइस कमांड Chrome या Edge में काम करते हैं।"),
  listeningNow: tx("I'm listening. Say help to hear what you can say.", "अब आप बोल सकते हैं। क्या-क्या बोल सकते हैं, यह जानने के लिए 'मदद' बोलिए।"),
  didntCatch: tx("Sorry, I didn't catch that.", "माफ़ कीजिए, समझ नहीं आया।"),
  helpTeach: tx(
    "Say next or back to go through the moves, explain to hear the current move, repeat to hear me again, and done when you've finished.",
    "चालें आगे-पीछे करने के लिए 'अगला' या 'पीछे' बोलिए, अभी की चाल समझने के लिए 'मतलब', दोबारा सुनने के लिए 'फिर से', और पूरा होने पर 'हो गया'।",
  ),
  helpScan: tx("Hold the face in the square and say capture.", "साइड को चौकोर में रखिए और 'कैप्चर' बोलिए।"),
  helpCheck: tx("Say yes if it matches, or no if it's different.", "मिलता हो तो 'हाँ' बोलिए, अलग हो तो 'नहीं'।"),
  helpEnter: tx("Fix any wrong stickers, then say continue.", "ग़लत स्टिकर ठीक कीजिए, फिर 'आगे' बोलिए।"),
  helpStart: tx("Say start to begin.", "शुरू करने के लिए 'शुरू' बोलिए।"),
  fixFirst: tx("Some stickers still look wrong. Fix them first.", "कुछ स्टिकर अभी भी ग़लत लग रहे हैं। पहले उन्हें ठीक कीजिए।"),

  // camera scan
  faceCheck: tx(
    "Hold your cube up to the camera just as it is: yellow on top, the same face toward you.",
    "क्यूब को जैसा है वैसा ही कैमरे के सामने रखिए: पीला ऊपर, वही साइड आपकी तरफ़।",
  ),
  scanHint: tx(
    "Fit the cube's face inside the square in your video (bottom right). It's captured by itself when steady, or press Space.",
    "क्यूब की साइड को अपने वीडियो (नीचे दाईं ओर) के चौकोर में रखिए। स्थिर होते ही अपने-आप कैप्चर हो जाएगा, या Space दबाइए।",
  ),
  captureNow: tx("Capture now", "अभी कैप्चर करें"),
  redo: tx("Redo last face", "पिछली साइड फिर से"),
  enterByHand: tx("Enter by hand", "ख़ुद भरें"),
  cancel: tx("Cancel", "रद्द करें"),
  skipCheck: tx("Skip check", "जाँच छोड़ें"),

  // editor
  top: tx("Top", "ऊपर"),
  bottom: tx("Bottom", "नीचे"),
  front: tx("Front (toward you)", "सामने (आपकी तरफ़)"),
  backFace: tx("Back", "पीछे"),
  left: tx("Left", "बायाँ"),
  right: tx("Right", "दायाँ"),
  pickColour: tx("Pick a colour, then click stickers.", "एक रंग चुनिए, फिर स्टिकर पर क्लिक कीजिए।"),
  movesPlaceholder: tx("Or type moves you did, e.g. R U F' D2", "या की गई चालें टाइप करें, जैसे R U F' D2"),
  applyMoves: tx("Apply moves", "चालें लगाएँ"),
  editorHelp: tx(
    "Hold yellow on top. Top is shown as you see it from above. Bottom is shown as you see it when you roll the cube so the bottom faces you (the front goes up).",
    "पीला ऊपर रखिए। ऊपर वाली साइड वैसी दिखाई गई है जैसी ऊपर से दिखती है। नीचे वाली साइड वैसी दिखाई गई है जैसी क्यूब को पलटकर नीचे वाली साइड अपनी ओर करने पर (सामने वाली साइड ऊपर जाए) दिखती है।",
  ),
};

export const stageOf = (n: number): Text => tx(`Stage ${n} of 7`, `स्टेज ${n} / 7`);
export const stageDone = (n: number): Text =>
  tx(`Stage ${n} done! Let's check the whole cube before we move on.`, `स्टेज ${n} पूरी! आगे बढ़ने से पहले पूरा क्यूब जाँच लेते हैं।`);
export const smallSlip = (alg: string): Text =>
  tx(`Small slip, easy to fix! Do these moves: ${alg}.`, `छोटी-सी ग़लती, आसानी से ठीक होगी! ये चालें कीजिए: ${alg}।`);
export const moveOf = (k: number, n: number): Text => tx(`Move ${k} of ${n}`, `चाल ${k} / ${n}`);

// ---- plain-language moves for the camera coach ----

/** Hindi colour words before a feminine noun (साइड, परत): हरा -> हरी, पीला -> पीली, नीला -> नीली. */
export const feminine = (hi: string) => hi.replace(/ा$/, "ी");

/**
 * What to do, in words a beginner understands, naming the side by its colour:
 * "Turn the orange side up". The arrow on the cube is drawn in the same colour.
 */
export function moveSay(move: string, state: State): Text {
  const letter = move[0];
  const how = move.endsWith("2") ? 2 : move.endsWith("'") ? 1 : 0; // 0 = as written, 1 = prime, 2 = twice
  if (letter === "y")
    return [
      tx("Turn the whole cube to the left.", "पूरे क्यूब को बाईं ओर घुमाइए।"),
      tx("Turn the whole cube to the right.", "पूरे क्यूब को दाईं ओर घुमाइए।"),
      tx("Turn the whole cube around, half a turn.", "पूरे क्यूब को आधा घुमाइए।"),
    ][how];
  const { en: c, hi } = COLOR_TEXT[center(state, letter as Face)];
  const h = feminine(hi);
  const twiceEn = "twice (either way)";
  const twiceHi = "दो बार (किसी भी दिशा में)";
  const lines: Record<string, [Text, Text, Text]> = {
    R: [
      tx(`Turn the ${c} side up.`, `${h} साइड को ऊपर घुमाइए।`),
      tx(`Turn the ${c} side down.`, `${h} साइड को नीचे घुमाइए।`),
      tx(`Turn the ${c} side ${twiceEn}.`, `${h} साइड को ${twiceHi} घुमाइए।`),
    ],
    L: [
      tx(`Turn the ${c} side down.`, `${h} साइड को नीचे घुमाइए।`),
      tx(`Turn the ${c} side up.`, `${h} साइड को ऊपर घुमाइए।`),
      tx(`Turn the ${c} side ${twiceEn}.`, `${h} साइड को ${twiceHi} घुमाइए।`),
    ],
    U: [
      tx(`Turn the ${c} top to the left.`, `ऊपर की ${h} परत को बाईं ओर घुमाइए।`),
      tx(`Turn the ${c} top to the right.`, `ऊपर की ${h} परत को दाईं ओर घुमाइए।`),
      tx(`Turn the ${c} top ${twiceEn}.`, `ऊपर की ${h} परत को ${twiceHi} घुमाइए।`),
    ],
    D: [
      tx(`Turn the ${c} bottom to the right.`, `नीचे की ${h} परत को दाईं ओर घुमाइए।`),
      tx(`Turn the ${c} bottom to the left.`, `नीचे की ${h} परत को बाईं ओर घुमाइए।`),
      tx(`Turn the ${c} bottom ${twiceEn}.`, `नीचे की ${h} परत को ${twiceHi} घुमाइए।`),
    ],
    F: [
      tx(`Turn the ${c} front clockwise.`, `सामने की ${h} साइड को घड़ी की दिशा में घुमाइए।`),
      tx(`Turn the ${c} front anticlockwise.`, `सामने की ${h} साइड को घड़ी की उल्टी दिशा में घुमाइए।`),
      tx(`Turn the ${c} front ${twiceEn}.`, `सामने की ${h} साइड को ${twiceHi} घुमाइए।`),
    ],
    B: [
      tx(`Turn the ${c} back so its top row goes left.`, `पीछे की ${h} साइड घुमाइए, उसकी ऊपर की लाइन बाईं ओर जाए।`),
      tx(`Turn the ${c} back so its top row goes right.`, `पीछे की ${h} साइड घुमाइए, उसकी ऊपर की लाइन दाईं ओर जाए।`),
      tx(`Turn the ${c} back ${twiceEn}.`, `पीछे की ${h} साइड को ${twiceHi} घुमाइए।`),
    ],
  };
  return lines[letter][how];
}

export const COACH = {
  setupTitle: tx("Set up your camera", "अपना कैमरा सेट कीजिए"),
  cameraLabel: tx("Camera", "कैमरा"),
  mirror: tx("Mirror picture", "तस्वीर उलटें"),
  start: tx("Start", "शुरू करें"),
  noCamera: tx("No camera? Use the drawing guide instead", "कैमरा नहीं है? ड्रॉइंग वाली गाइड इस्तेमाल करें"),
  hello: tx(
    "Hi! Hold your cube in front of the camera with yellow on top, the way you'd look at it.",
    "नमस्ते! अपना क्यूब पीला ऊपर रखकर कैमरे के सामने पकड़िए, जैसे आप उसे देखते हैं।",
  ),
  scanStart: tx(
    "Hold the cube in both hands, yellow on top and one side facing you. Keep it still and I'll take that side by myself. Then I'll show a black arrow for which way to turn the whole cube.",
    "क्यूब को दोनों हाथों से पकड़िए, पीला ऊपर और एक साइड आपकी ओर। स्थिर रखिए, मैं वह साइड अपने-आप ले लूँगा। फिर काला तीर दिखाएगा कि पूरे क्यूब को किधर घुमाना है।",
  ),
  scanGot: (n: number) => tx(`Got it, ${n} of 6.`, `मिल गया, 6 में से ${n}।`),
  scanNextSide: tx(
    "Keep yellow on top and turn the whole cube a quarter turn to the left, like the black arrow.",
    "पीला ऊपर ही रखिए और काले तीर की तरह पूरे क्यूब को चौथाई बाईं ओर घुमाइए।",
  ),
  scanTop: tx(
    "Now tip the top of the cube toward you a little, like the black arrow, so I can see the yellow top.",
    "अब काले तीर की तरह क्यूब का ऊपर वाला हिस्सा थोड़ा अपनी ओर झुकाइए, ताकि मुझे पीली साइड दिखे।",
  ),
  scanNone: tx(
    "I can't see a side right now. Hold the cube still with one side facing you, fingers off its stickers, then try again.",
    "मुझे अभी कोई साइड नहीं दिख रही। क्यूब को स्थिर पकड़िए, एक साइड आपकी ओर हो और उसके स्टिकरों पर उँगलियाँ न हों, फिर दोबारा कोशिश कीजिए।",
  ),
  scanSeen: tx("I already have this side.", "यह साइड मेरे पास पहले से है।"),
  scanRedo: tx("OK, show me that side again.", "ठीक है, वह साइड फिर से दिखाइए।"),
  scanKeepTurning: tx("Keep turning slowly.", "धीरे-धीरे घुमाते रहिए।"),
  scanBottom: tx(
    "Last one: tip the top of the cube away from you, like the black arrow, so the white bottom faces you.",
    "आख़िरी: काले तीर की तरह क्यूब का ऊपर वाला हिस्सा अपने से दूर झुकाइए, ताकि नीचे की सफ़ेद साइड आपकी ओर आ जाए।",
  ),
  scanDone: tx("I've got your whole cube!", "मुझे आपका पूरा क्यूब दिख गया!"),
  scanMirrored: tx("Your camera picture was mirrored, so I flipped it.", "आपके कैमरे की तस्वीर उलटी थी, इसलिए मैंने उसे सीधा कर दिया।"),
  scanBad: tx(
    "A few colours look wrong. Fix them below, or scan again.",
    "कुछ रंग ग़लत लग रहे हैं। उन्हें नीचे ठीक कीजिए, या फिर से स्कैन कीजिए।",
  ),
  scanHint: tx(
    "Hold each side still for a moment and I take it by myself. Then follow the black arrow.",
    "हर साइड पर एक पल रुकिए, मैं उसे अपने-आप ले लूँगा। फिर काले तीर के हिसाब से घुमाइए।",
  ),
  captureNow: tx("Capture now", "अभी कैप्चर करें"),
  scanAgain: tx("Scan again", "फिर से स्कैन करें"),
  useColours: tx("Use these colours", "ये रंग इस्तेमाल करें"),
  showCube: (s: State) =>
    tx(
      `Show me the cube: yellow on top, the ${COLOR_TEXT[center(s, "F")].en} side facing you.`,
      `मुझे क्यूब दिखाइए: पीला ऊपर, ${feminine(COLOR_TEXT[center(s, "F")].hi)} साइड आपकी तरफ़।`,
    ),
  turnedCube: tx("The cube is turned a little differently. First:", "क्यूब थोड़ा अलग घूमा हुआ है। पहले:"),
  slip: tx("Oops, that was a different turn. Let's undo it:", "अरे, वह दूसरी चाल थी। उसे वापस कीजिए:"),
  lost: tx(
    "Hmm, that doesn't match what I expect. If a turn went wrong, press Scan again.",
    "हम्म, यह वैसा नहीं दिख रहा जैसा मैंने सोचा था। अगर कोई चाल ग़लत हो गई, तो Scan again दबाइए।",
  ),
  pressNext: tx("I can't see this one change, so press Next when you've done it.", "यह बदलाव मुझे दिखेगा नहीं, इसलिए कर लेने पर Next दबाइए।"),
  good: tx("Good.", "बढ़िया।"),
  help: tx(
    "Just follow the coloured arrow on your cube. Say next if I miss a move, back to go back, and repeat to hear it again.",
    "बस अपने क्यूब पर रंगीन तीर के हिसाब से घुमाइए। मुझसे कोई चाल छूट जाए तो 'अगला', पीछे जाने के लिए 'पीछे', और दोबारा सुनने के लिए 'फिर से' बोलिए।",
  ),
  helpScan: tx(
    "Turn the cube slowly with yellow on top, holding each side still for a moment. Say capture if I'm slow.",
    "पीला ऊपर रखकर क्यूब धीरे-धीरे घुमाइए, हर साइड पर एक पल रुकिए। मैं धीमा लगूँ तो 'कैप्चर' बोलिए।",
  ),
};
