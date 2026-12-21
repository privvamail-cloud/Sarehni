# WhatsApp UI — implementation spec

**Target:** reproduce the WhatsApp Android interface (light + dark) closely enough to build a pixel-faithful clone.
**Prepared:** 21 December 2026.
**Ground truth:** the five screenshots supplied with this brief — WhatsApp Android, Arabic RTL, light theme (chat list, conversation, calls, updates, settings). Where any published source disagrees with the screenshots, the screenshots win.
**Status:** every number below is either measured from those screenshots or cited to a URL. Nothing is a guess that isn't labelled as one.

---

## 0. How to read this document

### 0.1 Provenance tags

| Tag | Meaning |
| --- | --- |
| **[M]** | Measured from the supplied screenshots by pixel sampling / edge detection. |
| **[S]** | Cited from an external source (URL in §12). Not visible in the screenshots. |
| **[M≈S]** | Measured value matches a cited token; either can be used. |
| **[?]** | Estimated from glyph height or otherwise uncertain; treat as ±1 unit and verify in the live app. |

### 0.2 Measurement basis

* Screenshots are **1080 × 2340 px** (the settings screen is 1080 × 3261 because it is a long scrolled capture).
* Assumed device density **2.75×** (440 dpi, i.e. a 1080 × 2340 panel at 393 × 851 dp). This is the density that makes the round numbers land on whole dp (48 dp avatar, 56 dp FAB, 80 dp tab bar, 24 dp icons), so **dp = px ÷ 2.75** throughout.
* System chrome in these captures: status bar **92 px (33 dp)**, gesture bar **~45 px (16 dp)** at the bottom. Both are device-specific — use the platform inset, not these numbers.
* Arabic RTL: every horizontal measurement below is given in *visual* px (left→right as seen), and the RTL mirroring rule for it is stated in §9.
* Sizes are rounded to the nearest 0.5 dp. Where a measured px value lands within ~1 dp of a standard design value (24, 48, 56, 80), the standard value is quoted and the measured px is shown beside it so you can verify. Where a value only exists as a web-px value from a source, it is labelled `px (web)`.

### 0.3 The header is white — measured, not assumed

This one matters because two versions of the app are in circulation, and getting it wrong repaints the whole product. In **his** screenshots the header is **white**, with a green wordmark on the chat list and black text in the conversation. Nothing in the header band is green except the wordmark glyphs themselves.

Evidence, sampled row by row across the full 1080 px width of both screenshots:

| Screen | Rows sampled | Dominant colour per row | Green pixels in the top 300 px |
| --- | --- | --- | --- |
| Chat list | y = 10, 40, 70, 100, 130, 160, 190, 220, 250, 260 | `#FFFFFF` in every one | 1,816 of 324,000 — bounding box **x 862–1031, y 135–191**, which is exactly the "واتساب" wordmark |
| Conversation | y = 10, 40, 70, 100, 130, 160, 190, 220, 250 | `#FFFFFF` in every one | 5,978 of 324,000 — bounding box **x 32–586, y 289–299**, which is the first outgoing bubble below the header, not the header |

Text colour, measured on the glyphs themselves:

| Element | Darkest glyph pixel | Verdict |
| --- | --- | --- |
| "واتساب" (chat list) | `#109C55` | **green `#1DAA61` text on white** |
| "Rania" (conversation) | `#000002`, modal `#0C1013` | **near-black `#0A0A0A` text on white** |

The first non-white row below the conversation header is the wallpaper at **y = 257 px** (`#EBEBE9` hairline, then `#F5F1EB`), and the first non-white row below the chat-list header is the search field at **y = 269 px** (`#F6F5F3`). With the status bar at 92 px in these captures, that puts both headers at **60 dp (165 px)** tall.

**So: do not paint a green header bar.** A solid `#075E54` / `#008069` / `#25D366` bar with white text is the **pre-2024 WhatsApp skin** (and the look of several clones); it is a *different version* from the one in these screenshots. If a build reference shows a green bar, it does not match his app.

---

## 1. Design tokens

Drop this in as the single source of truth. Names are chosen to map onto WhatsApp's own WDS variable set (`background-wash-plain`, `surface-default`, `content-default`, `content-deemphasized`, `accent`, …) so values can be swapped later.

