// Turns a project into source code. Both generators return lines of { text, id },
// where id is the block a line belongs to, so the editor can highlight it.
const Codegen = (() => {
  const js = (v) => JSON.stringify(v).replace(/<\//g, "<\\/").replace(/<!--/g, "<\\!--").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const comment = (s) => s.replace(/<\//g, "< /").replace(/<!--/g, "< !--");
  const usesFill = (b) => b.shape !== "text";
  const hasIcon = (b) => b.icon !== "none" && !["text", "field"].includes(b.shape);

  // ---------- Rules ----------
  // Unfinished steps (nothing chosen yet, or the chosen block was deleted) are left out of the code.
  function ready(project, screen, rule) {
    const find = (id) => screen.blocks.find((b) => b.id === id);
    const on = rule.on && find(rule.on), field = on?.shape === "field";
    if (rule.on && (!on || (!field && !on.active))) return null;
    const tests = rule.tests.filter((t) => {
      const b = find(t.block);
      return b && (b.shape === "field") !== ["shown", "hidden"].includes(t.is);
    });
    const usable = (a) =>
      a.do === "goBack" ? true : a.do === "say" ? a.value : a.do === "goTo" ? project.screens.some((s) => s.id === a.target) : find(a.target);
    const then = rule.then.filter(usable), otherwise = tests.length ? rule.otherwise.filter(usable) : [];
    if (!then.length && !otherwise.length) return null;
    return { rule, on, event: !rule.on ? "opened" : field ? "changed" : "tapped", tests, then, otherwise };
  }
  const readyRules = (project, screen) => screen.rules.map((r) => ready(project, screen, r)).filter(Boolean);
  const rewritten = (project, screen, kind) =>
    new Set(readyRules(project, screen).flatMap((r) => [...r.then, ...r.otherwise]).filter((a) => a.do === kind).map((a) => a.target));
  function when(screen, rule) {
    if (!rule.on) return rule.seconds ? `When this screen has been open for ${rule.seconds} seconds` : "When this screen opens";
    const b = screen.blocks.find((x) => x.id === rule.on);
    return `When ${b?.name ?? "a block"} ${b?.shape === "field" ? "changes" : "is tapped"}`;
  }
  const ASK = { filled: "isFilled", empty: "isEmpty", email: "isEmail", equals: "isExactly", shown: "isShown", hidden: "isHidden" };
  // Both languages share this shape; str and act write the parts that differ.
  function body(r, str, act, pad) {
    const calls = (list, p) => list.map((a) => p + act(a));
    if (!r.tests.length) return calls(r.then, pad);
    const ask = r.tests.map((t) => `my.${ASK[t.is]}(${str(t.block)}${t.is === "equals" ? ", " + str(t.value) : ""})`).join(" && ");
    return [`${pad}if (${ask}) {`, ...calls(r.then, pad + "  "),
      ...(r.otherwise.length ? [`${pad}} else {`, ...calls(r.otherwise, pad + "  ")] : []), `${pad}}`];
  }

  // ---------- JavaScript ----------
  function options(project, screen, b) {
    const o = { x: b.x, y: b.y, w: b.w, h: b.h };
    if (usesFill(b)) o.fill = b.fill;
    if (usesFill(b) && b.gradient !== "none") { o.fill2 = b.fill2; o.gradient = b.gradient; }
    if (hasIcon(b)) o.icon = b.icon;
    if (b.radius && ["square", "field"].includes(b.shape)) o.radius = b.radius;
    if (b.text) o.text = b.text;
    if (b.text || hasIcon(b) || b.shape === "field" || rewritten(project, screen, "setText").has(b.id)) {
      o.textColor = b.textColor; o.fontSize = b.fontSize;
      if (b.bold) o.bold = true;
      if (b.align !== "center" && b.shape !== "field") o.align = b.align;
    }
    if (b.shape === "field" && b.input !== "text") o.input = b.input;
    if (b.angle) o.angle = b.angle;
    if (b.opacity !== 1) o.opacity = b.opacity;
    if (b.shadow) Object.assign(o, { shadow: true, shadowX: b.shadowX, shadowY: b.shadowY, shadowBlur: b.shadowBlur, shadowColor: b.shadowColor, shadowOpacity: b.shadowOpacity });
    if (b.pinX !== "center") o.pinX = b.pinX;
    if (b.pinY !== "start") o.pinY = b.pinY;
    if (b.link) o.link = b.link;
    if (b.motion !== "none") { o.motion = b.motion; o.seconds = b.seconds; if (b.delay) o.delay = b.delay; }
    if (b.active && b.shape !== "field") { o.active = true; if (!b.text) o.name = b.name; }
    if (b.hidden) o.hidden = true;
    return o;
  }
  function jsApp(project) {
    const out = [];
    const put = (text = "", id) => out.push({ text, id });
    put('const app = EasyScreeny(document.getElementById("app"));');
    for (const s of project.screens) {
      put();
      put(`// ${comment(s.name)}`);
      put(`app.screen(${js(s.id)}, ${s.gradient === "none" ? js(s.background) : `{ fill: ${js(s.background)}, fill2: ${js(s.background2)}, gradient: ${js(s.gradient)} }`}, (add) => {`);
      for (const b of s.blocks) {
        put(`  // ${comment(b.name)}`, b.id);
        put(`  add(${js(b.shape)}, ${js(b.id)}, {`, b.id);
        const pairs = Object.entries(options(project, s, b)).map(([k, v]) => `${k}: ${js(v)}`);
        put(`    ${pairs.splice(0, 4).join(", ")},`, b.id);
        for (const p of pairs) put(`    ${p},`, b.id);
        put("  });", b.id);
      }
      put("});");
      for (const r of readyRules(project, s)) {
        put();
        put(`// ${comment(when(s, r.rule))}`, r.rule.on);
        put(`app.${r.event}(${js(s.id)}, ${r.on ? js(r.on.id) : r.rule.seconds}, (my) => {`, r.rule.on);
        const act = (a) => `my.${a.do}(${[!["say", "goBack"].includes(a.do) && js(a.target), ["say", "play", "setText", "setColor"].includes(a.do) && js(a.value)].filter(Boolean).join(", ")});`;
        for (const l of body(r, js, act, "  ")) put(l, r.rule.on);
        put("});", r.rule.on);
      }
    }
    put();
    put(`app.start(${js(project.screens[0].id)});`);
    return out;
  }
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function html(project, startId) {
    const lines = jsApp(project);
    // Playing from a later screen: "go back" returns to the first one.
    if (startId && startId !== project.screens[0].id) lines[lines.length - 1] = { text: `app.start(${js(startId)}, [${js(project.screens[0].id)}]);` };
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(project.name)}</title>
<style>
  html, body { margin: 0; }
  #app { overflow: hidden; }
  :focus-visible { outline: 3px solid #4C7DFF; outline-offset: 3px; }
</style>
</head>
<body>
<div id="app"></div>
<script>
${lines.map((l) => l.text).join("\n")}

// ---- Engine: draws, adapts and animates the blocks above ----
${EasyScreeny.toString()}
</script>
</body>
</html>
`;
  }

  // ---------- Flutter ----------
  const dart = (s) => "'" + s.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\$/g, "\\$").replace(/\r?\n/g, "\\n").replace(/\r/g, "") + "'";
  const color = (hex) => `const Color(0xFF${hex.slice(1).toUpperCase()})`;
  const blend = (way, hex) => `const Blend(Way.${way}, Color(0xFF${hex.slice(1).toUpperCase()}))`;
  function classNames(project) {
    const used = new Set(), names = {};
    for (const s of project.screens) {
      const base = "Screen" + (s.name.normalize("NFD").match(/[A-Za-z0-9]+/g) || []).map((w) => w[0].toUpperCase() + w.slice(1)).join("");
      let name = base, i = 2;
      while (used.has(name)) name = `${base}V${i++}`;
      used.add(name);
      names[s.id] = name;
    }
    return names;
  }
  function flutter(project) {
    const out = [], names = classNames(project);
    const put = (text = "", id) => out.push({ text, id });
    const { FACES, ICONS } = EasyScreeny(null);
    // Only the shapes and icons this project uses are written out.
    const used = project.screens.flatMap((s) => s.blocks), only = (all, names) => Object.fromEntries(Object.entries(all).filter(([k]) => names.includes(k)));
    put("import 'dart:async';");
    put("import 'dart:math' as math;");
    put("import 'dart:ui' as ui;");
    put("import 'package:flutter/material.dart';");
    put();
    put("void main() => runApp(const EasyScreenyApp());");
    put();
    put("class EasyScreenyApp extends StatelessWidget {");
    put("  const EasyScreenyApp({super.key});");
    put("  @override");
    put("  Widget build(BuildContext context) => MaterialApp(");
    put(`        title: ${dart(project.name)},`);
    put("        debugShowCheckedModeBanner: false,");
    put(`        home: const ${names[project.screens[0].id]}(),`);
    put("      );");
    put("}");
    for (const s of project.screens) {
      const c = names[s.id];
      put();
      put(`// ${s.name}`);
      put(`class ${c} extends StatefulWidget {`);
      put(`  const ${c}({super.key});`);
      put("  @override");
      put(`  State<${c}> createState() => _${c}State();`);
      put("}");
      put();
      put(`class _${c}State extends State<${c}> {`);
      const rules = readyRules(project, s), texts = rewritten(project, s, "setText"), tints = rewritten(project, s, "setColor");
      const calls = (list) => list.map((r) => `rule${rules.indexOf(r) + 1}();`).join(" ");
      const opened = rules.filter((r) => r.event === "opened");
      put(`  late final Rules my = Rules(this, hidden: <String>{${s.blocks.filter((b) => b.hidden).map((b) => dart(b.id)).join(", ")}});`);
      rules.forEach((r, i) => {
        put();
        put(`  // ${when(s, r.rule)}`, r.rule.on);
        put(`  void rule${i + 1}() {`, r.rule.on);
        const act = (a) => {
          if (a.do === "say") return `my.say(${dart(a.value)});`;
          if (a.do === "goBack") return "my.goBack();";
          if (a.do === "goTo") return `my.goTo(const ${names[a.target]}());`;
          const extra = { play: `, Motion.${a.value}`, setText: `, ${dart(a.value)}`, setColor: `, ${color(a.value)}` }[a.do] || "";
          return `my.${a.do}(${dart(a.target)}${extra});`;
        };
        for (const l of body(r, dart, act, "    ")) put(l, r.rule.on);
        put("  }", r.rule.on);
      });
      if (opened.length) {
        put();
        put("  @override");
        put("  void initState() {");
        put("    super.initState();");
        for (const r of opened) put(`    my.after(${r.rule.seconds}, rule${rules.indexOf(r) + 1});`);
        put("  }");
      }
      put();
      put("  @override");
      put("  void dispose() {");
      put("    my.dispose();");
      put("    super.dispose();");
      put("  }");
      put();
      put("  @override");
      put("  Widget build(BuildContext context) => ListenableBuilder(");
      put("      listenable: my,");
      put("      builder: (context, _) => Stage(");
      put(`        background: ${color(s.background)},`);
      if (s.gradient !== "none") put(`        blend: ${blend(s.gradient, s.background2)},`);
      put("        my: my,");
      put("        blocks: <Block>[");
      for (const b of s.blocks) {
        const line = (t) => put("            " + t, b.id);
        put(`          // ${b.name}`, b.id);
        put("          Block(", b.id);
        line(`id: ${dart(b.id)},`);
        line(`rect: const Rect.fromLTWH(${b.x}, ${b.y}, ${b.w}, ${b.h}),`);
        if (b.pinX !== "center") line(`pinX: Pin.${b.pinX},`);
        if (b.pinY !== "start") line(`pinY: Pin.${b.pinY},`);
        if (b.link) line(`link: ${dart(b.link)},`);
        if (b.angle) line(`angle: ${b.angle},`);
        if (b.opacity !== 1) line(`opacity: ${b.opacity},`);
        if (b.shadow) line(`shadow: const Drop(Offset(${b.shadowX}, ${b.shadowY}), ${b.shadowBlur}, Color(0x${Math.round(b.shadowOpacity * 255).toString(16).padStart(2, "0").toUpperCase()}${b.shadowColor.slice(1).toUpperCase()})),`);
        if (b.active && b.shape !== "field" && !b.text) line(`label: ${dart(b.name)},`);
        if (b.motion !== "none") {
          line(`motion: Motion.${b.motion},`);
          line(`seconds: ${b.seconds},`);
          if (b.delay) line(`delay: ${b.delay},`);
        }
        const mine = rules.filter((r) => r.on === b);
        if (b.active && b.shape !== "field") line(`onTap: () {${mine.length ? ` ${calls(mine)} ` : ""}},`);
        const field = b.shape === "field";
        line(field ? "child: Field(" : "child: Shape(");
        if (!field) line(`  kind: Kind.${b.shape},`);
        if (field) line(`  controller: my.field(${dart(b.id)}),`);
        if (field && mine.length) line(`  onChanged: () { ${calls(mine)} },`);
        const now = (value) => (tints.has(b.id) ? `my.colors[${dart(b.id)}] ?? ${value}` : value);
        const wording = !field && texts.has(b.id);
        if (usesFill(b)) line(`  fill: ${now(color(b.fill))},`);
        if (usesFill(b) && b.gradient !== "none") line(`  blend: ${tints.has(b.id) ? `my.colors.containsKey(${dart(b.id)}) ? null : ` : ""}${blend(b.gradient, b.fill2)},`);
        if (hasIcon(b)) line(`  icon: Glyph.${b.icon},`);
        if (b.radius && (field || b.shape === "square")) line(`  radius: ${b.radius},`);
        if (b.text || wording) line(`  text: ${wording ? `my.texts[${dart(b.id)}] ?? ` : ""}${dart(b.text)},`);
        if (b.text || field || wording || hasIcon(b)) {
          line(`  textColor: ${b.shape === "text" ? now(color(b.textColor)) : color(b.textColor)},`);
          line(`  fontSize: ${b.fontSize},`);
          if (b.bold) line("  bold: true,");
          if (!field && b.align !== "center") line(`  align: TextAlign.${b.align},`);
        }
        if (field && b.input === "password") line("  obscure: true,");
        if (field && b.input === "email") line("  keyboard: TextInputType.emailAddress,");
        line("),");
        put("          ),", b.id);
      }
      put("        ],");
      put("      ));");
      put("}");
    }
    put();
    for (const l of dartEngine(only(FACES, used.map((b) => b.shape)), only(ICONS, used.filter(hasIcon).map((b) => b.icon))).split("\n")) put(l);
    return out;
  }

  const num = (v) => (Number.isInteger(v) ? v + ".0" : String(v));
  const dartFaces = (faces) => Object.entries(faces).map(([kind, list]) =>
    `  Kind.${kind}: <Face>[\n` + list.map((f) =>
      `    Face(${num(f.shade)}, <List<double>>[${f.points.map((p) => `[${p.map(num).join(", ")}]`).join(", ")}]),`).join("\n") + "\n  ],").join("\n");

  const dartIcons = (icons) => Object.entries(icons).map(([name, lines]) =>
    `  Glyph.${name}: <List<Offset>>[${lines.map((l) => `[${l.map((p) => `Offset(${p.join(", ")})`).join(", ")}]`).join(", ")}],`).join("\n");

  const dartEngine = (faces, icons) => `// ---- Engine: draws, adapts and animates the blocks above ----

enum Pin { start, center, end, stretch }

enum Motion { none, fade, slide, pop, drop, float, pulse, wiggle, spin }

enum Kind { ${["square", "circle", "semicircle", "text", ...Object.keys(faces)].join(", ")} }

enum Glyph { ${["none", ...Object.keys(icons)].join(", ")} }

enum Way { down, across, diagonal, rise, middle }

// A gradient from the block's own color to a second one.
class Blend {
  const Blend(this.way, this.second);
  final Way way;
  final Color second;

  // Measured in a 1x1 box and stretched, so it follows the shape at any size.
  ui.Shader shader(Color first, Color last, Size size) {
    final stretch = Matrix4.diagonal3Values(size.width, size.height, 1).storage;
    final colors = <Color>[first, last];
    if (way == Way.middle) {
      return ui.Gradient.radial(const Offset(0.5, 0.5), 0.5, colors, null, TileMode.clamp, stretch);
    }
    final (from, to) = switch (way) {
      Way.across => (Offset.zero, const Offset(1, 0)),
      Way.diagonal => (Offset.zero, const Offset(1, 1)),
      Way.rise => (const Offset(0, 1), const Offset(1, 0)),
      _ => (Offset.zero, const Offset(0, 1)),
    };
    return ui.Gradient.linear(from, to, colors, null, TileMode.clamp, stretch);
  }
}

class Drop {
  const Drop(this.offset, this.blur, this.color);
  final Offset offset;
  final double blur;
  final Color color;
}

// Positions are written for this size, then adapted to the real screen.
const double baseW = 390;
const double baseH = 844;

class Block {
  const Block({
    required this.id,
    required this.rect,
    required this.child,
    this.pinX = Pin.center,
    this.pinY = Pin.start,
    this.angle = 0,
    this.opacity = 1,
    this.motion = Motion.none,
    this.seconds = 0.6,
    this.delay = 0,
    this.shadow,
    this.link,
    this.label,
    this.onTap,
  });
  final Drop? shadow;
  final String? link; // blocks with the same link stay together
  final String? label; // read aloud for buttons without words
  final String id;
  final Rect rect;
  final Widget child;
  final Pin pinX, pinY;
  final double angle, opacity, seconds, delay;
  final Motion motion;
  final VoidCallback? onTap;

  // Linked blocks are placed as one: they share their pins, and stretch as if they were a single picture.
  Rect _unit(List<Block> all) => link == null
      ? rect
      : all.where((b) => b.link == link).fold(rect, (box, b) => box.expandToInclude(b.rect));

  static (double, double) _axis(double pos, double size, double from, double span, Pin pin, double extra) {
    final k = math.max(12.0, span + extra) / span;
    return switch (pin) {
      Pin.start => (pos, size),
      Pin.center => (pos + extra / 2, size),
      Pin.end => (pos + extra, size),
      Pin.stretch => (from + (pos - from) * k, size * k),
    };
  }

  Rect place(double w, double h, List<Block> all) {
    final u = _unit(all);
    final (x, width) = _axis(rect.left, rect.width, u.left, u.width, pinX, w - baseW);
    final (y, height) = _axis(rect.top, rect.height, u.top, u.height, pinY, h - baseH);
    return Rect.fromLTWH(x, y, width, height);
  }

  double neededHeight(List<Block> all) {
    final u = _unit(all);
    return switch (pinY) {
      Pin.start => u.bottom,
      Pin.end => baseH - u.top,
      Pin.center => baseH - 2 * math.min(u.top, baseH - u.bottom),
      Pin.stretch => baseH - u.height + 40,
    };
  }
}

// Everything a rule can ask or do on its screen.
class Rules extends ChangeNotifier {
  Rules(this.owner, {required this.hidden});
  final State owner;
  final Set<String> hidden;
  final Map<String, String> texts = <String, String>{};
  final Map<String, Color> colors = <String, Color>{};
  final Map<String, (Motion, int)> played = <String, (Motion, int)>{};
  final Map<String, TextEditingController> _fields = <String, TextEditingController>{};
  final Map<String, GlobalKey> _keys = <String, GlobalKey>{};
  final List<Timer> _timers = <Timer>[];

  TextEditingController field(String id) => _fields.putIfAbsent(id, TextEditingController.new);
  GlobalKey keyOf(String id) => _keys.putIfAbsent(id, GlobalKey.new);
  String _typed(String id) => field(id).text.trim();

  bool isEmpty(String id) => _typed(id).isEmpty;
  bool isFilled(String id) => _typed(id).isNotEmpty;
  bool isEmail(String id) => RegExp(r'^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$').hasMatch(_typed(id));
  bool isExactly(String id, String text) => _typed(id) == text.trim();
  bool isShown(String id) => !hidden.contains(id);
  bool isHidden(String id) => hidden.contains(id);

  void say(String message) => ScaffoldMessenger.of(owner.context)
    ..clearSnackBars()
    ..showSnackBar(SnackBar(content: Text(message)));
  void goTo(Widget screen) =>
      Navigator.of(owner.context).push(MaterialPageRoute<void>(builder: (_) => screen));
  void goBack() => Navigator.of(owner.context).maybePop();
  void show(String id) => _change(() => hidden.remove(id));
  void hide(String id) => _change(() => hidden.add(id));
  void toggle(String id) => isHidden(id) ? show(id) : hide(id);
  void play(String id, Motion motion) => _change(() => played[id] = (motion, (played[id]?.$2 ?? 0) + 1));
  void setColor(String id, Color color) => _change(() => colors[id] = color);
  void setText(String id, String text) => _change(() {
        texts[id] = text;
        _fields[id]?.text = text;
      });

  // Waits, then runs the rule, unless the person has moved on to another screen.
  void after(double seconds, VoidCallback rule) => _timers.add(Timer(Duration(milliseconds: (seconds * 1000).round()), () {
        if (owner.mounted && (ModalRoute.of(owner.context)?.isCurrent ?? true)) rule();
      }));

  void _change(VoidCallback edit) {
    edit();
    notifyListeners();
  }

  @override
  void dispose() {
    for (final t in _timers) {
      t.cancel();
    }
    for (final f in _fields.values) {
      f.dispose();
    }
    super.dispose();
  }
}

// Narrow windows shrink the design; short windows scroll instead of overlapping.
class Stage extends StatelessWidget {
  const Stage({super.key, required this.background, required this.blocks, required this.my, this.blend});
  final Blend? blend;
  final Color background;
  final List<Block> blocks;
  final Rules my;

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: background,
        body: LayoutBuilder(builder: (context, box) {
          final scale = math.min(1.0, box.maxWidth / baseW);
          var need = 0.0;
          for (final b in blocks) {
            need = math.max(need, b.neededHeight(blocks));
          }
          final w = math.max(box.maxWidth, baseW);
          final h = math.max(box.maxHeight / scale, math.min(need, baseH));
          return SingleChildScrollView(
            child: SizedBox(
              width: box.maxWidth,
              height: h * scale,
              child: FittedBox(
                fit: BoxFit.fill,
                child: SizedBox(
                  width: w,
                  height: h,
                  child: CustomPaint(
                    painter: ShapePainter(Kind.square, background, 0, blend),
                    // The last block in the list is in front.
                    child: Stack(children: <Widget>[
                    for (final b in blocks)
                      if (!my.hidden.contains(b.id))
                        Positioned.fromRect(
                          key: ValueKey<String>(b.id),
                          rect: b.place(w, h, blocks),
                          child: Moving(
                            motion: my.played[b.id]?.$1 ?? Motion.none,
                            times: my.played[b.id]?.$2 ?? 0,
                            once: true,
                            seconds: 0.6,
                            delay: 0,
                            child: Moving(
                            key: my.keyOf(b.id),
                            motion: b.motion,
                            seconds: b.seconds,
                            delay: b.delay,
                            child: Transform.rotate(
                              angle: b.angle * math.pi / 180,
                              child: Opacity(
                                opacity: b.opacity,
                                child: b.onTap != null
                                    ? Pressable(onTap: b.onTap!, label: b.label, child: Shadowed(block: b))
                                    : b.child is Field
                                        ? Shadowed(block: b)
                                        : IgnorePointer(child: Shadowed(block: b)),
                              ),
                            ),
                          ),
                          ),
                        ),
                  ]),
                  ),
                ),
              ),
            ),
          );
        }),
      );
}

// Draws the block's outline in the shadow color, blurred, behind the block itself.
class Shadowed extends StatelessWidget {
  const Shadowed({super.key, required this.block});
  final Block block;

  @override
  Widget build(BuildContext context) {
    final drop = block.shadow, child = block.child;
    if (drop == null) return child;
    // The block is rotated around this widget; turning the offset back keeps every shadow falling the same way.
    final a = -block.angle * math.pi / 180, o = drop.offset;
    Widget shade = ColorFiltered(
      colorFilter: ColorFilter.mode(drop.color, BlendMode.srcIn),
      child: child is Field ? Shape(kind: Kind.square, fill: child.fill, radius: child.radius) : child,
    );
    if (drop.blur > 0) {
      shade = ImageFiltered(
        imageFilter: ui.ImageFilter.blur(sigmaX: drop.blur / 2, sigmaY: drop.blur / 2, tileMode: TileMode.decal),
        child: shade,
      );
    }
    return Stack(fit: StackFit.expand, clipBehavior: Clip.none, children: <Widget>[
      Transform.translate(
        offset: Offset(o.dx * math.cos(a) - o.dy * math.sin(a), o.dx * math.sin(a) + o.dy * math.cos(a)),
        child: IgnorePointer(child: ExcludeSemantics(child: shade)),
      ),
      child,
    ]);
  }
}

class Pressable extends StatefulWidget {
  const Pressable({super.key, required this.onTap, required this.child, this.label});
  final String? label;
  final VoidCallback onTap;
  final Widget child;
  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool down = false;
  void press(bool value) => setState(() => down = value);

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: widget.label,
        child: MouseRegion(
          cursor: SystemMouseCursors.click,
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapDown: (_) => press(true),
            onTapUp: (_) => press(false),
            onTapCancel: () => press(false),
            onTap: widget.onTap,
            child: AnimatedScale(
              scale: down ? 0.94 : 1,
              duration: const Duration(milliseconds: 120),
              child: widget.child,
            ),
          ),
        ),
      );
}

class Moving extends StatefulWidget {
  const Moving({
    super.key,
    required this.motion,
    required this.seconds,
    required this.delay,
    required this.child,
    this.once = false,
    this.times = 0,
  });
  final bool once;
  final int times; // goes up each time a rule plays the motion
  final Motion motion;
  final double seconds, delay;
  final Widget child;
  @override
  State<Moving> createState() => _MovingState();
}

class _MovingState extends State<Moving> with SingleTickerProviderStateMixin {
  late final AnimationController controller =
      AnimationController(vsync: this, duration: Duration(milliseconds: (widget.seconds * 1000).round()));
  Timer? wait;
  bool started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (started) return;
    started = true;
    if (widget.motion == Motion.none || MediaQuery.of(context).disableAnimations) {
      controller.value = widget.motion.index >= Motion.float.index ? 0 : 1;
      return;
    }
    wait = Timer(Duration(milliseconds: (widget.delay * 1000).round()), () {
      if (widget.motion.index >= Motion.float.index) {
        controller.repeat();
      } else {
        controller.forward();
      }
    });
  }

  @override
  void didUpdateWidget(Moving old) {
    super.didUpdateWidget(old);
    if (widget.times != old.times && !MediaQuery.of(context).disableAnimations) controller.forward(from: 0);
  }

  @override
  void dispose() {
    wait?.cancel();
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: controller,
      child: widget.child,
      builder: (context, child) {
        final t = controller.value;
        final wave = (1 - math.cos(2 * math.pi * t)) / 2;
        return switch (widget.motion) {
          Motion.none => child!,
          Motion.fade => Opacity(opacity: t, child: child),
          Motion.slide => Opacity(
              opacity: t,
              child: Transform.translate(offset: Offset(0, 40 * (1 - Curves.easeOutCubic.transform(t))), child: child)),
          Motion.pop => Opacity(
              opacity: t, child: Transform.scale(scale: Curves.easeOutBack.transform(t), child: child)),
          Motion.drop => Opacity(
              opacity: math.min(1.0, t * 2),
              child: Transform.translate(offset: Offset(0, -120 * (1 - Curves.bounceOut.transform(t))), child: child)),
          Motion.float => Transform.translate(offset: Offset(0, -12 * wave), child: child),
          Motion.pulse => Transform.scale(scale: 1 + 0.08 * wave, child: child),
          Motion.wiggle => Transform.rotate(angle: 0.087 * math.sin(2 * math.pi * t), child: child),
          Motion.spin => Transform.rotate(angle: 2 * math.pi * t, child: child),
        };
      },
    );
  }
}

class Field extends StatelessWidget {
  const Field({
    super.key,
    required this.fill,
    required this.textColor,
    this.blend,
    this.text = '',
    this.radius = 0,
    this.fontSize = 16,
    this.bold = false,
    this.obscure = false,
    this.keyboard,
    this.controller,
    this.onChanged,
  });
  final TextEditingController? controller;
  final VoidCallback? onChanged;
  final Blend? blend;
  final Color fill, textColor;
  final String text;
  final double radius, fontSize;
  final bool bold, obscure;
  final TextInputType? keyboard;

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(color: textColor, fontSize: fontSize, fontWeight: bold ? FontWeight.bold : FontWeight.normal);
    return CustomPaint(
      painter: ShapePainter(Kind.square, fill, radius, blend),
      child: Container(
      alignment: Alignment.center,
      padding: const EdgeInsets.symmetric(horizontal: 16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(color: textColor.withAlpha(77), width: 1.5),
      ),
      child: TextField(
        controller: controller,
        onChanged: (_) => onChanged?.call(),
        obscureText: obscure,
        keyboardType: keyboard,
        style: style,
        decoration: InputDecoration.collapsed(hintText: text, hintStyle: style.copyWith(color: textColor.withAlpha(140))),
      ),
      ),
    );
  }
}

class Shape extends StatelessWidget {
  const Shape({
    super.key,
    required this.kind,
    this.fill = const Color(0x00000000),
    this.blend,
    this.icon = Glyph.none,
    this.radius = 0,
    this.text = '',
    this.textColor = const Color(0xFF20264D),
    this.fontSize = 16,
    this.bold = false,
    this.align = TextAlign.center,
  });
  final Kind kind;
  final Blend? blend;
  final Glyph icon;
  final Color fill, textColor;
  final double radius, fontSize;
  final String text;
  final bool bold;
  final TextAlign align;

  @override
  Widget build(BuildContext context) {
    final words = text.isEmpty
        ? null
        : Text(
            text,
            textAlign: align,
            style: TextStyle(
              color: textColor,
              fontSize: fontSize,
              height: 1.25,
              fontWeight: bold ? FontWeight.bold : FontWeight.normal,
            ),
          );
    final label = Align(
      alignment: kind != Kind.text || align == TextAlign.center
          ? Alignment.center
          : align == TextAlign.left
              ? Alignment.centerLeft
              : Alignment.centerRight,
      child: icon == Glyph.none
          ? words
          : Row(mainAxisSize: MainAxisSize.min, children: <Widget>[
              CustomPaint(size: Size.square(fontSize * 1.5), painter: GlyphPainter(icon, textColor)),
              if (words != null) SizedBox(width: fontSize * 0.35),
              if (words != null) Flexible(child: words),
            ]),
    );
    return CustomPaint(
      painter: ShapePainter(kind, fill, radius, blend),
      // Words in a speech bubble stay clear of its tail.
      child: kind.name == 'bubble'
          ? FractionallySizedBox(heightFactor: 0.76, alignment: Alignment.topCenter, child: label)
          : label,
    );
  }
}

// Line icons in a 24x24 box.
const Map<Glyph, List<List<Offset>>> glyphs = <Glyph, List<List<Offset>>>{
${dartIcons(icons)}
};

class GlyphPainter extends CustomPainter {
  const GlyphPainter(this.icon, this.color);
  final Glyph icon;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final k = size.width / 24;
    final pen = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5 * k
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    for (final line in glyphs[icon]!) {
      canvas.drawPath(Path()..addPolygon(<Offset>[for (final p in line) p * k], false), pen);
    }
  }

  @override
  bool shouldRepaint(GlyphPainter old) => old.icon != icon || old.color != color;
}

// One side of a shape, in a 1x1 box. Two numbers are a straight line to a point, six are a curve to it.
class Face {
  const Face(this.shade, this.points);
  final double shade;
  final List<List<double>> points;

  Path path(Size size) {
    final w = size.width, h = size.height;
    final path = Path()..moveTo(points.first[0] * w, points.first[1] * h);
    for (final p in points.skip(1)) {
      if (p.length > 2) {
        path.cubicTo(p[0] * w, p[1] * h, p[2] * w, p[3] * h, p[4] * w, p[5] * h);
      } else {
        path.lineTo(p[0] * w, p[1] * h);
      }
    }
    return path..close();
  }

  Color tint(Color color) =>
      Color.lerp(color, shade > 0 ? const Color(0xFFFFFFFF) : const Color(0xFF000000), shade.abs())!;
}

const Map<Kind, List<Face>> faces = <Kind, List<Face>>{
${dartFaces(faces)}
};

class ShapePainter extends CustomPainter {
  const ShapePainter(this.kind, this.fill, this.radius, [this.blend]);
  final Kind kind;
  final Color fill;
  final double radius;
  final Blend? blend;

  @override
  void paint(Canvas canvas, Size size) {
    final box = Offset.zero & size;
    final paint = Paint()..color = fill;
    if (blend != null) paint.shader = blend!.shader(fill, blend!.second, size);
    switch (kind) {
      case Kind.text:
        break;
      case Kind.square:
        canvas.drawRRect(RRect.fromRectAndRadius(box, Radius.circular(radius)), paint);
      case Kind.circle:
        canvas.drawOval(box, paint);
      case Kind.semicircle:
        canvas.drawArc(Rect.fromLTWH(0, 0, size.width, size.height * 2), math.pi, math.pi, true, paint);
      ${Object.keys(faces).length ? `default:
        for (final face in faces[kind]!) {
          final side = Paint()..color = face.tint(fill);
          if (blend != null) side.shader = blend!.shader(face.tint(fill), face.tint(blend!.second), size);
          canvas.drawPath(face.path(size), side);
        }` : ""}
    }
  }

  @override
  bool shouldRepaint(ShapePainter old) =>
      old.kind != kind || old.fill != fill || old.radius != radius || old.blend?.way != blend?.way || old.blend?.second != blend?.second;
}`;

  const text = (lines) => lines.map((l) => l.text).join("\n") + "\n";
  return { jsApp, html, flutter, text, when, ready };
})();
if (typeof module !== "undefined") module.exports = { Codegen };
