const test = require("node:test");
const assert = require("node:assert");
const { EasyScreeny } = require("../public/runtime.js");
global.EasyScreeny = EasyScreeny;
const { Model } = require("../public/model.js");
const { Codegen } = require("../public/codegen.js");

const scripts = (html) => html.match(/<script>([\s\S]*?)<\/script>/g);

test("exported web app is valid JavaScript", () => {
  const [s] = scripts(Codegen.html(Model.starter()));
  new Function(s.slice(8, -9));
});

test("awkward text cannot break out of the generated code", () => {
  const p = Model.starter();
  p.name = "</title><script>x";
  const b = p.screens[0].blocks[0];
  b.name = "</script> *!";
  b.text = "it's $5 \\ \"ok\"\n</script><!--<script>";
  const html = Codegen.html(p);
  assert.equal(scripts(html).length, 1);
  new Function(scripts(html)[0].slice(8, -9));
  assert.ok(Codegen.text(Codegen.flutter(p)).includes(String.raw`'it\'s \$5 \\ "ok"\n</script><!--<script>'`));
});

test("opened files are cleaned", () => {
  const p = Model.normalize({ screens: [{ name: "A\nB", background: "red;x", blocks: [{ shape: "evil", fill: "url(x)", w: "NaN", name: "a\nb", id: "x');" }] }] });
  const b = p.screens[0].blocks[0];
  assert.equal(p.screens[0].name, "A B");
  assert.equal(p.screens[0].background, "#FFFFFF");
  assert.deepEqual([b.shape, b.fill, b.w, b.name], ["square", "#F4583E", 100, "a b"]);
  assert.match(b.id, /^[a-z0-9]+$/i);
  assert.throws(() => Model.normalize({}));
});

test("links to deleted screens are dropped", () => {
  const p = Model.starter();
  p.screens.pop();
  assert.ok(!Codegen.text(Codegen.jsApp(p)).includes("my.goTo("));
  assert.ok(!Codegen.text(Codegen.flutter(p)).includes("my.goTo("));
});

test("pins adapt a block to other screen sizes", () => {
  const { place, stageSize } = EasyScreeny(null);
  const b = { x: 20, y: 700, w: 350, h: 100 };
  assert.deepEqual(place(b, 390, 844), { x: 20, y: 700, w: 350, h: 100 });
  assert.equal(place({ ...b, pinX: "stretch" }, 1280, 844).w, 1240);
  assert.equal(place({ ...b, pinY: "end" }, 390, 1000).y, 856);
  assert.equal(stageSize([b], 195, 200).scale, 0.5);
  assert.equal(stageSize([b], 390, 300).H, 800);
});

test("own colors are read in any common form and cleaned", () => {
  assert.equal(Model.hex("1fa971"), "#1FA971");
  assert.equal(Model.hex(" #1a7 "), "#11AA77");
  assert.equal(Model.hex("red"), null);
  const p = Model.normalize({ screens: [{}], palette: ["#abc", "url(x)", "#AABBCC", 5] });
  assert.deepEqual(p.palette, ["#AABBCC"]);
  assert.deepEqual(Model.normalize({ screens: [{}] }).palette, []);
});

test("a rule becomes readable code in both languages", () => {
  const p = Model.starter();
  assert.ok(Codegen.text(Codegen.jsApp(p)).includes(`// When Sign in button is tapped
app.tapped("login", "signin", (my) => {
  if (my.isEmail("email") && my.isFilled("password")) {
    my.goTo("home");
  } else {
    my.say("Type your email and password first");
    my.play("cube", "wiggle");
  }
});`));
  const dart = Codegen.text(Codegen.flutter(p));
  assert.ok(dart.includes("if (my.isEmail('email') && my.isFilled('password')) {\n      my.goTo(const ScreenHome());"));
  assert.ok(dart.includes(String.raw`RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')`));
});

test("older projects keep their tap actions as rules", () => {
  const p = Model.normalize({ screens: [{ blocks: [{ id: "a", active: true, action: "say", message: "Hi" }, { id: "b", active: true, action: "none" }] }] });
  assert.deepEqual(p.screens[0].rules.map((r) => [r.on, r.then]), [["a", [{ do: "say", target: "", value: "Hi" }]]]);
  assert.equal(Model.normalize(JSON.parse(JSON.stringify(p))).screens[0].rules.length, 1);
});