```css
:root,
[data-wa-theme="light"] {
  /* surfaces */
  --wa-bg-app:          #FFFFFF;   /* chat list, calls, updates, settings panels  [M] */
  --wa-bg-search:       #F6F5F3;   /* search field, hover/selected rows            [M] */
  --wa-bg-chat:         #F5F1EB;   /* conversation wallpaper base                  [M] */
  --wa-doodle:          #E8E1D8;   /* wallpaper doodle stroke                      [S] */
  --wa-panel-header:    #FFFFFF;   /* app bar + chat header                        [M] */
  --wa-divider:         #E6E6E6;   /* hairlines                                    [M≈S, measured #E7E7E7] */

  /* bubbles */
  --wa-bubble-in:       #FFFFFF;   /* incoming                                     [M] */
  --wa-bubble-out:      #D9FDD3;   /* outgoing                                     [M] */
  --wa-bubble-in-text:  #0A0A0A;   /*                                               [M] */
  --wa-bubble-out-text: #0A0A0A;   /*                                               [M] */
  --wa-meta-in:         #666666;   /* in-bubble time, incoming                     [M≈S] */
  --wa-meta-out:        #576554;   /* in-bubble time + delivered ticks, outgoing   [M≈S] */
  --wa-quote-in-bg:     #F6F5F4;   /* reply quote block, incoming                  [M≈S] */
  --wa-quote-out-bg:    #D6F3CF;   /* reply quote block, outgoing                  [M≈S] */
  --wa-date-pill-bg:    #FEFEFD;   /* "اليوم" date chip                            [M] */
  --wa-date-pill-text:  #666666;   /*                                               [M] */

  /* brand / action */
  --wa-accent:          #1DAA61;   /* wordmark, FAB, badge, rings, caret, quote bar [M] */
  --wa-on-accent:       #FFFFFF;   /*                                               [M] */
  --wa-tick-read:       #53BDEB;   /* read receipts (blue double tick)              [S] */
  --wa-online:          #25D366;   /* online dot / legacy unread                    [S] */
  --wa-danger:          #EA0038;   /* missed-call names                             [S] */

  /* text + controls */
  --wa-text:            #0A0A0A;   /* primary text                                  [M] */
  --wa-text-secondary:  #666666;   /* previews, timestamps, subtitles               [M≈S] */
  --wa-icon:            #0A0A0A;   /* action + tab icons                            [M] */
  --wa-chip-border:     #CCCCCC;   /* outlined filter chip                          [S] */
  --wa-chip-active-bg:  #D9FDD3;   /* selected filter chip                          [M] */
  --wa-chip-active-text:#15603E;   /* selected filter chip label                    [S] */
  --wa-tab-pill:        #D9FDD3;   /* active bottom-tab pill                        [M] */
  --wa-composer-bg:     #FFFFFF;   /* input pill                                    [M] */
  --wa-composer-hint:   #666666;   /* "مراسلة" placeholder                          [M] */

  /* geometry */
  --wa-radius-bubble:   20px;      /* 20 dp — see §5.2                              [M] */
  --wa-radius-tail:     7px;       /* tail width                                    [M] */
  --wa-radius-pill:     999px;
  --wa-radius-fab:      16px;      /*                                                [M] */
  --wa-shadow-bubble:   0 1px 0.5px rgba(11,20,26,.13); /* [S], not visible on Android */
}

[data-wa-theme="dark"] {
  /* WDS dark theme — all [S] */
  --wa-bg-app:          #161717;
  --wa-bg-search:       #2D2E2E;
  --wa-bg-chat:         #161717;
  --wa-doodle:          #292C2B;
  --wa-panel-header:    #1D1F1F;
  --wa-divider:         #2D2E2E;

  --wa-bubble-in:       #242626;
  --wa-bubble-out:      #144D37;
  --wa-bubble-in-text:  #FAFAFA;
  --wa-bubble-out-text: #FAFAFA;
  --wa-meta-in:         #A7A8A8;
  --wa-meta-out:        #A1B8AF;
  --wa-quote-in-bg:     #1D1E1E;
  --wa-quote-out-bg:    #103E2C;
  --wa-date-pill-bg:    #1D1F1F;
  --wa-date-pill-text:  #A5A5A5;

  --wa-accent:          #21C063;
  --wa-on-accent:       #0A0A0A;
  --wa-tick-read:       #53BDEB;

  --wa-text:            #FAFAFA;
  --wa-text-secondary:  #A2A2A2;
  --wa-icon:            #FAFAFA;
  --wa-chip-border:     #2D2E2E;
  --wa-chip-active-bg:  #103529;
  --wa-chip-active-text:#D9FDD3;
  --wa-tab-pill:        #103529;
  --wa-composer-bg:     #242626;
  --wa-composer-hint:   #A7A8A8;
}
```

> If you need to match the **pre-2025 WhatsApp Web skin** instead, the older palette is: wallpaper `#EFEAE2`, outgoing `#D9FDD3`, incoming `#FFFFFF`, dark surfaces `#111B21` / `#202C33`, dark outgoing `#005C4B`, dark text `#E9EDEF`, muted `#8696A0`, accent `#00A884` **[S]**. Do not mix the two sets.

### 1.1 Colour notes worth knowing

* **The brand green used in the UI is `#1DAA61`, not the marketing `#25D366`.** The wordmark, FAB, unread badge, status rings and the composer caret all sample to `#1DAA61` (±1 in JPEG) across four of the five screenshots **[M]**. Teams that drop `#25D366` in get a visibly brighter, more saturated UI than the real app.
* **Outgoing bubble is `#D9FDD3`** — sampled `#D8FDD2` in both the conversation and the active filter chip **[M]**. It is the same green in both places.
* **Delivered ticks are not black.** They are `#576554` (a desaturated green-grey) on outgoing bubbles and `#666666` on incoming ones **[S, matches measured `#5F6160`]**.
* **Read ticks are `#53BDEB`** **[S]**. The screenshots do show blue ticks, but the stroke is ~1.5 dp wide and JPEG chroma subsampling makes an exact sample unreliable, so the cited token is the value to use.
* **Missed-call names** render in `#EA0038` **[S]**; measured pixels in the calls screenshot come out darker (`#A50F11`) purely from anti-aliasing on thin Arabic strokes.
* **Secondary text** measures `#5E6265`–`#606163`, which is the `#666666` token after JPEG **[M≈S]**.

