// The project format: what a block is, its defaults, the starter project, and cleaning of opened files.
const Model = (() => {
  // What the tray offers. A key that is not a shape itself names one in "shape".
  const SHAPES = {
    square: { group: "Shapes", label: "Square", w: 120, h: 120, fill: "#F4583E", radius: 12 },
    circle: { group: "Shapes", label: "Circle", w: 120, h: 120, fill: "#FFC22E" },
    semicircle: { group: "Shapes", label: "Half circle", w: 160, h: 80, fill: "#1FA971" },
    triangle: { group: "Shapes", label: "Triangle", w: 120, h: 110, fill: "#F79AC0" },
    diamond: { group: "Shapes", label: "Diamond", w: 120, h: 120, fill: "#4C7DFF" },
    pentagon: { group: "Shapes", label: "Pentagon", w: 120, h: 114, fill: "#1FA971" },
    hexagon: { group: "Shapes", label: "Hexagon", w: 130, h: 112, fill: "#FFC22E" },
    star: { group: "Shapes", label: "Star", w: 120, h: 120, fill: "#FFC22E" },
    heart: { group: "Shapes", label: "Heart", w: 120, h: 110, fill: "#F4583E" },
    cloud: { group: "Shapes", label: "Cloud", w: 160, h: 100, fill: "#FFFFFF" },
    bubble: { group: "Shapes", label: "Bubble", w: 180, h: 110, fill: "#F79AC0" },
    cube: { group: "Solids", label: "Cube", w: 120, h: 132, fill: "#4C7DFF" },
    halfcube: { group: "Solids", label: "Half cube", w: 120, h: 90, fill: "#F4583E" },
    cylinder: { group: "Solids", label: "Cylinder", w: 110, h: 130, fill: "#1FA971" },
    pyramid: { group: "Solids", label: "Pyramid", w: 130, h: 120, fill: "#FFC22E" },
    arrowRight: { group: "Arrows", label: "Arrow", w: 120, h: 90, fill: "#F4583E" },
    arrowBoth: { group: "Arrows", label: "Two-way", w: 140, h: 80, fill: "#FFC22E" },
    chevronRight: { group: "Arrows", label: "Chevron", w: 60, h: 90, fill: "#F79AC0" },
    back: { group: "Buttons and text", shape: "square", label: "Back", w: 56, h: 56, fill: "#20264D", radius: 28, icon: "back", textColor: "#FFFFFF", fontSize: 18, bold: true, active: true, starts: "goBack" },
    button: { group: "Buttons and text", shape: "square", label: "Button", w: 240, h: 54, fill: "#20264D", radius: 16, text: "Tap me", textColor: "#FFFFFF", fontSize: 18, bold: true, active: true },
    text: { group: "Buttons and text", label: "Text", w: 240, h: 48, text: "Your text", fontSize: 28, bold: true },
    field: { group: "Buttons and text", label: "Text field", w: 300, h: 54, fill: "#FFFFFF", radius: 14, text: "Type here" },
  };
  const DEFAULTS = {
    name: "Block", shape: "square", x: 0, y: 0, w: 100, h: 100, angle: 0, opacity: 1,
    fill: "#F4583E", gradient: "none", fill2: "#FFC22E", radius: 0, icon: "none", text: "", textColor: "#20264D", fontSize: 16, bold: false, align: "center",
    input: "text", pinX: "center", pinY: "start", active: false, hidden: false,
    motion: "none", seconds: 0.6, delay: 0,
    link: "", // blocks with the same link stay together
    shadow: false, shadowX: 0, shadowY: 4, shadowBlur: 12, shadowColor: "#20264D", shadowOpacity: 0.25,
  };
  const CHOICES = {
    shape: ["square", "circle", "semicircle", "triangle", "diamond", "pentagon", "hexagon", "star", "heart", "cloud", "bubble",
      "cube", "halfcube", "cylinder", "pyramid", "arrowRight", "arrowLeft", "arrowUp", "arrowDown", "arrowBoth",
      "chevronRight", "chevronLeft", "chevronUp", "chevronDown", "text", "field"],
    gradient: ["none", "down", "across", "diagonal", "rise", "middle"],
    icon: ["none", "back", "next", "left", "right", "up", "down", "close", "menu", "plus", "check"],
    align: ["left", "center", "right"], input: ["text", "email", "password"],
    pinX: ["start", "center", "end", "stretch"], pinY: ["start", "center", "end", "stretch"],
    motion: ["none", "fade", "slide", "pop", "drop", "float", "pulse", "wiggle", "spin"],
  };
  const RANGE = {
    x: [-4000, 4000], y: [-4000, 4000], w: [12, 4000], h: [12, 4000], angle: [-360, 360], opacity: [0, 1],
    radius: [0, 400], fontSize: [6, 200], seconds: [0.1, 20], delay: [0, 20],
    shadowX: [-200, 200], shadowY: [-200, 200], shadowBlur: [0, 200], shadowOpacity: [0, 1],
  };

  const MAX_COLORS = 24;
  // Accepts #1FA971, 1fa971 or #1a7. Returns null for anything else.
  function hex(value) {
    const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(value).trim());
    if (!m) return null;
    return "#" + (m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1]).toUpperCase();
  }

  let n = 0;
  const newId = (p) => p + (Date.now() % 1e7).toString(36) + (n++).toString(36);

  function clean(key, value) {
    const d = DEFAULTS[key];
    if (CHOICES[key]) return CHOICES[key].includes(value) ? value : d;
    if (RANGE[key]) {
      const [lo, hi] = RANGE[key], v = Number(value);
      return value !== "" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 100) / 100)) : d;
    }
    if (typeof d === "boolean") return !!value;
    if (["fill", "fill2", "textColor", "shadowColor"].includes(key)) return /^#[0-9a-f]{6}$/i.test(value) ? value : d;
    if (key === "link") return isId(value) ? value : d;
    const s = String(value ?? "").slice(0, 2000);
    return key === "text" ? s : s.replace(/[\r\n\u2028\u2029]+/g, " ");
  }
  const isId = (v) => typeof v === "string" && /^[a-z][a-z0-9]{0,30}$/i.test(v);

  function block(props) {
    const b = { id: isId(props.id) ? props.id : newId("b") };
    for (const k in DEFAULTS) b[k] = k in props ? clean(k, props[k]) : DEFAULTS[k];
    return b;
  }
  function create(kind, cx, cy) {
    const { label, group, starts, ...rest } = SHAPES[kind];
    return block({ shape: kind, name: label, ...rest, x: Math.round(cx - rest.w / 2), y: Math.round(cy - rest.h / 2) });
  }
  // ---------- Rules: when something happens, if something is true, do something ----------
  // on: the block that starts the rule, or "" for "this screen opens" (after some seconds).
  const TESTS = ["filled", "empty", "email", "equals", "shown", "hidden"];
  const ACTIONS = ["say", "goTo", "goBack", "show", "hide", "toggle", "play", "setText", "setColor"];
  const NEEDS_BLOCK = ["show", "hide", "toggle", "play", "setText", "setColor"];
  const list = (v) => (Array.isArray(v) ? v.slice(0, 30) : []);
  const line = (v) => String(v ?? "").replace(/[\r\n\u2028\u2029]+/g, " ").slice(0, 500);
  const ref = (v) => (isId(v) ? v : "");
  const test = (t) => ({ block: ref(t?.block), is: TESTS.includes(t?.is) ? t.is : "filled", value: line(t?.value) });
  function action(a) {
    const kind = ACTIONS.includes(a?.do) ? a.do : "say";
    let value = line(a?.value);
    if (kind === "setColor") value = hex(value) || "#F4583E";
    if (kind === "play" && (value === "none" || !CHOICES.motion.includes(value))) value = "wiggle";
    return { do: kind, target: ref(a?.target), value };
  }
  function rule(r) {
    const seconds = Number(r.seconds);
    return {
      id: isId(r.id) ? r.id : newId("r"), on: ref(r.on),
      seconds: Number.isFinite(seconds) ? Math.min(600, Math.max(0, seconds)) : 0,
      tests: list(r.tests).map(test), then: list(r.then).map(action), otherwise: list(r.otherwise).map(action),
    };
  }
  const hello = (on, starts = "say") => rule({ on, then: [{ do: starts, value: "Hello!" }] });

  function screen(name, background, blocks = [], id, rules = [], look = {}) {
    const made = blocks.map(block);
    // A link needs two blocks or more, and linked blocks share their pins.
    for (const b of made) if (b.link) {
      const first = made.find((o) => o.link === b.link);
      if (made.filter((o) => o.link === b.link).length < 2) b.link = "";
      else { b.pinX = first.pinX; b.pinY = first.pinY; }
    }
    // Projects saved before the logic board kept one action inside the block itself.
    const old = blocks.flatMap((b, i) => {
      if (!b.active || !["say", "goTo", "toggle"].includes(b.action)) return [];
      const a = { say: { value: b.message }, goTo: { target: b.goTo }, toggle: { target: b.toggle } }[b.action];
      return [{ on: made[i].id, then: [{ do: b.action, ...a }] }];
    });
    return {
      id: isId(id) ? id : newId("s"), name: clean("name", name) || "Screen",
      background: /^#[0-9a-f]{6}$/i.test(background) ? background : "#FFFFFF",
      gradient: clean("gradient", look.gradient), background2: clean("fill2", look.background2),
      blocks: made, rules: [...(Array.isArray(rules) ? rules : []).slice(0, 200), ...old].map((r) => rule(r || {})),
    };
  }
  // Opened files come from outside, so every value is checked before it reaches the page or generated code.
  function normalize(raw) {
    if (!raw || !Array.isArray(raw.screens) || !raw.screens.length) throw new Error("This file is not an Easy Screeny project.");
    const screens = raw.screens.map((s) => screen(s.name, s.background, Array.isArray(s.blocks) ? s.blocks : [], s.id, s.rules, s));
    const seen = new Set();
    for (const s of screens) for (const item of [s, ...s.blocks, ...s.rules]) {
      if (seen.has(item.id)) item.id = newId("d");
      seen.add(item.id);
    }
    const palette = [...new Set((Array.isArray(raw.palette) ? raw.palette : []).map(hex).filter(Boolean))].slice(0, MAX_COLORS);
    return { name: clean("name", raw.name) || "My app", palette, screens };
  }
  const blank = () => ({ name: "My app", palette: [], screens: [screen("Home", "#FFFFFF")] });

  function starter() {
    const mid = { pinY: "center" };
    return normalize({
      name: "Login demo",
      screens: [
        { id: "login", name: "Login", background: "#CFE6FF", blocks: [
          { id: "sun", name: "Sun", shape: "circle", x: 262, y: 48, w: 92, h: 92, fill: "#FFC22E", pinX: "end", motion: "pulse", seconds: 4 },
          { id: "hill", name: "Hill", shape: "semicircle", x: -40, y: 704, w: 470, h: 140, fill: "#1FA971", pinX: "stretch", pinY: "end" },
          { id: "cube", name: "Cube", shape: "cube", x: 135, y: 132, w: 120, h: 132, fill: "#F4583E", motion: "drop", seconds: 0.9, ...mid },
          { id: "title", name: "Title", shape: "text", x: 30, y: 284, w: 330, h: 50, text: "Welcome back", fontSize: 36, bold: true, ...mid },
          { id: "email", name: "Email", shape: "field", x: 30, y: 358, w: 330, h: 54, text: "Email", input: "email", fill: "#FFFFFF", radius: 14, ...mid },
          { id: "password", name: "Password", shape: "field", x: 30, y: 424, w: 330, h: 54, text: "Password", input: "password", fill: "#FFFFFF", radius: 14, ...mid },
          { id: "signin", name: "Sign in button", shape: "square", x: 30, y: 498, w: 330, h: 56, text: "Sign in", fontSize: 18, bold: true, fill: "#20264D", textColor: "#FFFFFF", radius: 14, active: true, ...mid },
          { id: "forgot", name: "Forgot password", shape: "text", x: 95, y: 566, w: 200, h: 44, text: "Forgot password?", active: true, ...mid },
          { id: "hint", name: "Password hint", shape: "square", x: 60, y: 614, w: 270, h: 48, text: "Check your inbox for a link", fill: "#FFFFFF", radius: 24, hidden: true, motion: "pop", seconds: 0.4, ...mid },
        ], rules: [
          { id: "r1", on: "signin", tests: [{ block: "email", is: "email" }, { block: "password", is: "filled" }],
            then: [{ do: "goTo", target: "home" }],
            otherwise: [{ do: "say", value: "Type your email and password first" }, { do: "play", target: "cube", value: "wiggle" }] },
          { id: "r2", on: "forgot", then: [{ do: "toggle", target: "hint" }] },
        ] },
        { id: "home", name: "Home", background: "#FFC22E", blocks: [
          { id: "star", name: "Star", shape: "star", x: 95, y: 170, w: 200, h: 200, fill: "#F4583E", motion: "spin", seconds: 12, ...mid },
          { id: "yay", name: "Title", shape: "text", x: 30, y: 410, w: 330, h: 56, text: "You're in!", fontSize: 42, bold: true, motion: "slide", ...mid },
          { id: "out", name: "Sign out button", shape: "square", x: 95, y: 500, w: 200, h: 54, text: "Sign out", fontSize: 18, bold: true, fill: "#FFFFFF", radius: 14, active: true, ...mid },
        ], rules: [{ id: "r3", on: "out", then: [{ do: "goTo", target: "login" }] }] },
      ],
    });
  }
  return { SHAPES, DEFAULTS, NEEDS_BLOCK, MAX_COLORS, hex, rule, action, test, hello, clean, block, create, screen, normalize, blank, starter, newId };
})();
if (typeof module !== "undefined") module.exports = { Model };
