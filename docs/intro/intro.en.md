---
template: doc
theme: paper
title: Answer me with HTML · Feature tour
subtitle: Every feature on one page — rendered by the tool itself
icon: 🧪
file: intro-en
collapse: true
---

Ask a hard question, get a page you can actually read instead of a wall of text.

This page is the tool's introduction, and a live demo at the same time: every panel below uses the component it describes. The Reply button is in the corner; your remarks and choices go into that reply.

## A What it is

```callout
The model writes only a Markdown draft. Layout, SVG coordinates and CSS are computed by the CLI.
```

About 50 ms later you have one file:

```kv cols=2
Output: a single .html, no CDN, no web fonts, opens offline
Time: about 50 ms from draft to page
What the model writes: only Markdown, about 1/8 of the tokens
Where the draft lives: embedded in the page; Copy source gives it back
```

## B Why not just ask for HTML

You can. But most of what a model writes is not content. In 9 measured pages, 4,893 tokens on average, about 80% of them SVG paths, CSS and tags. With a draft, the same questions took 612 tokens:

```chart bar unit=tokens
       | Hand-written HTML | Draft
Average output | 4893 | 612
```

```kv cols=2
Waiting: 31 s vs 12 s, 2.6x faster
The bill: down about 15% only, the prompt and the question repeat every turn
```

Less to write means less to wait for. The page quality does not drop: the coordinates are computed, not guessed.

## C From question to page

The full journey of one render:

```flow TB
(A question) -> Agent
Agent -> [Markdown draft]
[Markdown draft] -> {Checks pass?}
{Checks pass?} -> [Fix the draft]: warnings
[Fix the draft] -> {Checks pass?}
{Checks pass?} -> [(One-file page)]: pass
[(One-file page)] -> Reader
Reader -> Agent: paste the Reply
```

When a draft has an error, the CLI names the line, the component and a correct example, so the model fixes it in one try. A page with warnings does not open by itself; re-render with `--replace` once fixed.

## D The sixteen components {nest}

Components group by the shape of the information. Each group below is a live example, and most of them respond to a click.

### D1 Flow and state

```flow LR
Change one panel -> am patch --panel A
am patch --panel A -> Re-render that panel only
Re-render that panel only -> Write back to the same HTML
```

`am patch` touches one panel and leaves the rest alone. The diagram above is what `flow` looks like.

How a reader and a page interact is a state machine. `state` draws transitions, self-loops, initial and final states:

```state
[*] -> Reading
Reading -> Remarking: select a span of text
Remarking -> Reading: click elsewhere to save
Reading -> Replying: press Reply
Replying -> Reading: message copied
```

### D2 Static structure

`er` draws entities and crow's-foot relationships (an example model):

```er LR
*Page
  title string
  theme UK
Panel
  id PK
  page_id FK -> Page
Remark
  anchor string
  text string
Page 1--* Panel: holds
Panel 1--* Remark: collects
```

`class` draws UML classes, interfaces and inheritance:

```class
abstract Block
  +type: string
  +render(ctx): string
class Diagram
  +layout(): void
class KvBlock
class Flow
Flow --|> Diagram: extends
KvBlock --|> Block: extends
Diagram ..|> Block: renders as
```

### D3 Contracts and messages

`api` writes HTTP and RPC contracts. Field markers `+` `-` `~` turn the block into a Before / Changes / After view:

```api
GET /pages/{file}
query
  lang string optional | UI language
response 200 Page
  html string required | the one-file page
response 404 Error
  message string required
```

`sequence` draws messages between parties. `num` numbers the messages:

```sequence num
participants: Reader, Agent, am CLI, Browser
Reader -> Agent: a question
Agent -> Agent: write a Markdown draft
Agent -> am CLI: am render draft.md
am CLI -> Browser: open the page
Reader -> Browser: remarks, choices
Browser --> Reader: Reply gathers one message
Reader -> Agent: paste it back
```

### D4 Structure and numbers

`tree list fold` draws a folder tree the reader can fold. This is the real layout of this repo:

```tree list fold open
src/
  cli.js | render · patch · video · export · lint · config · serve · clean
  parse.js | draft parsing
  render.js | page rendering
  lint/ste.js | the STE writing check
  templates/ | sheet · doc · canvas · video
  themes/ | paper · blueprint · shadcn, plus catalog themes
  video/ | explainer video rendering
  runtime/ | the page's dependency-free runtime
skills/answer-me-with-html | the agent skill and the one-file CLI
examples/ | deep dives: TCP, contracts, architecture
```

`timeline` draws history. This fork's releases:

```timeline
2026-11-18 | Upstream v0.6.1 merged | 53 commits into the fork
2026-11-24 | v0.7.0 | foldable trees, row remarks
2026-11-28 | v0.8.0 | upstream 0.6.2 to 0.6.4 merged
2026-12-07 | v0.8.1 | nine upstream commits merged
2026-12-08 | v0.8.2 | a missing icon falls back
```

`chart` draws a chart from a table of numbers; the bar chart in panel B is one. `limits` draws a value against its limit:

```limits
Procedural sentence | 13 / 20 | words | this page passes
Descriptive sentence | max 25 | words
Noun cluster | 4 / 3 | words | over
```

### D5 Text and code

`annot` notes a sentence segment by segment:

```annot
# The one-liner
Turns [a Markdown draft]{content only, no styling} into [a one-file, offline explainer page]{SVG, CSS and tags computed by the CLI}.
> Two spans, two notes; overlapping notes move to their own rows
```