---

## 2. Typography

### 2.1 Families

| Platform | Family | Evidence |
| --- | --- | --- |
| Android | The **system sans**: Roboto for Latin, Noto Sans Arabic (the platform Arabic fallback) for Arabic. WhatsApp ships no custom UI typeface on Android — the glyph shapes in the screenshots are stock Roboto / Noto Sans Arabic. | **[M]** glyph shapes |
| Web / desktop | `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif` | **[S]** WhatsApp Web's font stack as mirrored in `whatsapp.css` |

Weight usage: **400** for body, previews, timestamps; **500** for names, section headers, tab labels and the wordmark; **600** only where a source uses it (web chat header). Do not use 700 anywhere in the chrome.

### 2.2 Scale

Sizes marked [?] are derived from glyph heights (em ≈ measured glyph span ÷ 0.7 for Latin caps, ÷ 1.15 for Arabic with dots) and are good to ±1 sp. The `px (web)` column is WhatsApp Web's own value where a source publishes one.

| Role | Android | Weight | Colour | Measured evidence | Web reference |
| --- | --- | --- | --- | --- | --- |
| App-bar wordmark ("واتساب") | 20 sp | 500 | `--wa-accent` | bbox 168 × 57 px = 61 × 21 dp **[M]** | — |
| Search placeholder | 15 sp | 400 | `--wa-text-secondary` | glyph span 49 px = 17.8 dp **[M]** | 15 px |
| Filter chip label | 14 sp | 400 | `#666666` / active `#15603E` | span 31–36 px **[M]** | — |
| Section header ("مؤرشفة", "الحديثة", "الحالة") | 15 sp | 500 | `--wa-text` | span 49 px **[M]** | — |
| Chat-list name | 17 sp | 500 | `--wa-text` | cap height 34 px = 12.4 dp **[M]** | 17 px / 400 |
| Chat-list preview | 14 sp | 400 | `--wa-text-secondary` | span 45 px **[M]** | 14 px |
| Chat-list timestamp | 11.5 sp | 400 | `--wa-text-secondary` | span 29 px **[M]** | 12 px |
| Unread badge count | 11 sp | 500 | `#FFFFFF` | — | — |
| Chat-header name | 17 sp | 500 | `--wa-text` | **[?]** | 16 px / 600 |
| Chat-header status ("متصل الآن") | 13 sp | 400 | `--wa-text-secondary` | **[?]** | 13 px |
| **Bubble text** | 16 sp | 400 | `--wa-bubble-*-text` | Arabic glyph span 55 px = 20 dp **[M]** | **14.2 px / 19 px line-height** |
| Bubble time + ticks label | 11 sp | 400 | `--wa-meta-*` | span 29 px **[M]** | 11 px |
| Reply-quote sender | 12.5 sp | 500 | `--wa-accent` | **[M]** | 12.5 px |
| Reply-quote body | 14 sp | 400 | `--wa-text-secondary` | **[M]** | 14 px |
| Date pill | 12 sp | 500 | `--wa-date-pill-text` | pill 39 × 24 dp **[M]** | 12.5 px |
| Bottom-tab label | 10.5 sp | 500 active / 400 inactive | `--wa-icon` | glyph 20–27 px = 7.3–9.8 dp **[M]** | — |
| Calls-row name | 17 sp | 400 | `--wa-text` (missed: `--wa-danger`) | **[M]** | — |
| Calls-row meta line | 13 sp | 400 | `--wa-text-secondary` | **[M]** | — |
| Settings-row title | 16 sp | 400 | `--wa-text` | **[M]** | — |
| Settings-row subtitle | 14 sp | 400 | `--wa-text-secondary` | **[M]** | — |

Line heights: bubble text **1.35** (≈ 21.5 dp at 16 sp — this is what makes a one-line bubble 42.5 dp tall, §5.1); list rows 1.25; headers 1.2.

---

## 3. Global geometry

Reference frame: **393 × 851 dp**.

| Element | Value | Provenance |
| --- | --- | --- |
| Screen side padding (search field, FAB, message column) | 12 dp / 12 dp / 11 dp | **[M]** 34 px, 34 px, 30 px |
| Section content inset (chips row, list text) | 16 dp | **[M]** |
| App bar (chat list) | 60 dp | **[M]** 165 px, inferred from the search-field gap |
| Chat header | 60 dp | **[M]** 165 px (divider at y 257 px − status bar 92 px) |
| Bottom tab bar | 80 dp | **[M]** 222 px |
| Standard icon box | 24 dp | **[M]** 66 px |
| Hairline | 1 px (1 dp at 1×, 0.36 dp at 2.75×) | **[M]** |

---

## 4. Screen 1 — chat list

### 4.1 App bar

