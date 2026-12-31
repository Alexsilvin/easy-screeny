// The Logic tab: every rule of the open screen as a plain sentence. Clicking one opens it for editing.
// It only edits rules; the editor passes in what it needs and is told when something changed.
function LogicBoard(ctx) {
  const { el, commit, render, toast } = ctx;
  const list = document.querySelector("#rules");
  let opened = null;
  const isField = (b) => b?.shape === "field";
  const find = (id) => ctx.screen().blocks.find((b) => b.id === id);
  const save = () => { commit(); render(); };

  const ACTIONS = [["say", "show a message"], ["goTo", "go to a screen"], ["goBack", "go back"], ["show", "show a block"], ["hide", "hide a block"],
    ["toggle", "show or hide"], ["play", "animate a block"], ["setText", "change the text of"], ["setColor", "change the color of"]];
  const FIELD_TESTS = [["filled", "is filled in"], ["empty", "is empty"], ["email", "is an email"], ["equals", "is exactly"]];
  const BLOCK_TESTS = [["shown", "is showing"], ["hidden", "is hidden"]];
  const MOVES = [["wiggle", "wiggle"], ["pulse", "pulse"], ["float", "float"], ["spin", "spin"], ["pop", "pop in"], ["drop", "drop"], ["slide", "slide up"], ["fade", "fade in"]];

  function pick(label, value, options, change) {
    const s = el("select", { onchange: () => { change(s.value); save(); } });
    const known = options.some(([v]) => v === value);
    if (!known) s.append(el("option", { value: value || "?", textContent: "choose…", disabled: true }));
    s.append(...options.map(([v, textContent]) => el("option", { value: v, textContent })));
    s.value = known ? value : value || "?";
    s.classList.toggle("todo", !known);
    s.setAttribute("aria-label", label);
    return s;
  }
  // A block can be chosen from the list, or by pointing at it on the screen.
  function pickBlock(label, value, change, blocks = ctx.screen().blocks) {
    const s = pick(label, value, blocks.map((b) => [b.id, b.name]), change);
    const aim = el("button", { className: "aim", title: "Point at it on the screen", onclick: () => ctx.point((id) => { change(id); save(); }) });
    aim.setAttribute("aria-label", label + ": point at it on the screen");
    return el("span", { className: "pair" }, s, aim);
  }
  function type(label, value, change, props = {}) {
    const i = el("input", { value, ...props, oninput: () => { change(i.value); ctx.live(); summaries(); }, onchange: commit });
    i.setAttribute("aria-label", label);
    return i;
  }
  const cross = (label, fn) => {
    const b = el("button", { className: "cross", textContent: "×", title: label, onclick: () => { fn(); save(); } });
    b.setAttribute("aria-label", label);
    return b;
  };
  const plus = (text, fn) => el("button", { className: "plus", textContent: text, onclick: () => { fn(); save(); } });
  const step = (...kids) => el("div", { className: "step" }, ...kids.filter(Boolean));
  const part = (title, ...kids) => el("div", { className: "part" }, el("b", { textContent: title }), ...kids.filter(Boolean));

  function whenPart(rule) {
    const options = [["", "this screen opens"], ...ctx.screen().blocks.map((b) => [b.id, `${b.name} ${isField(b) ? "changes" : "is tapped"}`])];
    const change = (id) => {
      rule.on = id;
      const b = find(id);
      if (b && !isField(b)) b.active = true;
    };
    const s = pick("When", rule.on, options, change);
    const aim = el("button", { className: "aim", title: "Point at it on the screen", onclick: () => ctx.point((id) => { change(id); save(); }) });
    aim.setAttribute("aria-label", "When: point at a block on the screen");
    const b = find(rule.on);
    return part("When", step(el("span", { className: "pair" }, s, aim)),
      rule.on === "" && step("after", type("Seconds to wait", rule.seconds, (v) => { rule.seconds = Math.min(600, Math.max(0, Number(v) || 0)); }, { type: "number", min: 0, step: 0.5, className: "short" }), "seconds"),
      b && !isField(b) && !b.active && el("p", { className: "note" }, "This block is static, so the rule is asleep. ",
        el("button", { className: "plus", textContent: "Make it active", onclick: () => { b.active = true; save(); } })));
  }

  function ifPart(rule) {
    if (!rule.tests.length) return null;
    return part("If", ...rule.tests.map((t, i) => {
      const b = find(t.block);
      const choose = (id) => {
        t.block = id;
        const options = isField(find(id)) ? FIELD_TESTS : BLOCK_TESTS;
        if (!options.some(([v]) => v === t.is)) t.is = options[0][0];
      };
      return step(i > 0 && "and", pickBlock("If", t.block, choose),
        b && pick("Question", t.is, isField(b) ? FIELD_TESTS : BLOCK_TESTS, (v) => (t.is = v)),
        b && t.is === "equals" && type("Exact text", t.value, (v) => (t.value = v), { placeholder: "text" }),
        cross("Remove this question", () => rule.tests.splice(i, 1)),
        b?.input === "password" && t.is === "equals" && el("p", { className: "note", textContent: "Anyone can read this in the code, so never put a real password here." }));
    }), plus("Add a question", () => rule.tests.push(newTest())));
  }
  const newTest = () => {
    const b = ctx.screen().blocks.find(isField) || ctx.screen().blocks[0];
    return Model.test({ block: b?.id, is: isField(b) ? "filled" : "shown" });
  };

  function doPart(title, steps) {
    return part(title, ...steps.map((a, i) => {
      const change = (v) => {
        const target = Model.NEEDS_BLOCK.includes(v) && find(a.target) ? a.target : "";
        steps[i] = Model.action({ do: v, target, value: v === "setText" || v === "say" ? "Hello!" : "" });
      };
      return step(pick("Do", a.do, ACTIONS, change),
        a.do === "goTo" && pick("Screen", a.target, ctx.project().screens.map((s) => [s.id, s.name]), (v) => (a.target = v)),
        Model.NEEDS_BLOCK.includes(a.do) && pickBlock("Block", a.target, (v) => (a.target = v)),
        a.do === "play" && pick("Animation", a.value, MOVES, (v) => (a.value = v)),
        a.do === "setText" && "to",
        ["say", "setText"].includes(a.do) && type("Words", a.value, (v) => (a.value = v), { placeholder: "words", className: "wide" }),
        a.do === "setColor" && type("Color", a.value, (v) => (a.value = Model.hex(v) || a.value), { type: "color" }),
        cross("Remove this step", () => steps.splice(i, 1)));
    }), plus(steps.length ? "Add a step" : "Do something", () => steps.push(Model.action({ do: "say", value: "Hello!" }))));
  }

  // ---------- Sentences ----------
  function parts(rule) {
    const name = (id) => find(id)?.name ?? "…";
    const does = (steps) => steps.map((a) => ({
      say: `say “${a.value}”`, goTo: `go to ${ctx.project().screens.find((s) => s.id === a.target)?.name ?? "…"}`, goBack: "go back",
      show: `show ${name(a.target)}`, hide: `hide ${name(a.target)}`, toggle: `show or hide ${name(a.target)}`,
      play: `animate ${name(a.target)}`, setText: `change ${name(a.target)} to “${a.value}”`, setColor: `change the color of ${name(a.target)}`,
    })[a.do]).join(", then ") || "do nothing yet";
    const asks = rule.tests.map((t) =>
      `${name(t.block)} ${[...FIELD_TESTS, ...BLOCK_TESTS].find(([v]) => v === t.is)[1]}${t.is === "equals" ? ` “${t.value}”` : ""}`).join(" and ");
    const then = does(rule.then);
    return [Codegen.when(ctx.screen(), rule), !asks ? then[0].toUpperCase() + then.slice(1) + "."
      : `If ${asks}, ${then}.${rule.otherwise.length ? ` Otherwise, ${does(rule.otherwise)}.` : ""}`];
  }
  const sentence = (rule) => parts(rule).join(": ");
  const write = (summary, rule) => {
    const [when, rest] = parts(rule);
    summary.replaceChildren(el("strong", { textContent: when }), el("span", { textContent: rest }));
  };
  function summaries() {
    for (const rule of ctx.screen().rules) write(list.querySelector(`[data-rule="${rule.id}"] .summary`), rule);
  }

  function form(rule) {
    const asking = rule.tests.length > 0;
    return el("div", { className: "form" }, ...[
      whenPart(rule), ifPart(rule), doPart("Do", rule.then), asking && doPart("Otherwise", rule.otherwise),
      !asking && plus("Only if something is true", () => rule.tests.push(newTest())),
      el("div", {}, el("button", { className: "quiet", textContent: "Delete rule", onclick: () => {
        ctx.screen().rules = ctx.screen().rules.filter((r) => r !== rule);
        save();
        toast("Rule deleted. Undo brings it back.");
      } })),
    ].filter(Boolean));
  }

  function draw() {
    const controls = () => [...list.querySelectorAll("select, input, button")];
    const hadFocus = controls().indexOf(document.activeElement);
    const { rules, name } = ctx.screen();
    document.querySelector("#logicTitle").textContent = `Logic of ${name}`;
    list.replaceChildren(...rules.map((rule) => {
      const isOpen = rule.id === opened;
      const summary = el("button", { className: "summary", onclick: () => { opened = isOpen ? null : rule.id; draw(); } });
      summary.setAttribute("aria-expanded", isOpen);
      write(summary, rule);
      const item = el("li", { className: "rule", data: { rule: rule.id } }, summary);
      if (isOpen) item.append(form(rule));
      item.classList.toggle("mine", !!rule.on && rule.on === ctx.selected());
      return item;
    }));
    if (!rules.length) list.append(el("li", { className: "hint", textContent: "No rules here yet. A rule says what happens, like: when a button is tapped, go to another screen." }));
    if (hadFocus >= 0) controls()[hadFocus]?.focus({ preventScroll: true });
  }

  function add(blockId) {
    const b = find(blockId);
    if (b && !isField(b)) b.active = true;
    const rule = Model.hello(b ? b.id : "");
    ctx.screen().rules.push(rule);
    save();
    return rule;
  }
  return { draw, add, sentence, open: (id) => (opened = id) };
}
