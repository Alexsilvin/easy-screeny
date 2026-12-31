(() => {
  const $ = (s) => document.querySelector(s);
  const engine = EasyScreeny(null);
  const { BASE } = engine;
  const DEVICES = { phone: [390, 844], tablet: [820, 1180], desktop: [1280, 800] };
  const COLORS = ["#F4583E", "#FFC22E", "#1FA971", "#4C7DFF", "#F79AC0", "#CFE6FF", "#20264D", "#FFFFFF"];
  const KEY = "easy-screeny";

  let project, screenId, selected = null, device = "phone", lang = "js", zoom = 1, stage = { W: 390, H: 844 };
  let past = [], future = [], saved = "", busy = false;
  const view = { fit: true, x: 0, y: 0 };

  try { project = Model.normalize(JSON.parse(localStorage.getItem(KEY))); } catch { project = Model.starter(); }
  screenId = project.screens[0].id;
  saved = JSON.stringify(project);

  const screen = () => project.screens.find((s) => s.id === screenId) || project.screens[0];
  const block = () => screen().blocks.find((b) => b.id === selected);
  const rect = (b) => engine.place(b, stage.W, stage.H, screen().blocks); // where a block is on the current device
  const mates = (b) => (b.link ? screen().blocks.filter((o) => o.link === b.link) : [b]); // a block and all it is linked to

  function el(tag, props = {}, ...kids) {
    const { data, style, ...rest } = props;
    const e = Object.assign(document.createElement(tag), rest);
    Object.assign(e.dataset, data);
    Object.assign(e.style, style);
    e.append(...kids);
    return e;
  }
  let toastTimer;
  function toast(text) {
    $("#toast").textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("#toast").textContent = ""), 2600);
  }

  // ---------- History ----------
  function store() {
    try { localStorage.setItem(KEY, saved); } catch { toast("This browser can't autosave. Use File, Save project file."); }
  }
  function commit() {
    const now = JSON.stringify(project);
    if (now === saved) return;
    past.push(saved);
    if (past.length > 100) past.shift();
    future = [];
    saved = now;
    store();
    historyButtons();
  }
  function travel(from, to) {
    commit();
    if (!from.length) return;
    to.push(saved);
    saved = from.pop();
    project = JSON.parse(saved);
    screenId = screen().id;
    if (!block()) selected = null;
    store();
    render();
  }
  const undo = () => { commit(); travel(past, future); };
  const redo = () => travel(future, past);
  function historyButtons() {
    $("#undo").disabled = !past.length;
    $("#redo").disabled = !future.length;
  }

  // ---------- Drawing ----------
  function render() {
    historyButtons();
    if (linking && (linking !== selected || !block())) linking = null;
    document.body.classList.toggle("linking", !!linking);
    $("#linkBar").hidden = !linking;
    if (linking) $("#linkText").textContent = block().link ? `${mates(block()).length} blocks linked. Tap to add or remove.` : `Tap the blocks to link with ${block().name}.`;
    $("#projectName").value = project.name;
    for (const b of document.querySelectorAll("[data-device]")) b.setAttribute("aria-pressed", b.dataset.device === device);
    for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", b.dataset.lang === lang);
    for (const b of document.querySelectorAll("#tabs button")) b.setAttribute("aria-pressed", b.dataset.tab === document.body.dataset.tab);
    drawBoard();
    drawLists();
    drawInspector();
    drawCode(true);
    board.draw();
  }

  const screenBrush = (s) => engine.brush({ fill: s.background, fill2: s.background2, gradient: s.gradient });
  function drawBoard() {
    const s = screen(), [dw, dh] = DEVICES[device], mat = $("#mat");
    if (!busy) stage = engine.stageSize(s.blocks, dw, dh);
    if (view.fit) {
      const room = document.body.clientWidth > 900 ? 40 : 24;
      zoom = Math.max(0.05, Math.min(1, (mat.clientWidth - room * 2) / stage.W, (mat.clientHeight - room * 2) / stage.H));
      view.x = (mat.clientWidth - stage.W * zoom) / 2;
      view.y = (mat.clientHeight - stage.H * zoom) / 2;
    }
    placeBoard();
    $("#board").style.background = screenBrush(s);
    $("#board").replaceChildren(...s.blocks.map((b) => {
      const node = engine.paint(b), r = rect(b);
      Object.assign(node.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
      node.firstChild.tabIndex = -1;
      node.dataset.id = b.id;
      node.classList.toggle("off", b.hidden);
      return node;
    }));
    drawSelection();
  }

  // ---------- View: where the screen sits on the mat, and how big ----------
  function placeBoard() {
    const mat = $("#mat"), keep = 60; // part of the screen always stays reachable
    view.x = Math.min(mat.clientWidth - keep, Math.max(keep - stage.W * zoom, view.x));
    view.y = Math.min(mat.clientHeight - keep, Math.max(keep - stage.H * zoom, view.y));
    const wrap = $("#boardWrap");
    Object.assign(wrap.style, {
      width: stage.W + "px", height: stage.H + "px", transform: `scale(${zoom})`, left: view.x + "px", top: view.y + "px",
    });
    wrap.style.setProperty("--z", zoom);
    mat.style.backgroundPosition = `${view.x}px ${view.y}px`;
    $("#zoomFull").textContent = Math.round(zoom * 100) + "%";
  }
  // The side panel shows either the design settings or the logic. On phones the bottom tabs choose.
  function showSide(side) {
    document.body.dataset.side = side;
    for (const b of document.querySelectorAll("[data-side-tab]")) b.setAttribute("aria-pressed", b.dataset.sideTab === side);
  }
  // Opens a rule for editing in the side panel.
  function showRule(id) {
    document.body.dataset.tab = "logic";
    showSide("logic");
    board.open(id);
    render();
    const item = $(`#rules [data-rule="${id}"]`);
    item.scrollIntoView({ block: "nearest" });
    item.querySelector(".summary").focus({ preventScroll: true });
  }
  function panBy(dx, dy) {
    view.fit = false;
    view.x += dx;
    view.y += dy;
    placeBoard();
  }
  // Zooms around a point of the mat, so what is under the pointer stays under it.
  function zoomTo(next, px = $("#mat").clientWidth / 2, py = $("#mat").clientHeight / 2) {
    next = Math.min(4, Math.max(0.1, next));
    view.fit = false;
    view.x = px - ((px - view.x) * next) / zoom;
    view.y = py - ((py - view.y) * next) / zoom;
    zoom = next;
    placeBoard();
    drawSelection();
  }
  function fitView() {
    view.fit = true;
    drawBoard();
  }

  function drawSelection(guides = []) {
    const b = block(), o = $("#overlay");
    o.replaceChildren();
    if (b) {
      for (const o of mates(b)) if (o !== b) {
        const q = rect(o);
        $("#overlay").append(el("div", { className: "mate", style: { left: q.x + "px", top: q.y + "px", width: q.w + "px", height: q.h + "px", rotate: o.angle + "deg" } }));
      }
      const r = rect(b);
      const box = el("div", { className: "sel", style: { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px", rotate: b.angle + "deg" } });
      for (const [hx, hy, cur] of [[-1, -1, "nwse"], [0, -1, "ns"], [1, -1, "nesw"], [1, 0, "ew"], [1, 1, "nwse"], [0, 1, "ns"], [-1, 1, "nesw"], [-1, 0, "ew"]])
        box.append(el("div", { className: "h", data: { hx, hy }, style: { left: (hx + 1) * 50 + "%", top: (hy + 1) * 50 + "%", cursor: cur + "-resize" } }));
      box.append(el("div", { className: "h turn", title: "Rotate", data: { turn: 1 }, style: { left: "50%", top: -26 / zoom + "px" } }));
      o.append(box);
    }
    for (const g of guides) o.append(el("div", { className: "guide", style: g.axis === "x"
      ? { left: g.at + "px", top: 0, bottom: 0, width: 1 / zoom + "px" } : { top: g.at + "px", left: 0, right: 0, height: 1 / zoom + "px" } }));
  }

  function drawLists() {
    $("#screenList").replaceChildren(...project.screens.map((s, i) => {
      const b = el("button", { onclick: () => { screenId = s.id; selected = null; render(); } },
        el("span", { className: "dot", style: { background: screenBrush(s) } }), s.name);
      if (i === 0) b.append(el("span", { className: "tag", textContent: "opens first" }));
      b.setAttribute("aria-current", s === screen());
      return b;
    }));
    // The list reads like a stack: the top row is the block in front.
    const items = [...screen().blocks].reverse().map((b, i) => {
      const btn = el("button", { onclick: () => (linking ? toggleLink(b.id) : select(b.id, true)) },
        el("span", { className: "dot", style: { background: b.shape === "text" ? b.textColor : engine.brush(b) } }), el("span", { className: "name", textContent: b.name }));
      if (b.active) btn.append(el("span", { className: "tag", textContent: "active" }));
      btn.setAttribute("aria-current", b.id === selected);
      if (b.link) btn.append(el("span", { className: "chain", title: "Linked with " + mates(b).filter((o) => o !== b).map((o) => o.name).join(", ") }));
      btn.classList.toggle("mateRow", !!b.link && b.id !== selected && b.link === block()?.link);
      btn.append(el("span", { className: "grip", title: "Drag to move in front or behind" }));
      const li = el("li", { data: { id: b.id }, style: { order: i } }, btn);
      li.addEventListener("pointerdown", (e) => dragLayer(e, li));
      return li;
    });
    $("#layerList").replaceChildren(...(items.length ? items : [el("li", { className: "hint", textContent: "Nothing yet. Drag a block here to start." })]));
  }

  const code = () => (lang === "js" ? Codegen.jsApp(project) : Codegen.flutter(project));
  function drawCode(scroll) {
    const box = $("#lines"), rx = /(\/\/.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(-?\d+(?:\.\d+)?|0x[0-9A-F]+)\b/g;
    let first;
    const top = box.scrollTop;
    box.replaceChildren(...code().map(({ text, id }) => {
      const row = el("div");
      let at = 0;
      for (const m of text.matchAll(rx)) {
        row.append(text.slice(at, m.index), el("span", { className: m[1] ? "c" : m[2] ? "s" : "n", textContent: m[0] }));
        at = m.index + m[0].length;
      }
      row.append(text.slice(at));
      if (id) { row.dataset.id = id; if (id === selected) { row.className = "on"; first ??= row; } }
      return row;
    }));
    box.scrollTop = scroll && first ? first.offsetTop - box.offsetTop - 8 : top;
  }

  // ---------- Inspector ----------
  // While typing, only the canvas, lists and code are redrawn, so the field keeps its focus.
  const live = () => {
    drawBoard(); drawLists(); drawCode();
    if (!$("#logic").contains(document.activeElement)) board.draw();
  };
  const wrap = (label, control) => el("label", { className: "f" }, el("span", { textContent: label }), control);
  const set = (key, value) => { const b = block(); b[key] = Model.clean(key, value); };

  function text(label, key, multi) {
    const i = el(multi ? "textarea" : "input", { value: block()[key], oninput: () => { set(key, i.value); live(); }, onchange: commit });
    if (multi) i.rows = 2;
    i.dataset.key = key;
    return wrap(label, i);
  }
  function number(label, key, get, put, step = 1) {
    const b = block();
    const i = el("input", { type: "number", step, value: get ? Math.round(get()) : b[key], onchange: () => { commit(); i.value = get ? Math.round(get()) : b[key]; } });
    i.oninput = () => { if (i.value === "" || !Number.isFinite(+i.value)) return; put ? put(+i.value) : set(key, i.value); live(); };
    return wrap(label, i);
  }
  function choice(label, key, options) {
    const i = el("select", { onchange: () => { set(key, i.value); commit(); render(); } }, ...options.map(([value, name]) => el("option", { value, textContent: name })));
    i.value = block()[key];
    return wrap(label, i);
  }
  function range(label, key, max, min = 0, after = () => {}) {
    const i = el("input", { type: "range", min, max, step: max === 1 ? 0.05 : 1, value: block()[key], oninput: () => { set(key, i.value); live(); after(); }, onchange: commit });
    return wrap(label, i);
  }
  function check(label, key) {
    const i = el("input", { type: "checkbox", checked: block()[key], onchange: () => { set(key, i.checked); commit(); render(); } });
    return el("label", { className: "check" }, i, label);
  }
  // Swatches, a picker and a color code. The person's own colors are saved with the project.
  function colors(label, value, apply) {
    const box = el("div", { className: "swatches" });
    const pick = el("input", { type: "color" }), code = el("input", { type: "text", maxLength: 7, spellcheck: false }), keep = el("button", { className: "quiet" });
    pick.setAttribute("aria-label", `${label}: pick any color`);
    code.setAttribute("aria-label", `${label}: color code`);
    const own = () => project.palette.includes(value);
    // Updated in place: rebuilding the panel here would swallow a click on the button next to the field.
    const show = (typing) => {
      pick.value = value;
      if (!typing) code.value = value;
      keep.hidden = COLORS.includes(value) || (!own() && project.palette.length >= Model.MAX_COLORS);
      keep.textContent = own() ? "Remove" : "Save color";
      keep.title = own() ? "Remove this color from your palette" : "Add this color to your palette";
      for (const b of box.children) b.setAttribute("aria-pressed", b.dataset.color === value);
    };
    const use = (c, typing) => { value = c.toUpperCase(); apply(value); live(); show(typing); };
    for (const c of [...COLORS, ...project.palette]) {
      const b = el("button", { title: c, data: { color: c }, style: { background: c }, onclick: () => { use(c); commit(); } });
      b.setAttribute("aria-label", `${label} ${c}`);
      box.append(b);
    }
    pick.oninput = () => use(pick.value);
    pick.onchange = commit;
    code.oninput = () => { const c = Model.hex(code.value); if (c) use(c, true); };
    code.onchange = () => { commit(); show(); };
    keep.onclick = () => {
      project.palette = own() ? project.palette.filter((c) => c !== value) : [...project.palette, value];
      commit();
      render();
    };
    value = value.toUpperCase();
    show();
    return el("div", { className: "f" }, el("span", { textContent: label }), box, el("div", { className: "own" }, pick, code, keep));
  }
  const act = (label, fn) => el("button", { className: "quiet", textContent: label, onclick: fn });
  function menuOf(label, value, options, change) {
    const i = el("select", { onchange: () => { change(i.value); commit(); render(); } }, ...options.map(([v, name]) => el("option", { value: v, textContent: name })));
    i.value = value;
    return wrap(label, i);
  }
  // One color, or a gradient between two. "one" and "two" are the names of the color fields on the thing being painted.
  function paintKit(thing, one, two) {
    const kit = [
      colors(thing.gradient === "none" ? "Color" : "First color", thing[one], (c) => (thing[one] = c)),
      menuOf("Gradient", thing.gradient, [["none", "None"], ["down", "Top to bottom"], ["across", "Left to right"], ["diagonal", "Corner to corner, down"], ["rise", "Corner to corner, up"], ["middle", "From the middle"]], (v) => {
        thing.gradient = v;
        if (thing[two] === thing[one]) thing[two] = COLORS.find((c) => c !== thing[one]);
      }),
    ];
    if (thing.gradient !== "none") kit.push(
      colors("Second color", thing[two], (c) => (thing[two] = c)),
      act("Swap the colors", () => { [thing[one], thing[two]] = [thing[two], thing[one]]; commit(); render(); }));
    return kit;
  }
  // Ready-made shadows, as [sideways, down, blur, strength].
  const SHADOWS = { soft: ["Soft", 0, 4, 12, 0.25], floating: ["Floating", 0, 14, 28, 0.35], sticker: ["Sticker", 6, 6, 0, 1], glow: ["Glow", 0, 0, 28, 0.9] };
  function shadowKit(b) {
    const now = () => !b.shadow ? "none" : Object.keys(SHADOWS).find((k) => SHADOWS[k].slice(1).join() === [b.shadowX, b.shadowY, b.shadowBlur, b.shadowOpacity].join()) || "own";
    const menu = menuOf("Style", now(), [["none", "None"], ...Object.entries(SHADOWS).map(([k, [name]]) => [k, name]), ["own", "My own"]], (v) => {
      if (v === "glow" && now() !== "glow") b.shadowColor = b.shape === "text" ? b.textColor : b.fill;
      b.shadow = v !== "none";
      if (SHADOWS[v]) [, b.shadowX, b.shadowY, b.shadowBlur, b.shadowOpacity] = SHADOWS[v];
    });
    if (!b.shadow) return [menu];
    const mark = () => (menu.querySelector("select").value = now());
    return [menu,
      row(range("Sideways", "shadowX", 40, -40, mark), range("Down", "shadowY", 40, -40, mark)),
      row(range("Blur", "shadowBlur", 60, 0, mark), range("Strength", "shadowOpacity", 1, 0, mark)),
      colors("Shadow color", b.shadowColor, (c) => (b.shadowColor = c))];
  }
  function layerKit(b) {
    const all = screen().blocks, at = all.indexOf(b);
    const button = (label, how, off, title) => Object.assign(act(label, () => layer(how)), { disabled: off, title });
    return [
      el("p", { className: "where", textContent: all.length === 1 ? "The only block on this screen." : at === all.length - 1 ? "In front of everything." : at === 0 ? "Behind everything." : `In front of ${at}, behind ${all.length - 1 - at}.` }),
      el("div", { className: "layerActs" },
        button("Forward", "forward", at === all.length - 1, "Ctrl+]"), button("Backward", "backward", at === 0, "Ctrl+["),
        button("To front", "front", at === all.length - 1, "Ctrl+Shift+]"), button("To back", "back", at === 0, "Ctrl+Shift+["))];
  }
  function linkKit(b) {
    const others = mates(b).filter((o) => o !== b);
    if (!others.length) return [
      el("p", { className: "where", textContent: "Linked blocks move together and stay together on every screen size." }),
      act("Link to other blocks", startLinking)];
    return [
      el("p", { className: "where", textContent: `Linked with ${others.map((o) => o.name).join(", ")}. Dragging moves them all. Hold Ctrl to move only this one.` }),
      el("div", { className: "acts" }, act("Add or remove", startLinking), act("Unlink this one", () => { unlink(b); commit(); render(); }),
        ...(others.length > 1 ? [act("Unlink all", () => unlinkSet(b))] : []))];
  }
  // Arrows and chevrons come in four directions; turning one on its side also swaps width and height.
  const TURNS = ["Right", "Down", "Left", "Up"], turnOf = (shape) => /^(arrow|chevron)(Right|Down|Left|Up)$/.exec(shape);
  function turnTo(b, way) {
    const [, family, old] = turnOf(b.shape);
    if (TURNS.indexOf(old) % 2 !== TURNS.indexOf(way) % 2) {
      const r = rect(b);
      setRect(b, { x: r.x + (r.w - r.h) / 2, y: r.y + (r.h - r.w) / 2, w: r.h, h: r.w });
    }
    b.shape = family + way;
  }
  const section = (title, ...kids) => el("section", {}, ...(title ? [el("h2", { textContent: title })] : []), ...kids.filter(Boolean));
  const row = (...kids) => el("div", { className: "row" }, ...kids);

  function drawInspector() {
    const b = block();
    $("#inspector").replaceChildren(...(b ? blockPanel(b) : screenPanel()));
  }

  function screenPanel() {
    const s = screen();
    const name = el("input", { value: s.name, oninput: () => { s.name = Model.clean("name", name.value).trim() || "Screen"; live(); }, onchange: commit });
    return [
      section("Screen", wrap("Name", name)),
      section("Background", ...paintKit(s, "background", "background2")),
      section("", el("div", { className: "acts" }, ...[
        act("Paste block", paste),
        project.screens[0] !== s && act("Open first", () => { project.screens = [s, ...project.screens.filter((x) => x !== s)]; commit(); render(); }),
        project.screens.length > 1 && act("Delete screen", () => { project.screens = project.screens.filter((x) => x !== s); screenId = project.screens[0].id; commit(); render(); toast(`Deleted ${s.name}. Undo brings it back.`); }),
      ].filter(Boolean)), el("p", { className: "hint", textContent: "Select a block to change it." })),
    ];
  }

  function blockPanel(b) {
    const field = b.shape === "field";
    const mine = screen().rules.filter((r) => r.on === b.id);
    const mode = el("div", { className: "seg" }, ...[["Static", false], ["Active", true]].map(([label, on]) => {
      const x = el("button", { textContent: label, onclick: () => { b.active = on; if (on && !mine.length) board.add(b.id); else { commit(); render(); } } });
      x.setAttribute("aria-pressed", b.active === on);
      return x;
    }));
    const pos = (k) => [() => rect(b)[k], (v) => {
      const r = rect(b);
      r[k] = v;
      setRect(b, r);
    }];
    const pin = (label, key, a, z) => {
      const i = el("select", { onchange: () => { setPin(mates(b), key, i.value); commit(); render(); } },
        ...[["start", a], ["center", "Middle"], ["end", z], ["stretch", "Stretch"]].map(([value, textContent]) => el("option", { value, textContent })));
      i.value = b[key];
      return wrap(label, i);
    };
    return [
      section("", text("Name", "name"),
        !field && mode,
        field && choice("People type", "input", [["text", "Anything"], ["email", "An email"], ["password", "A password"]]),
        turnOf(b.shape) && menuOf("Points", turnOf(b.shape)[2], TURNS.map((t) => [t, t]), (v) => turnTo(b, v)),
        check("Hidden at first", "hidden")),
      section("Layer", ...layerKit(b)),
      section("Linked", ...linkKit(b)),
      (field || b.active) && section("Logic",
        el("ul", { className: "sentences" }, ...mine.map((r) => el("li", {}, el("button", { textContent: board.sentence(r), onclick: () => showRule(r.id) })))),
        act("Add a rule", () => showRule(board.add(b.id).id))),
      section("Look",
        text(field ? "Hint inside" : "Text", "text", !field),
        !field && b.shape !== "text" && choice("Icon", "icon", [["none", "None"], ["back", "Back"], ["next", "Next"], ["left", "Arrow left"], ["right", "Arrow right"], ["up", "Arrow up"], ["down", "Arrow down"], ["close", "Close"], ["menu", "Menu"], ["plus", "Plus"], ["check", "Check"]]),
        ...(b.shape === "text" ? [] : paintKit(b, "fill", "fill2")),
        colors(b.icon !== "none" ? "Text and icon color" : "Text color", b.textColor, (c) => (b.textColor = c)),
        row(number("Text size", "fontSize"), b.shape === "text" ? choice("Align", "align", [["left", "Left"], ["center", "Center"], ["right", "Right"]]) : el("span")),
        check("Bold text", "bold"),
        ["square", "field"].includes(b.shape) && range("Round corners", "radius", 80),
        range("Opacity", "opacity", 1)),
      section("Shadow", ...shadowKit(b)),
      section("Motion",
        choice("Animation", "motion", [["none", "None"], ["fade", "Fade in"], ["slide", "Slide up"], ["pop", "Pop in"], ["drop", "Drop and bounce"], ["float", "Float (repeats)"], ["pulse", "Pulse (repeats)"], ["wiggle", "Wiggle (repeats)"], ["spin", "Spin (repeats)"]]),
        b.motion !== "none" && row(number("Seconds", "seconds", null, null, 0.1), number("Wait before", "delay", null, null, 0.1)),
        b.motion !== "none" && act("Try it", tryMotion)),
      section("Place",
        row(number("X", "x", ...pos("x")), number("Y", "y", ...pos("y"))),
        row(number("Width", "w", ...pos("w")), number("Height", "h", ...pos("h"))),
        row(number("Rotate", "angle"), el("span")),
        row(pin("Stick across", "pinX", "Left", "Right"), pin("Stick down", "pinY", "Top", "Bottom")),
        el("p", { className: "hint", textContent: b.link ? "Stick decides where blocks go on bigger or smaller screens. Linked blocks share it." : "Stick decides where the block goes on bigger or smaller screens." })),
      section("", el("div", { className: "acts" }, act("Copy", copy), act("Paste", paste), act("Duplicate", duplicate), act("Delete", remove))),
    ].filter(Boolean);
  }

  let tryout;
  function tryMotion() {
    const b = block(), node = $(`#board [data-id="${b.id}"]`);
    tryout?.cancel();
    const run = (tryout = engine.animate(node, b));
    if (!run) return toast("Your device asks for reduced motion, so animations are off.");
    if (engine.MOTIONS[b.motion].loop) setTimeout(() => run.cancel(), Math.max(3000, b.seconds * 1000));
  }

  // ---------- Block actions ----------
  // Turns rectangles on the current device back into the base size the project is stored in.
  // Takes a block together with everything linked to it, because a linked set stretches as one.
  const AXES = () => [["x", "w", "pinX", stage.W - BASE.w], ["y", "h", "pinY", stage.H - BASE.h]];
  // The box around the rectangles, and the smallest it may get before one of them is under 12 wide or high.
  function spanOf(list, pos, size) {
    const from = Math.min(...list.map(([, r]) => r[pos])), span = Math.max(...list.map(([, r]) => r[pos] + r[size])) - from;
    return { from, span, least: (12 * span) / Math.min(...list.map(([, r]) => r[size])) };
  }
  function setRects(rects) {
    const list = [...rects];
    for (const [pos, size, pin, extra] of AXES()) {
      const { from, span, least } = spanOf(list, pos, size);
      const k = span / Math.max(least, span - extra);
      for (const [b, r] of list) {
        const p = b[pin];
        b[pos] = Model.clean(pos, p === "stretch" ? from + (r[pos] - from) / k : r[pos] - { start: 0, center: extra / 2, end: extra }[p]);
        b[size] = Model.clean(size, p === "stretch" ? r[size] / k : r[size]);
      }
    }
  }
  const rectsOf = (blocks) => new Map(blocks.map((o) => [o, rect(o)]));
  // Changes how blocks stick without moving them on the current device. A narrow block told to stretch on a
  // wide screen can't stay put, as it would vanish on a phone: it keeps its phone size and widens here instead.
  function setPin(blocks, key, value) {
    const rects = rectsOf(blocks), [pos, size, , extra] = AXES().find((a) => a[2] === key);
    const { span, least } = spanOf([...rects], pos, size), keep = value === "stretch" && span - extra < least;
    for (const o of blocks) o[key] = value;
    if (!keep) setRects(rects);
  }
  const setRect = (b, r) => setRects(rectsOf(mates(b)).set(b, r));

  // ---------- Links: blocks that stay together ----------
  let linking = null; // the block others are being linked to
  let pinsBefore = {}; // so a block tapped by mistake gets its own pins back
  function link(b, other) {
    const all = [...new Set([...mates(b), ...mates(other)])], rects = rectsOf(all), id = b.link || other.link || Model.newId("l");
    for (const key of ["pinX", "pinY"]) {
      // Stretching is only kept when all of them stretch: otherwise a cube linked to a wide hill would be pulled out of shape.
      const pin = all.every((o) => o[key] === b[key]) || b[key] !== "stretch" ? b[key] : all.find((o) => o[key] !== "stretch")[key];
      for (const o of all) o[key] = pin;
    }
    for (const o of all) o.link = id;
    setRects(rects);
    const calmed = all.filter((o) => ["pinX", "pinY"].some((key) => pinsBefore[o.id]?.[key] === "stretch" && o[key] !== "stretch"));
    if (calmed.length) toast(`${calmed.map((o) => o.name).join(", ")} won't stretch while linked, so nothing gets pulled out of shape.`);
  }
  // Takes one block out of its set. Everything stays where it is on the screen.
  function unlink(b) {
    const rest = mates(b).filter((o) => o !== b), mine = rectsOf([b]), others = rectsOf(rest);
    b.link = "";
    if (rest.length === 1) rest[0].link = "";
    setRects(mine);
    if (rest.length) setRects(others);
  }
  function toggleLink(id) {
    const b = block(), other = screen().blocks.find((o) => o.id === id);
    if (!b || !other || other === b) return;
    if (b.link && b.link === other.link) {
      unlink(other);
      for (const o of b.link ? [other] : [other, b]) for (const key of ["pinX", "pinY"]) setPin([o], key, pinsBefore[o.id]?.[key] || o[key]);
    } else link(b, other);
    commit();
    render();
  }
  function startLinking() {
    if (!block()) return toast("Select a block first, then link others to it.");
    if (screen().blocks.length < 2) return toast("Add another block first, then link them.");
    if (pointing) stopPointing();
    linking = selected;
    pinsBefore = Object.fromEntries(screen().blocks.map((o) => [o.id, { pinX: o.pinX, pinY: o.pinY }]));
    const w = $("#boardWrap").getBoundingClientRect(), m = $("#mat").getBoundingClientRect();
    if (w.top < m.top - 4 || w.left < m.left - 4 || w.bottom > m.bottom + 4 || w.right > m.right + 4) view.fit = true;
    render();
  }
  function stopLinking() {
    linking = null;
    render();
  }
  function unlinkSet(b) {
    for (const o of mates(b)) unlink(o);
    commit();
    render();
    toast("Unlinked. Undo links them again.");
  }

  function select(id, showEdit) {
    selected = id;
    if (showEdit) document.body.dataset.tab = "edit";
    render();
  }
  function add(kind, x, y) {
    const b = Model.create(kind, 0, 0);
    setRect(b, { x: Math.round(x - b.w / 2), y: Math.round(y - b.h / 2), w: b.w, h: b.h });
    screen().blocks.push(b);
    if (b.active) screen().rules.push(Model.hello(b.id, Model.SHAPES[kind].starts));
    selected = b.id;
    commit();
    render();
  }
  const rulesOf = (id) => screen().rules.filter((r) => r.on === id).map((r) => structuredClone(r));
  // A copied block brings its rules; steps that pointed at the original point at the copy.
  function addCopy(source, rules) {
    const b = Model.block({ ...source, id: null, link: "" });
    const swap = (id) => (id === source.id ? b.id : id);
    screen().blocks.push(b);
    for (const r of rules) screen().rules.push(Model.rule({
      ...r, id: null, on: b.id, tests: r.tests.map((t) => ({ ...t, block: swap(t.block) })),
      then: r.then.map((a) => ({ ...a, target: swap(a.target) })), otherwise: r.otherwise.map((a) => ({ ...a, target: swap(a.target) })),
    }));
    selected = b.id;
    commit();
    render();
  }
  function remove() {
    const b = block();
    if (!b) return;
    if (b.link) unlink(b);
    screen().blocks = screen().blocks.filter((x) => x !== b);
    screen().rules = screen().rules.filter((r) => r.on !== b.id);
    selected = null;
    commit();
    render();
  }
  function duplicate() {
    const b = block();
    if (!b) return;
    addCopy({ ...b, name: b.name + " copy", x: b.x + 16, y: b.y + 16 }, rulesOf(b.id));
  }
  let clipboard = null;
  function copy() {
    const b = block();
    if (!b) return;
    clipboard = { block: { ...b }, rules: rulesOf(b.id), from: screen().id, times: 0 };
    toast(`Copied ${b.name}`);
  }
  function cut() {
    if (!block()) return;
    copy();
    clipboard.from = null; // nothing left underneath, so it pastes back in the same place
    remove();
  }
  function paste() {
    if (!clipboard) return toast("Nothing to paste yet. Select a block and copy it first.");
    // On the same screen each copy steps aside, so it never hides the original.
    if (clipboard.from === screen().id) clipboard.times++;
    else Object.assign(clipboard, { from: screen().id, times: 0 });
    const step = clipboard.times * 16, src = clipboard.block;
    addCopy({ ...src, x: src.x + step, y: src.y + step }, clipboard.rules);
  }
  // Later in the list means further in front. One step forward or backward goes past the next block
  // that actually overlaps this one, so every step can be seen.
  function layer(how) {
    const b = block();
    if (!b) return;
    const all = screen().blocks, at = all.indexOf(b), rest = all.filter((x) => x !== b);
    const p = rect(b);
    const touches = (o) => { const q = rect(o); return p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h; };
    let to = { front: rest.length, back: 0 }[how];
    if (how === "forward") {
      const next = rest.findIndex((o, i) => i >= at && touches(o));
      to = Math.min(rest.length, (next < 0 ? at : next) + 1);
    } else if (how === "backward") {
      const next = rest.findLastIndex((o, i) => i < at && touches(o));
      to = Math.max(0, next < 0 ? at - 1 : next);
    }
    rest.splice(to, 0, b);
    screen().blocks = rest;
    commit();
    render();
  }
  // Dragging a row of the layer list. Rows move with CSS order, so the row under the finger is never rebuilt mid-drag.
  function dragLayer(e, li) {
    if (e.button || busy || (e.pointerType === "touch" && !e.target.closest(".grip"))) return;
    const b = screen().blocks.find((x) => x.id === li.dataset.id), rest = screen().blocks.filter((x) => x !== b).reverse();
    const rows = rest.map((x) => $(`#layerList [data-id="${x.id}"]`)), start = screen().blocks;
    let moved = false;
    const finish = () => { busy = false; li.classList.remove("held"); if (moved) { commit(); render(); } };
    track(e, (ev) => {
      if (!moved && Math.abs(ev.clientY - e.clientY) < 5) return;
      if (!moved) { moved = busy = true; li.classList.add("held"); }
      const pane = li.closest("#layers, #left"), box = pane.getBoundingClientRect();
      if (ev.clientY < box.top + 24) pane.scrollTop -= 10;
      if (ev.clientY > box.bottom - 24) pane.scrollTop += 10;
      const to = rows.filter((r) => { const q = r.getBoundingClientRect(); return q.top + q.height / 2 < ev.clientY; }).length;
      const next = [...rest.slice(0, to), b, ...rest.slice(to)];
      next.forEach((x, i) => (x === b ? li : rows[rest.indexOf(x)]).style.order = i);
      screen().blocks = next.reverse();
      drawBoard();
    }, (ev) => {
      if (ev.type === "pointercancel") screen().blocks = start;
      finish();
    });
  }

  // ---------- Pointer: move, resize, rotate ----------
  function track(e, move, end) {
    const id = e.pointerId;
    const onMove = (ev) => ev.pointerId === id && move(ev);
    const stop = () => {
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", done);
      removeEventListener("pointercancel", done);
    };
    const done = (ev) => {
      if (ev.pointerId !== id) return;
      stop();
      end(ev);
    };
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", done);
    addEventListener("pointercancel", done);
    return stop;
  }
  const toStage = (e) => {
    const r = $("#boardWrap").getBoundingClientRect();
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom };
  };

  function snap(r, moving) {
    const lines = { x: [0, stage.W / 2, stage.W], y: [0, stage.H / 2, stage.H] }, guides = [];
    for (const o of screen().blocks) if (!moving.includes(o)) {
      const q = rect(o);
      lines.x.push(q.x, q.x + q.w / 2, q.x + q.w);
      lines.y.push(q.y, q.y + q.h / 2, q.y + q.h);
    }
    for (const [axis, size] of [["x", "w"], ["y", "h"]]) {
      let best = 6 / zoom, shift = 0, at = null;
      for (const l of lines[axis]) for (const part of [0, 0.5, 1]) {
        const d = l - (r[axis] + r[size] * part);
        if (Math.abs(d) < best) { best = Math.abs(d); shift = d; at = l; }
      }
      if (at !== null) { r[axis] += shift; guides.push({ axis, at }); }
    }
    return guides;
  }

  const onMat = (e) => {
    const r = $("#mat").getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  let overMat = false, spaceHeld = false, abort = null;
  const fingers = new Map();
  const holdSpace = (on) => { spaceHeld = on; $("#mat").classList.toggle("hand", on); };

  function startPan(e, tap) {
    let last = [e.clientX, e.clientY], moved = false;
    const finish = () => { busy = false; abort = null; $("#mat").classList.remove("panning"); };
    busy = true;
    const stop = track(e, (ev) => {
      const dx = ev.clientX - last[0], dy = ev.clientY - last[1];
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      $("#mat").classList.add("panning");
      last = [ev.clientX, ev.clientY];
      panBy(dx, dy);
    }, () => { finish(); if (!moved) tap?.(); });
    abort = () => { stop(); finish(); };
  }

  // Two fingers move and zoom together, whatever is under them.
  function pinchMove(e) {
    if (!fingers.has(e.pointerId)) return;
    const measure = () => {
      const [p, q] = [...fingers.values()];
      return { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, d: Math.hypot(p[0] - q[0], p[1] - q[1]) || 1 };
    };
    if (fingers.size < 2) { fingers.set(e.pointerId, onMat(e)); return; }
    const from = measure();
    fingers.set(e.pointerId, onMat(e));
    const to = measure();
    panBy(to.x - from.x, to.y - from.y);
    zoomTo((zoom * to.d) / from.d, to.x, to.y);
  }
  const lift = (e) => fingers.delete(e.pointerId);
  addEventListener("pointermove", pinchMove);
  addEventListener("pointerup", lift);
  addEventListener("pointercancel", lift);

  $("#mat").addEventListener("wheel", (e) => {
    e.preventDefault();
    if (busy) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.ctrlKey || e.metaKey) zoomTo(zoom * Math.exp(-Math.max(-60, Math.min(60, dy)) * 0.004), ...onMat(e));
    else if (e.shiftKey && !dx) panBy(-dy, 0);
    else panBy(-dx, -dy);
  }, { passive: false });
  $("#mat").addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); }); // no browser autoscroll
  $("#mat").addEventListener("pointerenter", () => (overMat = true));
  $("#mat").addEventListener("pointerleave", () => (overMat = false));
  $("#zoomIn").onclick = () => zoomTo(zoom * 1.25);
  $("#zoomOut").onclick = () => zoomTo(zoom / 1.25);
  $("#zoomFull").onclick = () => zoomTo(1);
  $("#zoomFit").onclick = fitView;
  $("#linkDone").onclick = stopLinking;

  $("#mat").addEventListener("pointerdown", (e) => {
    if (e.target.closest("#zoomBar, #linkBar")) return;
    if (pointing) {
      const id = e.target.closest("#board > *")?.dataset.id, use = pointing;
      stopPointing();
      e.preventDefault();
      if (id) use(id);
      return;
    }
    if (e.pointerType === "touch") {
      fingers.set(e.pointerId, onMat(e));
      if (fingers.size === 2) abort?.(); // a second finger turns a drag into a pinch
      if (fingers.size > 1) return;
    }
    if (e.button > 1 || busy) return;
    if (document.activeElement !== document.body) document.activeElement.blur();
    if (e.button === 1 || spaceHeld) { e.preventDefault(); startPan(e); return; }
    const handle = e.target.closest(".h"), node = e.target.closest("#board > *");
    if (!handle && !node) { startPan(e, () => !linking && selected && select(null)); return; }
    if (linking) { e.preventDefault(); startPan(e, () => node && toggleLink(node.dataset.id)); return; }
    e.preventDefault();
    if (!handle && node.dataset.id !== selected) select(node.dataset.id);
    const b = block(), from = toStage(e), r0 = rect(b), a = (b.angle * Math.PI) / 180;
    const cx = r0.x + r0.w / 2, cy = r0.y + r0.h / 2;
    const starts = rectsOf(mates(b)), before = [...starts.keys()].map((o) => [o, { x: o.x, y: o.y, w: o.w, h: o.h, angle: o.angle }]);
    let moved = false;
    busy = true;
    const stop = track(e, (ev) => {
      const p = toStage(ev), dx = p.x - from.x, dy = p.y - from.y;
      if (!moved && Math.hypot(dx, dy) * zoom < 3) return;
      moved = true;
      let guides = [];
      if (handle?.dataset.turn) {
        let deg = Math.round((Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90);
        if (deg > 180) deg -= 360;
        const near = Math.round(deg / 45) * 45;
        b.angle = Math.abs(deg - near) < 4 ? near : deg;
      } else if (handle) {
        const hx = +handle.dataset.hx, hy = +handle.dataset.hy;
        const lx = dx * Math.cos(a) + dy * Math.sin(a), ly = dy * Math.cos(a) - dx * Math.sin(a);
        let w = Math.max(12, r0.w + hx * lx), h = Math.max(12, r0.h + hy * ly);
        if (ev.shiftKey && hx && hy) { const k = Math.max(w / r0.w, h / r0.h); w = r0.w * k; h = r0.h * k; }
        w = Math.round(w); h = Math.round(h);
        const sx = ((w - r0.w) / 2) * hx, sy = ((h - r0.h) / 2) * hy; // keeps the opposite side still
        const nx = cx + sx * Math.cos(a) - sy * Math.sin(a), ny = cy + sx * Math.sin(a) + sy * Math.cos(a);
        setRects(new Map(starts).set(b, { x: nx - w / 2, y: ny - h / 2, w, h }));
      } else {
        const r = { ...r0, x: Math.round(r0.x + dx), y: Math.round(r0.y + dy) };
        const moving = ev.ctrlKey || ev.metaKey ? [b] : [...starts.keys()];
        if (!ev.altKey) guides = snap(r, moving);
        setRects(new Map([...starts].map(([o, q]) => [o, moving.includes(o) ? { ...q, x: q.x + r.x - r0.x, y: q.y + r.y - r0.y } : q])));
      }
      drawBoard();
      drawSelection(guides);
      drawInspector();
      drawCode();
    }, () => {
      busy = false;
      abort = null;
      if (moved) { commit(); render(); }
    });
    abort = () => { stop(); busy = false; abort = null; for (const [o, was] of before) Object.assign(o, was); render(); };
  });
  $("#mat").addEventListener("dblclick", (e) => {
    if (linking || !block() || !e.target.closest("#board > *, .h")) return;
    document.body.dataset.tab = "edit";
    showSide("design");
    render();
    const t = $("#inspector [data-key=text]");
    t.focus();
    t.select();
  });

  // ---------- Logic ----------
  let pointing = null;
  function point(use) {
    if (linking) stopLinking();
    const w = $("#boardWrap").getBoundingClientRect(), m = $("#mat").getBoundingClientRect();
    if (w.top < m.top - 4 || w.left < m.left - 4 || w.bottom > m.bottom + 4 || w.right > m.right + 4) fitView(); // every block must be in reach
    pointing = use;
    document.body.classList.add("picking");
    toast("Tap a block on the screen. Esc to cancel.");
  }
  function stopPointing() {
    pointing = null;
    toast("");
    document.body.classList.remove("picking");
  }
  const board = LogicBoard({ el, commit, render, live, toast, point, screen, project: () => project, selected: () => selected });
  $("#addRule").onclick = () => showRule(board.add(selected || "").id);
  $("#sideTabs").onclick = (e) => { if (e.target.dataset.sideTab) showSide(e.target.dataset.sideTab); };
  showSide("design");

  // ---------- Tray ----------
  const HOLE = [52, 46];
  function toy(kind) {
    const { label, group, starts, ...d } = Model.SHAPES[kind];
    const k = Math.min(42 / d.w, 38 / d.h);
    const b = Model.block({ shape: kind, ...d, active: false, text: "", h: d.h * k, w: d.w * k, radius: ["button", "field"].includes(kind) ? 5 : (d.radius || 0) * k });
    if (kind === "text") Object.assign(b, { text: "Aa", w: 50, h: 40, textColor: "#FFFFFF", fontSize: 32 });
    if (kind === "button" || kind === "back") Object.assign(b, { fill: "#F79AC0", textColor: "#20264D" });
    const node = engine.paint(b);
    if (kind === "field") node.firstChild.tabIndex = -1;
    Object.assign(node.style, { width: b.w + "px", height: b.h + "px", left: (HOLE[0] - b.w) / 2 + "px", top: (HOLE[1] - b.h) / 2 + "px" });
    return node;
  }
  let group;
  for (const kind in Model.SHAPES) {
    if (Model.SHAPES[kind].group !== group) $("#tray").append(el("h3", { textContent: (group = Model.SHAPES[kind].group) }));
    const cut = toy(kind), piece = toy(kind);
    cut.classList.add("cut");
    piece.classList.add("toy");
    for (const n of [cut, piece]) { n.inert = true; n.setAttribute("aria-hidden", "true"); }
    const hole = el("span", { className: "hole" }, cut, piece);
    const slot = el("button", { className: "slot" }, hole, Model.SHAPES[kind].label);
    let dragged = false;
    slot.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      dragged = false;
      let ghost;
      const sx = e.clientX, sy = e.clientY;
      track(e, (ev) => {
        if (!ghost) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
          dragged = true;
          ghost = engine.paint(Model.create(kind, 0, 0));
          ghost.id = "ghost";
          const { w, h } = Model.SHAPES[kind];
          Object.assign(ghost.style, { position: "fixed", left: 0, top: 0, width: w + "px", height: h + "px" });
          document.body.append(ghost);
          slot.classList.add("out");
        }
        const { w, h } = Model.SHAPES[kind];
        ghost.style.transform = `translate(${ev.clientX - w / 2}px, ${ev.clientY - h / 2}px) scale(${zoom})`;
      }, (ev) => {
        slot.classList.remove("out");
        if (!ghost) return;
        ghost.remove();
        const m = $("#mat").getBoundingClientRect();
        if (ev.type === "pointerup" && ev.clientX > m.left && ev.clientX < m.right && ev.clientY > m.top && ev.clientY < m.bottom) {
          const p = toStage(ev);
          add(kind, Math.min(stage.W, Math.max(0, p.x)), Math.min(stage.H, Math.max(0, p.y)));
        }
      });
    });
    slot.addEventListener("click", () => {
      if (dragged) { dragged = false; return; }
      const n = screen().blocks.length % 6;
      add(kind, stage.W / 2 + n * 12, stage.H / 2 + n * 12);
    });
    $("#tray").append(slot);
  }

  // ---------- Play: runs the exported file itself ----------
  function fitPlayer() {
    if ($("#player").hidden) return;
    const box = $("#player"), f = box.firstElementChild;
    const small = box.clientWidth <= 640 && device === "phone";
    const [w, h] = small ? [box.clientWidth, box.clientHeight] : DEVICES[device];
    const room = small ? 0 : 24, k = Math.min(1, (box.clientWidth - room * 2) / w, (box.clientHeight - room * 2) / h);
    Object.assign(f.style, { width: w + "px", height: h + "px", transform: `scale(${k})`, left: (box.clientWidth - w * k) / 2 + "px", top: (box.clientHeight - h * k) / 2 + "px", borderRadius: small ? 0 : "" });
  }
  function play(on) {
    $("#player").hidden = !on;
    document.body.classList.toggle("playing", on);
    $("#play").textContent = on ? "Stop" : "Play";
    fitPlayer();
    $("#player iframe").srcdoc = on ? Codegen.html(project, screen().id) : "";
  }

  // ---------- Files ----------
  function download(name, content, type) {
    const a = el("a", { href: URL.createObjectURL(new Blob([content], { type })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast(`Downloaded ${name}`);
  }
  function replaceProject(next, message) {
    commit();
    project = next;
    screenId = project.screens[0].id;
    selected = null;
    commit();
    render();
    toast(message);
  }
  const slug = () => project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-app";
  const menu = {
    html: () => download(slug() + ".html", Codegen.html(project), "text/html"),
    dart: () => download("main.dart", Codegen.text(Codegen.flutter(project)), "text/plain"),
    save: () => download(slug() + ".json", JSON.stringify(project, null, 2), "application/json"),
    open: () => $("#file").click(),
    new: () => replaceProject(Model.blank(), "New project. Undo brings the old one back."),
    demo: () => replaceProject(Model.starter(), "Login demo loaded. Undo brings the old one back."),
  };
  $("#menu").addEventListener("click", (e) => { const k = e.target.dataset.do; if (k) { $("#menu").open = false; menu[k](); } });
  addEventListener("pointerdown", (e) => { if (!e.target.closest("#menu")) $("#menu").open = false; });
  $("#file").onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try { replaceProject(Model.normalize(JSON.parse(await f.text())), `Opened ${f.name}`); }
    catch { toast("That file is not an Easy Screeny project. Pick a .json file saved from here."); }
  };

  // ---------- Buttons and keys ----------
  $("#undo").onclick = undo;
  $("#redo").onclick = redo;
  $("#play").onclick = () => play($("#player").hidden);
  $("#projectName").oninput = (e) => { project.name = Model.clean("name", e.target.value) || "My app"; drawCode(); };
  $("#projectName").onchange = () => { commit(); render(); };
  $("#devices").onclick = (e) => { if (e.target.dataset.device) { device = e.target.dataset.device; view.fit = true; render(); fitPlayer(); } };
  $("#langs").onclick = (e) => { if (e.target.dataset.lang) { lang = e.target.dataset.lang; render(); } };
  $("#tabs").onclick = (e) => { if (e.target.dataset.tab) { fullCode(false); document.body.dataset.tab = e.target.dataset.tab; render(); } };
  $("#addScreen").onclick = () => {
    const s = Model.screen(`Screen ${project.screens.length + 1}`, "#FFFFFF");
    project.screens.push(s);
    screenId = s.id;
    selected = null;
    commit();
    render();
  };
  $("#lines").onclick = (e) => {
    const id = e.target.closest("[data-id]")?.dataset.id;
    const s = id && project.screens.find((x) => x.blocks.some((b) => b.id === id));
    if (s && !getSelection().toString()) { screenId = s.id; select(id); }
  };
  function foldCode(folded) {
    $("#code").classList.toggle("folded", folded);
    $("#fold").textContent = folded ? "Show code" : "Hide code";
    $("#fold").setAttribute("aria-expanded", !folded);
  }
  function fullCode(on) {
    if (on) foldCode(false);
    $("#code").classList.toggle("full", on);
    $("#codeFull").setAttribute("aria-pressed", on);
    $("#codeFull").title = on ? "Exit full screen (Esc)" : "Full screen code";
    $("#codeFull").setAttribute("aria-label", on ? "Exit full screen code" : "Full screen code");
  }
  $("#fold").onclick = () => { const folded = !$("#code").classList.contains("folded"); fullCode(false); foldCode(folded); };
  $("#codeFull").onclick = () => fullCode(!$("#code").classList.contains("full"));

  // Code panel height: a personal preference, so it is kept apart from the project.
  const HEIGHT_KEY = KEY + "-code-height";
  function codeHeight(px) {
    if (px) px = Math.round(Math.min(innerHeight - ($("#tabs").offsetHeight ? 226 : 176), Math.max(110, px)));
    px ? document.body.style.setProperty("--code-h", px + "px") : document.body.style.removeProperty("--code-h");
    return px;
  }
  function keepHeight(px) {
    try { px ? localStorage.setItem(HEIGHT_KEY, px) : localStorage.removeItem(HEIGHT_KEY); } catch {}
  }
  try { codeHeight(Number(localStorage.getItem(HEIGHT_KEY)) || 0); } catch {}
  $("#codeGrip").addEventListener("pointerdown", (e) => {
    if (e.button) return;
    e.preventDefault();
    const from = $("#code").offsetHeight;
    let height = 0;
    document.body.classList.add("resizing");
    $("#codeGrip").classList.add("on");
    track(e, (ev) => { if (height || Math.abs(ev.clientY - e.clientY) > 2) height = codeHeight(from + e.clientY - ev.clientY); }, () => {
      document.body.classList.remove("resizing");
      $("#codeGrip").classList.remove("on");
      if (height) keepHeight(height);
    });
  });
  $("#codeGrip").addEventListener("dblclick", () => { codeHeight(0); keepHeight(0); });
  $("#codeGrip").addEventListener("keydown", (e) => {
    const d = { ArrowUp: 24, ArrowDown: -24 }[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation(); // the arrows would also move the selected block
    keepHeight(codeHeight($("#code").offsetHeight + d));
  });
  // Browsers only offer the clipboard API on secure pages, so plain http (a phone on the local network) needs the older way.
  async function copyText(value) {
    try { await navigator.clipboard.writeText(value); return true; } catch {}
    const t = el("textarea", { value, style: { position: "fixed", opacity: 0 } });
    document.body.append(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    return ok;
  }
  $("#copy").onclick = async () => {
    const js = lang === "js";
    const ok = await copyText(js ? Codegen.html(project) : Codegen.text(Codegen.flutter(project)));
    toast(!ok ? "The browser blocked copying. Use File to download the code instead." : js ? "Copied the full web page" : "Copied main.dart");
  };
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if (pointing) stopPointing(); else if (linking) stopLinking(); else if (!$("#player").hidden) play(false); else if ($("#code").classList.contains("full")) fullCode(false); else if (selected) select(null); return; }
    if (!$("#player").hidden || busy) return;
    const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
    // Undo and redo work everywhere, also while a settings field has the cursor.
    if (mod && !e.altKey && (key === "z" || key === "y")) {
      e.preventDefault();
      document.activeElement.blur(); // finishes the edit in progress, so it becomes one undo step
      key === "y" || e.shiftKey ? redo() : undo();
      return;
    }
    if ($("#code").classList.contains("full")) return; // the canvas is covered, so its keys would change things unseen
    // Text being edited, or selected in the code panel, keeps the browser's own copy and paste.
    const typing = e.target.closest("textarea, input:not([type=range], [type=checkbox], [type=color])");
    if (mod && !e.shiftKey && !e.altKey && !typing && ["c", "x", "v"].includes(key)) {
      if (key !== "v" && (!block() || getSelection().toString())) return;
      e.preventDefault();
      ({ c: copy, x: cut, v: paste })[key]();
      return;
    }
    if (e.target.closest("input, textarea, select")) return;
    if (key === " " && overMat) { e.preventDefault(); holdSpace(true); return; }
    if (!mod && ["+", "=", "-", "0", "1"].includes(key)) {
      e.preventDefault();
      key === "0" ? fitView() : key === "1" ? zoomTo(1) : zoomTo(key === "-" ? zoom / 1.25 : zoom * 1.25);
      return;
    }
    if (mod && !e.altKey && block() && (["[", "]", "{", "}"].includes(key) || ["BracketLeft", "BracketRight"].includes(e.code))) {
      e.preventDefault();
      const up = key === "]" || key === "}" || (key !== "[" && key !== "{" && e.code === "BracketRight");
      layer(up ? (e.shiftKey ? "front" : "forward") : e.shiftKey ? "back" : "backward");
      return;
    }
    const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key], b = block();
    if (mod && key === "d" && b) duplicate();
    else if (mod && key === "g" && b) { if (!e.shiftKey) linking ? stopLinking() : startLinking(); else if (b.link) unlinkSet(b); }
    else if ((key === "delete" || key === "backspace") && b) remove();
    else if (step && b && !e.target.closest("#lines")) { const k = e.shiftKey ? 10 : 1; for (const o of mates(b)) { o.x = Model.clean("x", o.x + step[0] * k); o.y = Model.clean("y", o.y + step[1] * k); } commit(); render(); }
    else return;
    e.preventDefault();
  });
  addEventListener("keyup", (e) => { if (e.key === " " && spaceHeld) { e.preventDefault(); holdSpace(false); } });
  addEventListener("blur", () => holdSpace(false));
  new ResizeObserver(() => { drawBoard(); fitPlayer(); }).observe($("#mat"));
  addEventListener("resize", fitPlayer);
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
  render();
})();