| Item | Spec | Provenance |
| --- | --- | --- |
| Height | 60 dp, background `--wa-bg-app` (white) | **[M]** |
| Wordmark | "واتساب", 20 sp / 500, `--wa-accent`, right-aligned (RTL), 16 dp from the trailing edge | **[M]** |
| Overflow | vertical 3-dot, 24 dp box, glyph 12 px wide × 46 px tall (4.4 × 16.7 dp), glyph centred **22 dp** from the leading edge | **[M]** |
| Divider under bar | none in the chat list | **[M]** |

### 4.2 Search field

| Item | Spec | Provenance |
| --- | --- | --- |
| Size | 368 × 48 dp (1012 × 134 px), radius 24 dp (fully rounded) | **[M]** |
| Inset | 12 dp left and right, 8 dp below the app bar | **[M]** |
| Fill | `--wa-bg-search` `#F6F5F3` | **[M]** |
| Magnifier | 24 dp box, glyph 48 px = 17.5 dp, sitting **28 dp from the pill's trailing (right) edge** in RTL | **[M]** (icon at x 919–967 px of a pill ending at 1045 px) |
| Placeholder | "اسأل Meta AI أو ابحث", 15 sp, `#666666`, right-aligned beside the icon with a **13 dp gap**; the leading half of the pill is empty | **[M]** |

> RTL quirk worth copying: the placeholder is **not** centred. It is right-aligned against the magnifier, which itself sits at the trailing edge.

### 4.3 Filter chips row

| Item | Spec | Provenance |
| --- | --- | --- |
| Height | 32 dp (88 px), radius 16 dp | **[M]** |
| Gap between chips | 7 dp (19 px) | **[M]** |
| Row inset | 16 dp at the trailing edge (right in RTL) | **[M]** |
| Idle chip | fill `#FFFFFF`, 1 px border `#CCCCCC`, label 14 sp `#666666`, 16 dp horizontal padding | **[M]/[S]** |
| Active chip ("الكل") | fill `#D9FDD3`, **no border**, label `#15603E` | **[M]/[S]** |
| "+" chip | 36 × 32 dp pill with an 18 dp plus glyph | **[M]** |
| Order (RTL, right→left) | الكل · غير مقروءة ٧ · المفضلة · المجموعات · + | **[M]** |

### 4.4 List rows

| Item | Spec | Provenance |
| --- | --- | --- |
| Row height | **78 dp (214 px)** — centre-to-centre measured at 214 px repeatedly | **[M]** |
| Avatar | **48 dp (131 px)** circle, 11 dp from the trailing edge | **[M]** |
| Name | 17 sp / 500, right-aligned (RTL), single line, ellipsis | **[M]** |
| Preview | 14 sp / 400 `#666666`, single line, 4 dp under the name | **[M]** |
| Timestamp | 11.5 sp, `#666666`, at the leading edge, 8 dp inset, top-aligned with the name | **[M]** |
| Unread badge | **20 dp** circle (56 px tight / 64 px with AA), fill `--wa-accent`, 11 sp white count, sitting under the timestamp at the leading edge | **[M]** |
| Delivery ticks in preview | 16 dp, `#53BDEB` when read, `#666666` when delivered | **[M]/[S]** |
| Pin indicator | 16 dp pin glyph under the timestamp | **[M]** |
| Row divider | **none** — rows are separated by whitespace only | **[M]** |
| Archived row | 40 dp, 15 sp label, 24 dp archive glyph on the trailing side, chevron on the leading side | **[M]** |

### 4.5 FAB

| Item | Spec | Provenance |
| --- | --- | --- |
| Size | 56 dp (157 px measured, i.e. 57 dp — the FAB is 1 dp larger than the Material default), radius 16 dp | **[M]** |
| Fill | `--wa-accent` `#1DAA61`, icon 24 dp white | **[M]** |
| Position | 17 dp from the leading edge (left in RTL), 17 dp above the tab bar | **[M]** (x 46–202, y 1870–2026; tab bar top 2072) |
| Shadow | none visible on Android | **[M]** |

---

## 5. Screen 2 — conversation

### 5.1 Header

| Item | Spec | Provenance |
| --- | --- | --- |
| Height | 60 dp (165 px), white, 1 px divider `#EBEBE9` | **[M]** |
| Back arrow | 24 dp, at the **trailing** edge (right in RTL), pointing **right** | **[M]** |
| Avatar | **36 dp** (99 px) circle, 12 dp from the name | **[M]** |
| Name | 17 sp / 500, `#0A0A0A` (measured `#0C1013`) | **[M]** |
| Actions | video + call icons, 24 dp, 24 dp apart, on the leading side | **[M]** |
| Overflow | 3-dot 24 dp, 16 dp from the leading edge | **[M]** |

### 5.2 Bubble shape

