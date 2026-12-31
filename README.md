<div align="center">

<img src="public/icon.svg" width="88" alt="">

# Easy Screeny

**Build real app screens by dragging blocks. JavaScript and Flutter code is written as you go.**

No build step, no dependencies, works on phone, tablet and computer.

<img src="docs/media/hero.gif" width="900" alt="A star and a button are dragged onto a screen, styled, given a rule, then the finished app is played">

</div>

Easy Screeny is a visual builder that feels like a shape sorter. Take a block out of the tray, drop it on the screen, and stretch it, color it, animate it or make it do something. What you see is not a drawing of an app. It is the app, and its source code is always one click away.

- [Start](#start)
- [What you can do](#what-you-can-do)
- [Shortcuts](#shortcuts)
- [Use the code it writes](#use-the-code-it-writes)
- [Architecture](#architecture)
- [Design](#design)
- [Working on it](#working-on-it)
- [Limits](#limits)

## Start

You need [Node.js](https://nodejs.org). There is nothing else to install.

```bash
npm start
```

Open http://localhost:4173. To see the app from the animation above, choose **File > Open project file** and pick [`examples/stargazer.json`](examples/stargazer.json).

To use the editor from a phone or tablet on the same network, start it like this and open this computer's address on port 4173. Anyone on that network can then open the editor too.

```bash
HOST=0.0.0.0 npm start
```

## What you can do

<img src="docs/media/editor.png" width="900" alt="The editor: tray and layers on the left, the canvas and code in the middle, settings on the right">

### Shapes, solids, arrows and buttons

Drag a block from the tray, or tap it. Every one can be resized, rotated, recolored, given a gradient or a shadow, and carry text. Most can also show an icon.

<img src="docs/media/shapes.png" width="820" alt="All 24 drawn shapes with gradients and shadows">

There are also text, text fields, a ready-made button, and a Back button that works as soon as you drop it.

### Animations

Pick one of eight, set how long it takes and how long it waits, and press **Try it**.

<img src="docs/media/motions.gif" width="780" alt="The eight animations: fade in, slide up, pop in, drop, float, pulse, wiggle and spin">

| Plays once | Repeats |
| --- | --- |
| Fade in, Slide up, Pop in, Drop and bounce | Float, Pulse, Wiggle, Spin |

Exported apps respect the device's "reduce motion" setting.

### Logic in plain sentences

A block is **static** or **active**. Active blocks follow rules, and a rule reads like a sentence:

> **When Sign in button is tapped**
> If Email is an email and Password is filled in, go to Home. Otherwise, say "Type your email and password first", then animate Cube.

<img src="docs/media/logic.png" width="900" alt="The Logic tab, with one rule open for editing">

| When | If | Do |
| --- | --- | --- |
| a block is tapped | a field is filled in, or empty | show a message |
| a text field changes | a field is an email | go to a screen, or go back |
| the screen opens, or has been open for some seconds | a field is exactly some text | show, hide, or show-or-hide a block |
| | a block is showing, or hidden | animate a block |
| | | change a block's text or color |

The round button beside a choice lets you point at the block on the screen instead of looking for its name.

### Layers

The top row is the block in front. Drag a row, or use the buttons. **Forward** and **Backward** skip to the next block that overlaps, so blocks that touch change places right away.

<img src="docs/media/layers.gif" width="820" alt="A cloud is dragged up the layer list until it is in front of a star">

### Links that survive any screen size

Link two or more blocks and they move together and keep their arrangement on phone, tablet and computer.

<img src="docs/media/links.gif" width="820" alt="A star, moon and cloud are linked, moved together, then shown on phone, tablet and computer sizes">

### Works on a phone too

| Blocks | Edit | Logic | Layers |
| --- | --- | --- | --- |
| <img src="docs/media/phone-blocks.png" width="200" alt="Blocks tab on a phone"> | <img src="docs/media/phone-edit.png" width="200" alt="Edit tab on a phone"> | <img src="docs/media/phone-logic.png" width="200" alt="Logic tab on a phone"> | <img src="docs/media/phone-layers.png" width="200" alt="Layers tab on a phone"> |

## Shortcuts

On a Mac, Cmd works in place of Ctrl.

| Keys | What they do |
| --- | --- |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Ctrl+C, Ctrl+X, Ctrl+V | Copy, cut, paste, also between screens |
| Ctrl+D | Duplicate |
| Ctrl+G, Ctrl+Shift+G | Link blocks, unlink them |
| Ctrl+], Ctrl+[ | Forward, backward. Add Shift to go all the way |
| Arrow keys | Move by 1. Add Shift to move by 10 |
| Ctrl + scroll, or pinch, or `+` and `-` | Zoom |
| `0`, `1` | Fit the screen, 100% |
| Space + drag, scroll, or drag an empty area | Move around the canvas |
| Alt while dragging | Don't snap to other blocks |
| Ctrl while dragging | Move one block out of a linked set |
| Shift while resizing a corner | Keep the proportions |

The code panel can be resized by dragging its top edge, or shown full screen.

## Use the code it writes

<img src="docs/media/code.png" width="900" alt="Generated Flutter code in full screen, with the selected block highlighted">

**Web.** File > Download web app gives you one `.html` file that needs nothing else. Shortened a little, the part you would edit looks like this:

```js
app.screen("sky", { fill: "#20264D", fill2: "#4C7DFF", gradient: "down" }, (add) => {
  // Wish button
  add("square", "go", {
    x: 75, y: 566, w: 240, h: 58,
    fill: "#F4583E",
    text: "Make a wish",
    active: true,
  });
});

// When Wish button is tapped
app.tapped("sky", "go", (my) => {
  my.play("star", "spin");
  my.goTo("wish");
});
```

**Flutter.** File > Download Flutter code gives you `main.dart`. It uses only Flutter itself, no extra packages.

```bash
flutter create my_app
```

Replace `my_app/lib/main.dart` with the downloaded file, then run this inside `my_app`:

```bash
flutter run
```

**Project file.** File > Save project file keeps the design itself, so you can open it again on another device.

## Architecture

One project object is the source of everything. The canvas, both code exports and the saved file are all made from it.

```mermaid
flowchart LR
  you([You]) -->|drag, type, tap| editor
  subgraph browser [Everything runs in the browser]
    editor[editor.js<br>canvas, layers, settings]
    logic[logic.js<br>Logic tab]
    model[(Project<br>model.js)]
    runtime[runtime.js<br>places, paints, animates]
    codegen[codegen.js<br>writes code]
  end
  editor <--> model
  logic <--> model
  model --> runtime -->|draws| editor
  model --> codegen
  runtime -.->|copied into the web export| codegen
  codegen --> web[Web app<br>one .html file]
  codegen --> dart[Flutter app<br>main.dart]
  model --> file[Project file<br>.json]
```

| File | Job |
| --- | --- |
| [`public/model.js`](public/model.js) | The project format, block defaults, the login demo, and cleaning of opened files |
| [`public/runtime.js`](public/runtime.js) | Places, paints and animates blocks, and runs rules |
| [`public/codegen.js`](public/codegen.js) | Turns a project into JavaScript and Dart |
| [`public/logic.js`](public/logic.js) | The Logic tab |
| [`public/editor.js`](public/editor.js) | Canvas, layers, settings, undo, files |
| [`server.js`](server.js) | A small static file server |
| [`public/sw.js`](public/sw.js) | Keeps a copy so the editor opens offline |

### One engine for the canvas and the export

`runtime.js` is a single function that depends on nothing outside itself. The editor calls it to draw the canvas, and the web export contains a copy of its source. That is why the canvas and the exported page match. Pressing **Play** runs the exported file itself, inside a sandboxed frame.

Flutter can't share that code, so `codegen.js` writes a small Dart engine that follows the same rules. Shape outlines and icons are read from `runtime.js`, so both languages draw from the same points.

### From one edit to live code

```mermaid
sequenceDiagram
  actor You
  participant Editor
  participant Project
  participant Runtime
  participant Codegen
  You->>Editor: drag a block
  Editor->>Project: update x and y
  Editor->>Runtime: place and paint every block
  Editor->>Codegen: write the code again
  Codegen-->>Editor: lines, each tagged with its block
  Editor-->>You: canvas moves, its code is highlighted
  You->>Editor: let go
  Editor->>Project: store one undo step and autosave
```

Undo keeps up to 100 snapshots of the whole project. That is simple, and it means undo covers every kind of change without extra code.

### The project format

```mermaid
erDiagram
  PROJECT ||--|{ SCREEN : has
  PROJECT {
    string name
    list palette "your own colors"
  }
  SCREEN ||--o{ BLOCK : "draws, back to front"
  SCREEN ||--o{ RULE : follows
  SCREEN {
    string id
    string background
    string gradient
  }
  BLOCK {
    string id
    string shape
    number x_y_w_h "on a 390 x 844 screen"
    string pinX_pinY "start, center, end, stretch"
    string link "blocks that stay together"
    string motion
    boolean active
  }
  RULE {
    string on "a block, or the screen opening"
    list tests "If"
    list then "Do"
    list otherwise "Otherwise"
  }
```

### Fitting every screen size

Positions are stored once, for a 390 x 844 phone. On any other size, each block's **Stick** setting decides what happens to the extra space.

```mermaid
flowchart TD
  a[Block stored for 390 x 844] --> l{Linked?}
  l -->|yes| u[Use the box around the whole set]
  l -->|no| o[Use the block's own box]
  u --> p{Stick}
  o --> p
  p -->|Left or Top| s[Stays where it is]
  p -->|Middle| c[Moves by half of the extra space]
  p -->|Right or Bottom| e[Moves by all of the extra space]
  p -->|Stretch| t[Grows by the extra space]
```

Windows narrower than 390 shrink the design. Short windows scroll instead of letting blocks overlap.

### Opened files are not trusted

A project file can come from anywhere, and its contents end up inside generated code. `Model.normalize` checks every value against a list of allowed choices, a number range or a pattern, and the generators escape all text. The tests cover attempts to break out of the generated page.

## Design

**The idea.** The tray is a child's shape sorter: each block sits in a hole of its own outline. That is the one playful element. Everything around it stays quiet, so your design is the loudest thing on the screen.

<img src="docs/media/palette.svg" width="880" alt="Interface colors: Ink, Tray, Sun, Coral, Leaf, Sky, Candy and Mat">

**Rules it follows**

- **Say what happens.** Labels are everyday words: "Stick", "Points", "Hidden at first".
- **Logic is text, not wiring.** An earlier version had puzzle pieces joined by lines on the canvas. It looked like programming a circuit board, so it became sentences in a side panel.
- **Nothing is lost.** Deleting, replacing a project or loading the demo can all be undone.
- **Every step shows.** Layer buttons skip blocks that don't overlap, and the selected block's code is always highlighted.
- **Fingers count.** Everything important works by touch, including pinch to zoom.

## Working on it

```bash
npm test
```

The tests use Node's built-in runner. They check that exports are valid JavaScript, that awkward text can't break the generated code, how blocks adapt to screen sizes, and what the rules, gradients, shadows and links turn into in both languages.

**Add a shape.** Add it to `SHAPES` and `CHOICES.shape` in `model.js`, and its outline to `FACES` in `runtime.js`. The tray, the web export and the Flutter export all pick it up from there.

**Add an icon.** Add it to `CHOICES.icon` in `model.js`, to `ICONS` in `runtime.js`, and to the Icon menu in `editor.js`.

```text
easy-screeny/
├── public/      the editor, served as it is
├── examples/    a project you can open
├── test/        npm test
├── docs/media/  pictures for this page
└── server.js    npm start
```

## Limits

- Rules run on the device. A login screen checks what was typed, but there is no server behind it.
- There are no images or custom fonts yet.
- Text uses one color. Gradients are for shapes, buttons, fields and backgrounds.
- Generated Flutter code was compiled and run in [DartPad](https://dartpad.dev). It has not been tried on a physical phone or tablet.
- Designs are saved in the browser you made them in. Use **Save project file** to keep a copy.