test("unfinished or broken rules are left out", () => {
  const p = Model.normalize({ screens: [{ blocks: [{ id: "a", active: true }], rules: [
    null, { on: "gone", then: [{ do: "say", value: "x" }] }, { on: "a", then: [{ do: "show", target: "gone" }] },
    { on: "a", tests: [{ block: "gone" }], then: [{ do: "evil", value: "still a message" }] },
  ] }] });
  const code = Codegen.text(Codegen.jsApp(p));
  assert.equal(code.match(/app\.tapped/g).length, 1);
  assert.ok(code.includes('my.say("still a message")') && !code.includes("gone"));
});

test("every shape and icon the editor offers can be drawn", () => {
  const { FACES, ICONS } = EasyScreeny(null);
  const plain = ["square", "circle", "semicircle", "text", "field"];
  for (const shape in FACES) assert.equal(Model.block({ shape }).shape, shape);
  for (const icon in ICONS) assert.equal(Model.block({ icon }).icon, icon);
  for (const kind in Model.SHAPES) {
    const { shape } = Model.create(kind, 0, 0);
    assert.ok(plain.includes(shape) || FACES[shape], kind);
  }
  for (const [name, faces] of Object.entries(FACES)) for (const p of faces.flatMap((f) => f.points)) {
    assert.ok([2, 6].includes(p.length) && p.every((v) => v >= 0 && v <= 1), name);
  }
});

test("gradients, shadows, icons and going back reach both languages", () => {
  const p = Model.normalize({ screens: [{ id: "a", background: "#FFFFFF", background2: "#000000", gradient: "down", blocks: [
    { id: "b", name: "Back", shape: "heart", active: true, icon: "back", fill: "#112233", fill2: "#445566", gradient: "rise", shadow: true, shadowY: 6, shadowOpacity: 0.5, shadowColor: "#ABCDEF" },
  ], rules: [{ on: "b", then: [{ do: "goBack" }] }] }] });
  const js = Codegen.text(Codegen.jsApp(p)), dart = Codegen.text(Codegen.flutter(p));
  for (const part of ['{ fill: "#FFFFFF", fill2: "#000000", gradient: "down" }', 'gradient: "rise"', 'icon: "back"', "shadowY: 6", "my.goBack();", 'name: "Back"']) assert.ok(js.includes(part), part);
  for (const part of ["blend: const Blend(Way.down, Color(0xFF000000))", "blend: const Blend(Way.rise, Color(0xFF445566))", "icon: Glyph.back", "Drop(Offset(0, 6), 12, Color(0x80ABCDEF))", "my.goBack();", "Kind.heart: <Face>["]) assert.ok(dart.includes(part), part);
  assert.ok(!dart.includes("Kind.cloud"), "unused shapes are left out");
});

test("bad gradient and shadow values are cleaned", () => {
  const p = Model.normalize({ screens: [{ gradient: "x", background2: "url(x)", blocks: [{ gradient: "toString", fill2: "red", shadowColor: ");x", shadowBlur: 1e9, icon: "evil" }] }] });
  const s = p.screens[0], b = s.blocks[0];
  assert.deepEqual([s.gradient, s.background2, b.gradient, b.fill2, b.shadowColor, b.shadowBlur, b.icon], ["none", "#FFC22E", "none", "#FFC22E", "#20264D", 200, "none"]);
});

test("linked blocks keep their arrangement on every screen size", () => {
  const { place, stageSize } = EasyScreeny(null);
  const make = (pinX) => Model.normalize({ screens: [{ blocks: [
    { id: "a", x: 20, y: 100, w: 100, h: 50, link: "l1", pinX }, { id: "b", x: 140, y: 100, w: 50, h: 50, link: "l1", pinX: "end" }, { id: "c", link: "l2" },
  ] }] });
  for (const pinX of ["start", "center", "end"]) {
    const { blocks } = make(pinX).screens[0], [a, b] = blocks.map((o) => place(o, 1280, 800, blocks));
    assert.deepEqual([b.x - a.x, a.w, b.w], [120, 100, 50]);
  }
  const p = make("stretch"), { blocks } = p.screens[0], [a, b] = blocks.map((o) => place(o, 390 + 170, 844, blocks));
  assert.deepEqual([a.x, a.w, b.x, b.w], [20, 200, 260, 100]);
  assert.equal(blocks[2].link, "", "a link with one block is dropped");
  assert.equal(stageSize(blocks, 390, 100).H, 150);
  assert.ok(Codegen.text(Codegen.jsApp(p)).includes('link: "l1"') && Codegen.text(Codegen.flutter(p)).includes("link: 'l1',"));
});