| Property | Value | Provenance |
| --- | --- | --- |
| Corner radius | **20 dp (55 px)** on all four corners — fitted to the measured edge profile (inset vs. row offset matches a 55 px circle) | **[M]** |
| Tail | a **7 dp wide × 11 dp tall** lobe on the **top corner nearest the sender**: top-left for outgoing, top-right for incoming (in RTL). The first bubble of a group carries it; the rest are plain rounded rects | **[M]** (measured 19 px protrusion over 30 px height) |
| Single-line bubble height | **42.5 dp (117 px)** | **[M]** |
| Padding | 12 dp at the text-start edge (right in RTL), 8 dp at the end, 8 dp top and bottom | **[M]** (text bbox 22 px / 35 px from the bubble edges) |
| Gap within a group | **4 dp (10 px)** | **[M]** |
| Gap between groups | not measurable from the screenshots (other-party bubbles sit between the groups) — use 8 dp | **[?]** |
| Bubble offset from screen edge | 11 dp (30 px) on the bubble's own side | **[M]** |
| Longest measured bubble | 205 dp (565 px) ≈ 52 % of the viewport; cap text bubbles at 75 % | **[M]** |

### 5.3 Meta row (time + ticks)

* Sits **inside** the bubble on the last line, aligned to the bubble's **trailing** edge (left in RTL), 8 dp inset, baseline-aligned to the last text line.
* Order is fixed: **time, then ticks**, with the ticks on the outer edge — so in RTL you read `✓✓ ٧:٣٨ م` left→right, i.e. the ticks are the outermost element on the left **[M]**.
* Time 11 sp, `#576554` outgoing / `#666666` incoming.
* Ticks: 16 dp wide box, stroke **1.5 dp** (measured 4 px), colour `--wa-meta-out` until read, then `--wa-tick-read` `#53BDEB` **[M]/[S]**.
* If the last line has no room, the meta row drops to its own line, aligned to the same end edge, and the bubble grows by one 16 dp line.

### 5.4 Reply quote block

| Property | Value | Provenance |
| --- | --- | --- |
| Position | inset 8 dp from the bubble's text edges, above the message text | **[M]** |
| Background | `#F6F5F4` (incoming) / `#D6F3CF` (outgoing) | **[M≈S]** |
| Radius | 12 dp | **[M]** |
| Accent bar | **3.5 dp wide (10 px)**, full height of the block, on the **start** edge — right in RTL | **[M]** (bar 10 × 114 px) |
| Bar colour | `--wa-accent` `#1DAA61` for your own quoted message | **[M]** |
| Sender line | 12.5 sp / 500, `--wa-accent`, one line, ellipsis | **[M]** |
| Quoted text | 14 sp / 400, `#666666`, max 2 lines, ellipsis | **[M]** |

### 5.5 Emoji reaction badge

| Property | Value | Provenance |
| --- | --- | --- |
| Shape | **circle**, 29 dp (80 px) for a single reaction; a pill once 2+ reactions stack | **[M]** |
| Fill | `#FFFFFF`, 1 px hairline + soft shadow | **[M]** |
| Emoji | 15 dp | **[M]** |
| Placement | overlaps the bubble's **bottom** edge: the badge centre sits ~7 dp below the bubble's bottom, i.e. it covers ~14 dp of the bubble and hangs ~15 dp past it | **[M]** |
| Horizontal anchor | aligned to the bubble's **tail-side** edge (left for outgoing in RTL), 8 dp in | **[M]** |
| Stacking | z-index above the bubble; the bubble's own bottom padding is not increased | **[S]** |

### 5.6 Date pill

| Property | Value | Provenance |
| --- | --- | --- |
| Size | 39 × 24 dp (108 × 66 px), radius 12 dp (fully rounded) | **[M]** |
| Fill / text | `#FEFEFD` / 12 sp / 500 `#666666` | **[M]** |
| Position | horizontally centred in the message column, ~8 dp above and below | **[M]** |
| Labels | اليوم · أمس · weekday · dd/mm/yyyy | **[S]** |

### 5.7 Composer

| Item | Spec | Provenance |
| --- | --- | --- |
| Bar height | ~56 dp, background **the wallpaper continues behind it** (not a separate bar colour) | **[M]** |
| Input pill | 51 dp tall (141 px), radius 25.5 dp, fill `#FFFFFF` | **[M]** |
| Mic FAB | **48 dp** (134 px) circle, `--wa-accent`, white 24 dp mic, 9.5 dp from the leading edge (left in RTL) | **[M]** |
| Leading icons | camera + paperclip, 24 dp, inside the pill, 24 dp apart, `#54656F` | **[M]** |
| Trailing icon | emoji / sticker glyph, 24 dp, inside the pill at the trailing (right) edge | **[M]** |
| Caret | 2 dp wide, `--wa-accent` green | **[M]** |
| Placeholder | "مراسلة", 15 sp, `#666666` | **[M]** |
| Send button | replaces the mic FAB once text is entered (same 48 dp circle) | **[S]** |
| System gesture bar | white strip below the composer, 16 dp | **[M]** |

---

## 6. Screens 3–5 — calls, updates, settings

### 6.1 Calls (screenshot 3)

| Item | Spec | Provenance |
| --- | --- | --- |
| App bar | 60 dp, title "المكالمات" 20 sp / 500 black, search + 3-dot 24 dp | **[M]** |
| Quick-action row | five 48 dp grey circles (`#F6F5F3`) with 24 dp glyphs and 12 sp labels: مكالمة · جدولة · لوحة الأرقام · اسألهم · المفضلة | **[M]** |
| Section header | "الحديثة", 15 sp / 500 | **[M]** |
| Row height | **53 dp avatar**, rows on a 78 dp rhythm (146 px avatar, 214 px pitch) | **[M]** |
| Row content | name 17 sp (missed = `--wa-danger`), meta line 13 sp `#666666` with a direction arrow, call-type glyph 24 dp at the leading edge | **[M]** |
| FAB | 56 dp `#1DAA61`, phone+ glyph | **[M]** |

