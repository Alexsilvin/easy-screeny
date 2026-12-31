// The engine behind every exported web app. The editor canvas uses this same function,
// so what you see while designing is what the exported code draws.
// It is copied into exports with toString(), so it must not depend on anything outside itself.
function EasyScreeny(root) {
  const BASE = { w: 390, h: 844 }; // positions are written for this size, then adapted
  const SVG = "http://www.w3.org/2000/svg";
  const screens = {}, rules = [];
  let timers = [];

  const star = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.22 : 0.5, a = (Math.PI * i) / 5 - Math.PI / 2;
    return [+(0.5 + r * Math.cos(a)).toFixed(3), +(0.5 + r * Math.sin(a)).toFixed(3)];
  });
  // Shapes made of faces. A face is an outline in a 1x1 box: [x, y] is a straight line to a point,
  // [x1, y1, x2, y2, x, y] a curve to it. Shade makes a face lighter (+) or darker (-).
  const one = (points) => [{ shade: 0, points }];
  const arrow = [[0, 0.3], [0.58, 0.3], [0.58, 0], [1, 0.5], [0.58, 1], [0.58, 0.7], [0, 0.7]];
  const chevron = [[0, 0], [0.35, 0], [1, 0.5], [0.35, 1], [0, 1], [0.65, 0.5]];
  const flip = (v) => +(1 - v).toFixed(3);
  const lefts = (points) => one(points.map(([x, y]) => [flip(x), y]));
  const ups = (points) => one(points.map(([x, y]) => [y, flip(x)]));
  const downs = (points) => one(points.map(([x, y]) => [y, x]));
  const FACES = {
    triangle: one([[0.5, 0], [1, 1], [0, 1]]),
    star: one(star),
    diamond: one([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]),
    pentagon: one([[0.5, 0], [1, 0.382], [0.809, 1], [0.191, 1], [0, 0.382]]),
    hexagon: one([[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]]),
    heart: one([[0.5, 0.28], [0.5, 0.12, 0.38, 0, 0.25, 0], [0.11, 0, 0, 0.12, 0, 0.3], [0, 0.58, 0.3, 0.78, 0.5, 1],
      [0.7, 0.78, 1, 0.58, 1, 0.3], [1, 0.12, 0.89, 0, 0.75, 0], [0.62, 0, 0.5, 0.12, 0.5, 0.28]]),
    cloud: one([[0.22, 1], [0.08, 1, 0, 0.9, 0, 0.74], [0, 0.58, 0.09, 0.48, 0.2, 0.47], [0.2, 0.2, 0.34, 0, 0.53, 0],
      [0.69, 0, 0.8, 0.13, 0.83, 0.32], [0.94, 0.34, 1, 0.48, 1, 0.66], [1, 0.86, 0.92, 1, 0.8, 1]]),
    bubble: one([[0.12, 0], [0.88, 0], [0.95, 0, 1, 0.06, 1, 0.14], [1, 0.62], [1, 0.7, 0.95, 0.76, 0.88, 0.76], [0.42, 0.76], [0.2, 1],
      [0.22, 0.76], [0.12, 0.76], [0.05, 0.76, 0, 0.7, 0, 0.62], [0, 0.14], [0, 0.06, 0.05, 0, 0.12, 0]]),
    cube: [
      { shade: 0.3, points: [[0.5, 0], [1, 0.25], [0.5, 0.5], [0, 0.25]] },
      { shade: 0, points: [[0, 0.25], [0.5, 0.5], [0.5, 1], [0, 0.75]] },
      { shade: -0.22, points: [[0.5, 0.5], [1, 0.25], [1, 0.75], [0.5, 1]] },
    ],
    halfcube: [
      { shade: 0.3, points: [[0.5, 0], [1, 0.333], [0.5, 0.667], [0, 0.333]] },
      { shade: 0, points: [[0, 0.333], [0.5, 0.667], [0.5, 1], [0, 0.667]] },
      { shade: -0.22, points: [[0.5, 0.667], [1, 0.333], [1, 0.667], [0.5, 1]] },
    ],
    cylinder: [
      { shade: 0, points: [[0, 0.15], [0, 0.85], [0, 0.933, 0.224, 1, 0.5, 1], [0.776, 1, 1, 0.933, 1, 0.85], [1, 0.15]] },
      { shade: 0.3, points: [[0, 0.15], [0, 0.067, 0.224, 0, 0.5, 0], [0.776, 0, 1, 0.067, 1, 0.15], [1, 0.233, 0.776, 0.3, 0.5, 0.3], [0.224, 0.3, 0, 0.233, 0, 0.15]] },
    ],
    pyramid: [
      { shade: 0.12, points: [[0.5, 0], [0.5, 1], [0, 0.75]] },
      { shade: -0.22, points: [[0.5, 0], [1, 0.75], [0.5, 1]] },
    ],
    arrowRight: one(arrow), arrowLeft: lefts(arrow), arrowUp: ups(arrow), arrowDown: downs(arrow),
    arrowBoth: one([[0, 0.5], [0.3, 0], [0.3, 0.3], [0.7, 0.3], [0.7, 0], [1, 0.5], [0.7, 1], [0.7, 0.7], [0.3, 0.7], [0.3, 1]]),
    chevronRight: one(chevron), chevronLeft: lefts(chevron), chevronUp: ups(chevron), chevronDown: downs(chevron),
  };
  // Line icons in a 24x24 box, drawn in the text color. Each inner list is one stroke.
  const ICONS = {
    back: [[[15, 5], [8, 12], [15, 19]]],
    next: [[[9, 5], [16, 12], [9, 19]]],
    left: [[[20, 12], [4, 12]], [[11, 5], [4, 12], [11, 19]]],
    right: [[[4, 12], [20, 12]], [[13, 5], [20, 12], [13, 19]]],
    up: [[[12, 20], [12, 4]], [[5, 11], [12, 4], [19, 11]]],
    down: [[[12, 4], [12, 20]], [[5, 13], [12, 20], [19, 13]]],
    close: [[[6, 6], [18, 18]], [[18, 6], [6, 18]]],
    menu: [[[4, 6], [20, 6]], [[4, 12], [20, 12]], [[4, 18], [20, 18]]],
    plus: [[[12, 5], [12, 19]], [[5, 12], [19, 12]]],
    check: [[[5, 13], [10, 18], [19, 7]]],
  };
  // Where a gradient starts and ends, in the same 1x1 box.
  const WAYS = {
    down: ["to bottom", 0, 0, 0, 1], across: ["to right", 0, 0, 1, 0],
    diagonal: ["to bottom right", 0, 0, 1, 1], rise: ["to top right", 0, 1, 1, 0], middle: null,
  };
  let made = 0;

  function tint(hex, shade) {
    const to = shade > 0 ? 255 : 0, k = Math.abs(shade);
    const part = (i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k);
    return `rgb(${part(1)}, ${part(3)}, ${part(5)})`;
  }

  // The CSS background for one color, or for a gradient between two.
  function brush({ fill, fill2, gradient }) {
    if (!(gradient in WAYS)) return fill;
    return WAYS[gradient] ? `linear-gradient(${WAYS[gradient][0]}, ${fill}, ${fill2})` : `radial-gradient(closest-side, ${fill}, ${fill2})`;
  }
  function svg(tag, attributes, ...kids) {
    const e = document.createElementNS(SVG, tag);
    for (const k in attributes) e.setAttribute(k, attributes[k]);
    e.append(...kids);
    return e;
  }
  function drawFaces(b) {
    const box = svg("svg", { viewBox: "0 0 1 1", preserveAspectRatio: "none", "aria-hidden": "true", "data-faces": "" });
    box.style.cssText = "position:absolute;inset:0;width:100%;height:100%;overflow:visible";
    for (const { shade, points } of FACES[b.shape]) {
      let color = tint(b.fill, shade);
      if (b.gradient in WAYS) {
        const way = WAYS[b.gradient], id = "gradient" + ++made;
        const where = way ? { x1: way[1], y1: way[2], x2: way[3], y2: way[4] } : { cx: 0.5, cy: 0.5, r: 0.5 };
        box.append(svg(way ? "linearGradient" : "radialGradient", { id, gradientUnits: "userSpaceOnUse", ...where },
          svg("stop", { offset: 0, "stop-color": color }), svg("stop", { offset: 1, "stop-color": tint(b.fill2, shade) })));
        color = `url(#${id})`;
      }
      const d = points.map((p, i) => (i ? (p.length > 2 ? "C" : "L") : "M") + p.join(" ")).join("") + "Z";
      // The thin outline hides hairline gaps between faces.
      box.append(svg("path", { d, fill: color, stroke: color, "stroke-width": 0.5, "vector-effect": "non-scaling-stroke" }));
    }
    return box;
  }
  function drawIcon(name) {
    const box = svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" },
      ...ICONS[name].map((line) => svg("polyline", { points: line.join(" ") })));
    box.style.cssText = "position:relative;flex:none;width:1.5em;height:1.5em;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round";
    return box;
  }

  // Where a block goes on a stage of size W x H.
  // Linked blocks are placed as one: they share their pins, and stretch as if they were a single picture.
  function unit(b, blocks) {
    const all = b.link ? blocks.filter((o) => o.link === b.link) : [b];
    const x = Math.min(...all.map((o) => o.x)), y = Math.min(...all.map((o) => o.y));
    return { x, y, w: Math.max(...all.map((o) => o.x + o.w)) - x, h: Math.max(...all.map((o) => o.y + o.h)) - y };
  }
  function place(b, W, H, blocks = [b]) {
    const u = unit(b, blocks);
    const axis = (pos, size, from, span, pin, extra) => {
      if (pin === "end") return [pos + extra, size];
      if (pin === "center") return [pos + extra / 2, size];
      if (pin === "stretch") {
        const k = Math.max(12, span + extra) / span;
        return [from + (pos - from) * k, size * k];
      }
      return [pos, size];
    };
    const [x, w] = axis(b.x, b.w, u.x, u.w, b.pinX || "center", W - BASE.w);
    const [y, h] = axis(b.y, b.h, u.y, u.h, b.pinY || "start", H - BASE.h);
    return { x, y, w, h };
  }

  // Narrow windows shrink the design; short windows scroll instead of overlapping.
  function stageSize(blocks, width, height) {
    const scale = Math.min(1, width / BASE.w);
    let need = 0;
    for (const b of blocks) {
      const { y, h } = unit(b, blocks), below = BASE.h - y - h;
      need = Math.max(need, {
        start: y + h,
        end: BASE.h - y,
        center: BASE.h - 2 * Math.min(y, below),
        stretch: BASE.h - h + 40,
      }[b.pinY || "start"]);
    }
    return { scale, W: Math.max(width, BASE.w), H: Math.max(height / scale, Math.min(need, BASE.h)) };
  }

  function write(body, text) {
    let label = body.querySelector("span");
    if (!label) {
      label = document.createElement("span");
      label.style.position = "relative";
      body.append(label);
    }
    label.textContent = text;
  }
  function recolor(b, body, color) {
    const faces = FACES[b.shape];
    if (faces) body.querySelectorAll("[data-faces] path").forEach((p, i) => {
      p.setAttribute("fill", tint(color, faces[i].shade));
      p.setAttribute("stroke", tint(color, faces[i].shade));
    });
    else body.style[b.shape === "text" ? "color" : "background"] = color;
  }

  // Draws one block. The outer element is positioned and animated, the inner one is rotated and pressed.
  function paint(b) {
    const outer = document.createElement("div");
    outer.style.cssText = "position:absolute;box-sizing:border-box";
    if (b.shadow) {
      const alpha = Math.round((b.shadowOpacity ?? 0.25) * 255).toString(16).padStart(2, "0");
      outer.style.filter = `drop-shadow(${b.shadowX || 0}px ${b.shadowY || 0}px ${(b.shadowBlur || 0) / 2}px ${b.shadowColor}${alpha})`;
    }
    const body = document.createElement(b.shape === "field" ? "input" : b.active ? "button" : "div");
    body.style.cssText =
      "position:relative;display:flex;align-items:center;justify-content:center;gap:.35em;box-sizing:border-box;" +
      "width:100%;height:100%;margin:0;padding:0;border:0;background:none;line-height:1.25;" +
      "font-family:system-ui,sans-serif;white-space:pre-wrap;transition:scale .12s";
    const s = body.style;
    s.color = b.textColor || "#20264D";
    s.fontSize = (b.fontSize || 16) + "px";
    s.fontWeight = b.bold ? 700 : 400;
    s.rotate = (b.angle || 0) + "deg";
    s.opacity = b.opacity ?? 1;
    const align = b.align || "center";
    s.textAlign = align;

    if (b.shape === "field") {
      body.type = b.input || "text";
      body.placeholder = b.text || "";
      body.setAttribute("aria-label", b.text || b.name || "Text field");
      s.textAlign = "left";
      s.padding = "0 16px";
      s.background = brush(b);
      s.backgroundOrigin = "border-box";
      s.border = "1.5px solid color-mix(in srgb, currentColor 30%, transparent)";
      s.borderRadius = (b.radius || 0) + "px";
    } else {
      if (FACES[b.shape]) {
        body.append(drawFaces(b));
      } else if (b.shape !== "text") {
        s.background = brush(b);
        s.borderRadius =
          b.shape === "circle" ? "50%" :
          b.shape === "semicircle" ? "50% 50% 0 0 / 100% 100% 0 0" : (b.radius || 0) + "px";
      } else {
        s.justifyContent = { left: "flex-start", right: "flex-end" }[align] || "center";
      }
      if (b.shape === "bubble") s.paddingBottom = b.h * 0.24 + "px"; // keeps words clear of the tail
      if (b.icon in ICONS) body.append(drawIcon(b.icon));
      if (b.text) write(body, b.text);
      else if (b.active) body.setAttribute("aria-label", b.name || b.id);
    }
    outer.append(body);
    return outer;
  }

  const MOTIONS = {
    fade: { frames: [{ opacity: 0 }, { opacity: 1 }], easing: "ease-out" },
    slide: { frames: [{ opacity: 0, translate: "0 40px" }, { opacity: 1, translate: "0 0" }], easing: "cubic-bezier(.2,.8,.2,1)" },
    pop: { frames: [{ opacity: 0, scale: 0 }, { opacity: 1, scale: 1 }], easing: "cubic-bezier(.34,1.56,.64,1)" },
    drop: {
      frames: [
        { translate: "0 -120px", opacity: 0, easing: "ease-in" }, { translate: "0 0", opacity: 1, offset: 0.5, easing: "ease-out" },
        { translate: "0 -24px", offset: 0.72, easing: "ease-in" }, { translate: "0 0" },
      ],
    },
    float: { loop: true, easing: "ease-in-out", frames: [{ translate: "0 0" }, { translate: "0 -12px" }, { translate: "0 0" }] },
    pulse: { loop: true, easing: "ease-in-out", frames: [{ scale: 1 }, { scale: 1.08 }, { scale: 1 }] },
    wiggle: { loop: true, easing: "ease-in-out", frames: [{ rotate: "0deg" }, { rotate: "5deg" }, { rotate: "0deg" }, { rotate: "-5deg" }, { rotate: "0deg" }] },
    spin: { loop: true, frames: [{ rotate: "0deg" }, { rotate: "360deg" }] },
  };

  function animate(outer, b, once) {
    const m = MOTIONS[b.motion];
    if (!m || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const frames = m.loop && m.easing ? m.frames.map((f) => ({ ...f, easing: m.easing })) : m.frames;
    return outer.animate(frames, {
      duration: (b.seconds || 0.6) * 1000,
      delay: (b.delay || 0) * 1000,
      iterations: m.loop && !once ? Infinity : 1,
      easing: m.loop ? "linear" : m.easing || "linear",
      fill: "backwards",
    });
  }

  function say(message) {
    const note = document.createElement("div");
    note.setAttribute("role", "status");
    note.textContent = message;
    note.style.cssText =
      "position:fixed;left:50%;bottom:32px;translate:-50% 0;max-width:80vw;padding:12px 18px;z-index:9;" +
      "border-radius:12px;background:#20264D;color:#fff;font:16px/1.3 system-ui,sans-serif";
    document.body.append(note);
    setTimeout(() => note.remove(), 2600);
  }

  const visited = [];
  let refit = () => {};
  function show(id) {
    timers.forEach(clearTimeout);
    const { look } = screens[id];
    const blocks = screens[id].blocks.map((b) => ({ ...b })); // a fresh copy each visit
    const stage = document.createElement("div");
    stage.style.cssText = "position:relative;overflow:hidden;transform-origin:0 0";
    stage.style.background = brush(look);
    document.body.style.background = look.fill;
    const drawn = {};
    const find = (blockId) => blocks.find((b) => b.id === blockId);
    const typed = (blockId) => drawn[blockId].firstChild.value.trim();
    // Everything a rule can ask or do on this screen.
    const my = {
      isEmpty: (b) => typed(b) === "",
      isFilled: (b) => typed(b) !== "",
      isEmail: (b) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(typed(b)),
      isExactly: (b, text) => typed(b) === text.trim(),
      isShown: (b) => !drawn[b].hidden,
      isHidden: (b) => drawn[b].hidden,
      say,
      goTo: (next) => { visited.push(id); show(next); },
      goBack: () => { if (visited.length) show(visited.pop()); },
      show: (b) => { if (drawn[b].hidden) { drawn[b].hidden = false; animate(drawn[b], find(b)); } },
      hide: (b) => { drawn[b].hidden = true; },
      toggle: (b) => (drawn[b].hidden ? my.show(b) : my.hide(b)),
      play: (b, motion) => { animate(drawn[b], { motion, seconds: 0.6 }, true); },
      setText: (b, text) => { const body = drawn[b].firstChild; find(b).shape === "field" ? (body.value = text) : write(body, text); },
      setColor: (b, color) => recolor(find(b), drawn[b].firstChild, color),
    };
    const run = (event, blockId) => {
      for (const r of rules) if (r.screen === id && r.event === event && r.block === blockId) r.does(my);
    };
    for (const b of blocks) {
      const el = (drawn[b.id] = paint(b));
      const body = el.firstChild;
      el.hidden = !!b.hidden;
      if (b.active && b.shape !== "field") {
        body.style.cursor = "pointer";
        body.onpointerdown = () => (body.style.scale = 0.94);
        body.onpointerup = body.onpointerleave = body.onpointercancel = () => (body.style.scale = 1);
        body.onclick = () => run("tapped", b.id);
      } else if (b.shape === "field") {
        body.oninput = () => run("changed", b.id);
      } else {
        el.style.pointerEvents = "none"; // static blocks never steal a tap
      }
      stage.append(el);
    }
    refit = () => {
      const { scale, W, H } = stageSize(blocks, root.clientWidth, window.innerHeight);
      Object.assign(stage.style, { width: W + "px", height: H + "px", transform: `scale(${scale})`, marginBottom: H * (scale - 1) + "px" });
      for (const b of blocks) {
        const r = place(b, W, H, blocks);
        Object.assign(drawn[b.id].style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
      }
    };
    root.replaceChildren(stage);
    refit();
    window.scrollTo(0, 0);
    for (const b of blocks) if (!b.hidden) animate(drawn[b.id], b);
    timers = rules.filter((r) => r.screen === id && r.event === "opened").map((r) => setTimeout(() => r.does(my), r.seconds * 1000));
  }

  return {
    BASE, FACES, ICONS, MOTIONS, place, stageSize, brush, paint, animate,
    // background: a color, or { fill, fill2, gradient }
    screen(id, background, build) {
      const blocks = [];
      build((shape, blockId, options) => blocks.push({ shape, id: blockId, ...options }));
      screens[id] = { look: background.fill ? background : { fill: background }, blocks };
    },
    tapped: (screen, block, does) => rules.push({ event: "tapped", screen, block, does }),
    changed: (screen, block, does) => rules.push({ event: "changed", screen, block, does }),
    opened: (screen, seconds, does) => rules.push({ event: "opened", screen, seconds, does }),
    // cameFrom: screens a "go back" step can return to, before any other has been visited.
    start(id, cameFrom = []) {
      visited.push(...cameFrom);
      window.addEventListener("resize", () => refit());
      show(id);
    },
  };
}
if (typeof module !== "undefined") module.exports = { EasyScreeny };