`steps` links a diagram to real code. Click a step, or a line number, and the highlight follows:

```flow LR
Parse -> Theme -> Check -> [(Page)]
```

```steps
Parse 55: the draft comes in; frontmatter and body split
Theme 56-61: theme checks; auto resolves to a real theme here
Check 63-68: the STE lint runs per language; strict fails on a warning
Page 71: path:line references get checked next
```

```js src=src/render.js lines=53-71
```

### D6 Tables and decisions

A table cell with `ok` / `no` / `warn` gets a badge; `{table sort filter}` adds sorting and a filter. This table indexes all sixteen components:

| Component | Good for | On this page |
| --- | --- | --- |
| flow | call chains, architecture, branches | C pipeline, D1 patch flow |
| state | state machines, lifecycles | D1 reader states |
| er | entities, fields, relations | D2 |
| class | classes, interfaces, inheritance | D2 |
| api | contracts and their changes | D3 |
| sequence | messages between parties | D3 |
| tree | folders, modules, taxonomies | D4, panel I |
| timeline | history, phases | D4, panel I |
| limits | a value against its limit | D4 STE numbers |
| chart | bars, lines, donuts | B comparison |
| annot | notes on a sentence | D5 |
| steps | a diagram walked through code | D5 |
| kv | metadata, title blocks | A |
| callout | a conclusion, a tip, a warning | top of A |
| ask | a decision the reader makes | below this table |
| html/svg | the escape hatch, embedded as-is | the D parent panel |

{table sort filter}

`ask` lets the reader decide on the page; Reply collects the answer. Try it:

```ask
Which component do you want to try on a real question first?
* flow | architecture, request paths, module maps
- state | lifecycles, state transitions
- tree | folders, taxonomies, org charts
- steps | a walkthrough of one piece of code
```

## E What the reader does

Nothing to install. Open the page and:

- **Fold** — every panel head on this page folds, and the scroll position holds
- **Remark** — turn on Remark in the toolbar, select any text and write a note; a paragraph, list or table folds in as a whole
- **Reply** — the corner button gathers remarks and choices into one pasteable message
- **Export** — the toolbar menu: copy as image, download a PNG, save as PDF
- **Pictures** — click any image to open the viewer, with zoom, pan and Escape
- **Themes and modes** — one click in the toolbar; this page starts on paper
- **Languages** — Simplified Chinese, Traditional Chinese, English and Japanese

## F What the writer gets

- **Real code** — `src=` and `lines=` quote the file; the CLI reads the lines, the model does not retype them. Panel D5 quotes the renderer; here is the parser reading frontmatter:

```js src=src/parse.js lines=17-24
```

- **Reference checks** — a span like `src/render.js:53` in prose gets checked at render time; a missing file or a past-the-end line warns
- **The STE writing check** — rules adapted from ASD-STE100: sentence length, passive voice, wordy phrases. Warn only by default; `style: strict` refuses a failing draft
- **Three themes** — blueprint, shadcn, paper, plus an online catalog; `am theme add` installs one
- **Four templates** — sheet board, doc explainer, canvas board, video

## G The video mode

`am video` renders a draft into a 3Blue1Brown-style explainer:

```kv cols=2
Voice: elevenlabs cloud, or a local CLI TTS (edge-tts, piper, ...)
Output: a video player page, or --mp4 / --webm for a file
Savings: about 18x fewer output tokens, 12x faster
Picture: step-by-step animation, driven by the script
```

## H Always-on mode and upkeep

- **Always-on mode** — the agent answers as a page every time, no plain text first
- **`am serve`** — serve pages over http; `--lan` for the local network, `--tailscale` for your tailnet
- **`am config`** — auto-open, default theme, output folder and more
- **`am clean`** — delete old pages, videos and the voice cache
- **`am lint`** — run the writing check only, no page

## I What this fork adds

The abilities this repo carries beyond upstream:

```tree list fold
Reading
  Whole-page folding | collapse: true folds every panel into a contents list
  Panel drag | the reader reorders panels, the layout replans
  The canvas board | a pannable, zoomable template; panels pin to spots
Remarks
  Select-to-remark | drag over any text, one line, saved as you click away
  Block remarks | a paragraph, list, table or tree row as a whole
  Quoted replies | the Reply carries the original words
Code and trees
  Code folding | a long block folds to its head and tail
  Foldable trees | tree fold, a native details element
Pictures
  Click to enlarge | any image opens in the viewer, zoom and pan
```

Every line is tryable on this page: folds sit in the panel heads, remarks in the toolbar, the folding tree in D4.

## J Install and read on

| Way | How |
| --- | --- |
| Let your agent install it | have it read INSTALL.md in the repo and follow it |
| One command | `npx skills add QingYunA/answer-me-with-html` |
| Claude Code plugin | `/plugin marketplace add QingYunA/answer-me-with-html` |
| This machine's deployment | `D:\Apps\answer-me-with-html`; update.cmd syncs from this repo |

Read on:

- Component syntax: `am help <component>`; draft format: `am help format`
- Deep examples: `examples/` in the repo — the TCP handshake, contracts, an architecture map
- Theme catalog: answer-me-with-html.com/themes/
- This page's source: `docs/intro/intro.en.md` in the repo, an ordinary draft

```callout
This page proves the tool: everything you just read came from one Markdown draft under 600 lines.
```