### 6.2 Updates / status (screenshot 4)

| Item | Spec | Provenance |
| --- | --- | --- |
| Section headers | "الحالة" and "الحالات الحديثة", 15 sp / 500 | **[M]** |
| Status avatar | **39 dp (108 px)** with a **2.5 dp (7 px) ring** in `--wa-accent`; ring gap 2 dp | **[M]** |
| Ring states | unseen = solid `#1DAA61`; seen = `#C2BDB8` | **[M]/[S]** |
| Rows | 78 dp rhythm, name 17 sp, meta 13 sp `#666666` | **[M]** |
| Action buttons | two stacked FABs on the leading side: 48 dp white "pencil" pill (radius 16 dp) and 56 dp green camera FAB | **[M]** |
| Lock icon | 40 dp grey circle (`#F6F5F3`) with a 24 dp lock, in the section header row | **[M]** |

### 6.3 Settings (screenshot 5)

| Item | Spec | Provenance |
| --- | --- | --- |
| Header | avatar 36 dp + title "Mohamed Ahm…" 20 sp, actions: edit, share, search, 24 dp | **[M]** |
| Row | **89 dp (245 px)** centre-to-centre, title 16 sp `#0A0A0A`, subtitle 14 sp `#666666`, 24 dp icon at the trailing edge (right in RTL) | **[M]** |
| Divider | 1 px `#EAEAEA` | **[M]** |
| Icon colour | `#5D6266` (measured) ≈ `#54656F` | **[M]/[S]** |
| Row order | الخصوصية · القوائم · الدردشات · الشكل · رسائل جماعية · المناسبات · الإشعارات · التخزين والبيانات · عناصر تحكم ولي الأمر · الوصول · لغة التطبيق · المساعدة والملاحظات | **[M]** |

---

## 7. Message bubble anatomy

```
OUTGOING (RTL) — first bubble of a group          INCOMING (RTL)
┌──────────────────────────────╮                  ╭──────────────────────────────┐
│                              │                  │                              │
│  نص الرسالة هنا        ٧:٣٨ م ✓✓│                  │  نص الرسالة هنا       ٧:٣٨ م ✓✓│
╰──────────────────────────────╯                  ╰──────────────────────────────╯
 ╰ tail 7×11 dp on the TOP-left                    tail on the TOP-right ╯
 radius 20 dp everywhere else                      radius 20 dp everywhere else

WITH A QUOTE                        WITH A REACTION
╭──────────────────────────────╮    ╭──────────────────────────────╮
│ ┌─────────────────────────┐▌ │    │  خلاص قولتلو       ٧:٤٠ م ✓✓ │
│ │ أنت                     │▌ │    ╰───────────────┬──────────────╯
│ │ الصبح                   │▌ │                    │ ╭─────╮
│ └─────────────────────────┘▌ │                    ╰─│ 👍  │ 29 dp circle
│ هههههههههه          ٧:٤٠ م ✓✓│                      ╰─────╯
╰──────────────────────────────╯
   ▌ = 3.5 dp accent bar on the START edge (right in RTL)
```

### 7.1 Text message
Bubble fill `#D9FDD3` (out) / `#FFFFFF` (in); text 16 sp; meta row inline as in §5.3; radius 20 dp; tail only on the first bubble of a run.

### 7.2 Reply
Quote block first (radius 12 dp, accent bar on the start edge), then the message text, then the meta row. The quote block is inset 8 dp from the bubble's text edges, so the bubble grows by the block height + 4 dp.

### 7.3 Reaction
29 dp white circle, 15 dp emoji, overlapping the bubble's bottom edge, anchored to the tail-side edge (§5.5). Two or more reactions merge into a single pill: overlapping 15 dp emoji, then a 11 sp count in `#666666`, padding 4 dp × 8 dp, radius 14 dp.

### 7.4 Document
**Not present in the screenshots — this section is structural and must be verified against the live app before pixel-locking.**
Structure: a 40 dp rounded square tile on the start side (fill `#FFFFFF` at 60 % for incoming, `#000000` at 8 % for outgoing) containing a 24 dp document glyph; to its right a 2-line stack — filename 15 sp `#0A0A0A` truncated with ellipsis, then `PDF · 2 pages · 1.2 MB` in 12 sp `#666666`; a 24 dp download glyph on the end side. Card width follows the media max width of 336 px (web) **[S]**, bubble padding unchanged. Media bubbles keep the same 20 dp radius.

### 7.5 Voice note
**Not present in the screenshots — structural only, verify before pixel-locking.**
Structure: 34 dp circular play/pause button on the start side (`--wa-accent` glyph), a waveform of ~30 bars (2 dp wide, 3 dp gap, 3–10 dp tall, played portion in `--wa-accent`, unplayed in `#666666` at 35 %), a draggable 10 dp thumb, duration `0:14` in 11 sp `#666666` on the end side, and a 34 dp sender avatar that appears only while playing (incoming, group chats). Meta row stays inline at the bottom end. **[S]** for the max media width (336 px), rest is structural.

### 7.6 Image / video
**Not in the screenshots.** Media fills the bubble width, radius 20 dp with the same 3 dp inner padding as text; a 2×2 grid uses 165 × 165 px cells and a single video is 171 px tall **[S]**. A caption renders in the same 16 sp text below the media with the meta row overlapping the media's bottom-right corner.

### 7.7 Link preview
**Not in the screenshots.** A card under the text: 1 px divider, 4 dp padding, 12.5 sp `--wa-accent` link line, 14 sp `#666666` description, 48 dp thumbnail on the end side, radius 8 dp **[S]**.

---

## 8. Icons and the bottom tab bar

### 8.1 Icon system

| Property | Value | Provenance |
| --- | --- | --- |
| Box | 24 × 24 dp | **[M]** |
| Optical glyph size | 17–20 dp inside the box (measured 44–56 px of 66 px) | **[M]** |
| Stroke | **1.5 dp** (measured 4 px on the tick glyph) | **[M]** |
| Caps / joins | rounded | **[M]** |
| Style | outline for actions (camera, paperclip, phone, video, search, overflow), filled glyphs for the five tab icons | **[M]** |
| Colour | `--wa-icon` `#0A0A0A`; secondary chrome `#5D6266` | **[M]** |

Icons used in the captured screens: overflow (3 dots), search, back arrow, video camera, phone handset, camera, paperclip, sticker/emoji, mic, send, plus, pin, archive/download, lock, pencil, share, person, calendar, grid, bell, storage ring, parent-controls shield, accessibility figure, globe, help question mark, single tick, double tick.

### 8.2 Bottom tab bar

| Property | Value | Provenance |
| --- | --- | --- |
| Height | **80 dp (222 px)** | **[M]** |
| Background | `#FFFFFF`, 1 px top divider `#E7E7E7` | **[M]** |
| Items | 5, equal width **78.5 dp** (216 px) | **[M]** |
| Icon | 24 dp, centred, **17 dp below the bar's top edge** | **[M]** |
| Active indicator | **64 × 32 dp** (176 × 88 px) pill, radius 16 dp, `--wa-tab-pill` `#D9FDD3`, centred on the icon | **[M]** |
| Label | 10.5 sp, 12 dp below the icon, `#0A0A0A`; active is 500 weight, inactive 400 | **[M]** |
| Icon colour | `#0A0A0A` in **both** states — the pill alone marks the active tab | **[M]** |
| Order (RTL, right→left) | الدردشات · التحديثات · المجتمعات · المكالمات · أنت | **[M]** |

Tab glyphs: **الدردشات** filled speech bubble with a small tail and a badge dot when unread; **التحديثات** filled dashed circle inside a ring; **المجتمعات** filled cluster of three people; **المكالمات** handset outline; **أنت** the user's own avatar in a 24 dp circle (falls back to a person glyph).

State matrix:

| State | Icon | Pill | Label |
| --- | --- | --- | --- |
| Inactive | `#0A0A0A` outline/fill | none | 400 weight, `#0A0A0A` |
| Active | `#0A0A0A` | `#D9FDD3` 64 × 32 dp | 500 weight, `#0A0A0A` |
| Unread | icon + 8 dp `--wa-accent` dot at the top-end of the glyph | as per state | as per state |

---

## 9. RTL rules (Arabic)

The screenshots are RTL; every rule below is observable in them **[M]**.

1. **Everything mirrors horizontally.** App-bar title to the right, overflow to the left; chat-list avatars to the right of the text; timestamps at the left; badges under the timestamp at the left; FAB bottom-left; tab bar ordered right→left; settings icons at the right.
2. **Back arrow points right** and sits at the right edge of the chat header.
3. **Bubble tails mirror:** outgoing tail at the **top-left**, incoming at the **top-right**.
4. **Meta row mirrors:** time then ticks, with the ticks outermost — the leftmost element on an outgoing bubble.
5. **Quote accent bar** moves to the **right** edge of the quote block.
6. **Reaction badge** anchors to the tail-side edge, so it hangs at the bubble's bottom-left on outgoing messages.
7. **Search field content** is right-aligned: magnifier at the right edge, placeholder beside it, empty space at the left.
8. **Status bar mirrors**: clock at the right, system icons at the left.
9. Numbers and times use Arabic-Indic digits (`٧:٣٨ م`) with the meridiem suffix after the time; keep the time string bidi-isolated so the ticks stay on the correct side.

Implementation note: build LTR, then mirror with `dir="rtl"` + logical properties (`margin-inline`, `inset-inline`, `border-inline-start`). The only places that need explicit overrides are the bubble tail (SVG/clip-path) and the tick order.

---

## 10. Dark mode

Not captured in the screenshots — all values **[S]** from the WDS dark palette.

| Element | Light | Dark |
| --- | --- | --- |
| App / panel background | `#FFFFFF` | `#161717` |
| Header | `#FFFFFF` | `#1D1F1F` |
| Chat wallpaper | `#F5F1EB` | `#161717` |
| Wallpaper doodle | `#E8E1D8` | `#292C2B` |
| Incoming bubble | `#FFFFFF` | `#242626` |
| Outgoing bubble | `#D9FDD3` | `#144D37` |
| Primary text | `#0A0A0A` | `#FAFAFA` |
| Secondary text | `#666666` | `#A2A2A2` |
| In-bubble meta (in / out) | `#666666` / `#576554` | `#A7A8A8` / `#A1B8AF` |
| Accent | `#1DAA61` | `#21C063` |
| On-accent | `#FFFFFF` | `#0A0A0A` |
| Read tick | `#53BDEB` | `#53BDEB` |
| Date pill | `#FEFEFD` / `#666666` | `#1D1F1F` / `#A5A5A5` |
| Quote block (in / out) | `#F6F5F4` / `#D6F3CF` | `#1D1E1E` / `#103E2C` |
| Active chip / tab pill | `#D9FDD3` | `#103529` |
| Composer pill | `#FFFFFF` | `#242626` |
| Divider | `#E6E6E6` | `#2D2E2E` |

Dark-mode wallpaper keeps the same doodle tile at reduced contrast; do not invert the artwork (it reads as noise), just lower the stroke to `#292C2B`.

---

## 11. Build checklist

1. Set the type scale from §2.2 first — bubble height and row rhythm fall out of it, and they are the two things that make a clone read as "not quite WhatsApp".
2. Radius **20 dp** on bubbles, **16 dp** on FABs and the tab pill, **12 dp** on the quote block and date pill, fully rounded on search, chips and the composer pill.
3. Tail: 7 × 11 dp lobe on the first bubble of each run, on the sender's top corner.
4. Meta row inline on the last line, ticks outermost.
5. Green is `#1DAA61` for UI, `#D9FDD3` for the outgoing bubble. Two different greens, both required.
6. Tab bar 80 dp with a 64 × 32 dp pill and near-black icons in both states.
7. Mirror everything for RTL (§9) — do not hand-position two layouts.

---

## 12. Sources

Cited for values that cannot be measured from the screenshots:

1. **WDS light/dark token values** (chat bg, bubbles, meta colours, quote blocks, date chip, dark palette, tick blue, senders palette) — `https://github.com/chomosuke9/wazzapclients/blob/v0.58.0/internal/ui/theme.go` — the file states its values come from `WDSLightTheme` / `WDSDarkTheme`, i.e. the `--WDS-*` variables of web.whatsapp.com's CSS. Its light values match the screenshots exactly (`#f5f1eb`, `#d9fdd3`, `#1daa61`), which is why the same source is trusted for the dark theme.
2. **WhatsApp Web component metrics** (bubble padding 9/7 px, 7.5 px web radius, 13 px tail height, media max width 336 px, 165 × 165 grid cells, 171 px video, 40 px template buttons, reaction offsets, 49 px avatar, 59 px header) — `https://github.com/froggy1014/wa-ui/blob/main/DESIGN.md`.
3. **WhatsApp Web palette + font stack** (`ui-sans-serif, system-ui, -apple-system, "Segoe UI", Helvetica, Arial`; `#d9fdd3` outgoing, `#005c4b` dark outgoing, `#53bdeb` read ticks, `#efeae2` legacy wallpaper) — `https://github.com/crafter-station/whatsapp-components` (`registry/whatsapp/whatsapp.css`).
4. **WDS variable naming** (confirms the token structure: `background-wash-plain`, `surface-default`, `content-default`, `content-deemphasized`, `accent`, …) — `https://github.com/catppuccin/userstyles/blob/main/styles/whatsapp-web/catppuccin.user.less`.
5. **Material 3 navigation bar** (the 80 dp container the tab bar matches) — `https://m3.material.io/components/navigation-bar/specs`.
6. **WhatsApp brand assets and guidelines** — `https://about.meta.com/brand/resources/whatsapp/whatsapp-brand/` (usage rules; it does not publish hex values, which is why the UI greens above are measured rather than taken from brand guidance).

`web.whatsapp.com` could not be fetched directly (it serves a "browser not supported" interstitial to non-browser clients), so the WDS values above come from the repositories that mirror its compiled CSS rather than from the stylesheet itself.

---

## 13. Confidence and gaps

**High confidence (measured directly, multiple instances):** bubble fill and radius, wallpaper base, accent green, tab bar height and pill, FAB, avatars, row rhythm, search field, chips, composer, header heights, tail geometry, meta-row placement, RTL mirroring.

**Medium confidence (derived from glyph heights, ±1 sp):** all type sizes marked [?] — verify against the live app at 100 % font scale. The screenshots appear to be at the default font scale, but this was inferred, not proven.

**Low / not covered by the screenshots — verify before shipping:**
* Dark mode (fully sourced, none of it measured).
* Document, voice, image/video, link-preview, sticker, GIF and location bubbles (structure only; the media metrics in §7 are WhatsApp **Web** values in CSS px, which will not map 1:1 to Android dp).
* Typing indicator, in-chat search, message selection toolbar, swipe-to-reply, context menus.
* Landscape and tablet layouts.
* Motion: none of the animations (send, bubble appear, tab pill morph, FAB) can be read from stills.
