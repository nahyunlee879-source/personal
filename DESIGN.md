# Edition 09 — layered editorial imagery

Responds to the user's clarification: improve visual quality rather than remove visual elements. The homepage uses licensed third-party 3D renders, integrated with a layered live read-only task preview, project-specific typographic compositions, asymmetric gallery treatments and restrained hover motion. The image compositions are editorial visual studies, not representations of the user's completed projects. The live data continues to come from the original Focus Desk storage. Assets are served from Unsplash's CDN, with CSS color fallback if unavailable; not independently hosted. Credits: [Muriel Liu](https://unsplash.com/photos/dstk031lVXY), [Christian Boragine](https://unsplash.com/photos/J0TVQwQ0wqE), [Unsplash License](https://unsplash.com/license). No proprietary brand assets or generated SVG sculptures were added. Edition 09 browser verification and image delivery checks remain pending until Actions confirms them.

# Edition 08 — editorial previews, no decorative vector icons

User feedback: previous vector icons felt artificial. Replaced the hero's four SVG sculptures and six project icons with a live read-only task preview (same data as the Focus Desk) and distinct typographic covers. Non-implemented projects are clearly marked as visual studies, not product screenshots. Preserve soft color and curved surfaces; no invented results or stock icons. The only remaining brand SVG is the small N monogram. No external image assets used. Browser QA for this edition is pending.

# Edition 07 — Soft Chrome / Creative Objects

Current art direction replaces Edition 06's flat, rectangular editorial language at the user's request. Cool milky white with ice blue, petal pink, mint and lilac; deep ink for legibility. The signature is an original sculptural ribbon motif, with gradient-rendered metal and pearl surfaces, a curved exhibition niche, pill-shaped project selection, contrasting italic display type, varied project gallery proportions, and soft atmospheric section backgrounds. Gradients are purposeful visual identity and material rendering, not default decorative CTA gradients. Functional controls retain predictable shapes, clear labels and usable focus states.

Four original inline SVG illustrations switch with the Studio Atlas: connected ribbon (Life Atelier), layered boards (Visual Atelier), language orbit (Language Lab), code object (Web experiments). They are concept illustrations, not product screenshots or evidence of completed projects. No externally generated or copied images, proprietary fonts, WebGL or paid libraries. Reduced-motion support retained. Existing tasks, storage key, context composer, filtering, export and 57-item library are preserved. Browser tests for Edition 06 previously passed; Edition 07 requires its own run. Full independent visual inspection remains open.

## Earlier design contract and research
# NAYU / Open Studio — Edition 06
## Current design contract
Independent designer's builder portfolio plus a local-first software demonstration. Audience: builder-program reviewers and creative collaborators. Primary action: try Life Atelier; secondary: inspect actual source and explore the resource index. Preserve honest project statuses and never fabricate an AI model connection, client metrics or user research.

Visual concept: an editorial studio field guide, not a generic SaaS page. Oversized typographic headline, a four-project interactive Studio Atlas with original workflow diagrams, a ruled project index, full-width ice-blue live workspace, rose case file, white/cool-gray resource library, charcoal closing. Colors: paper #f7f7fa, ink #222431, blue #425bc2, ice #dbe5f9, rose #f2dce9, mint #dceddf, lilac #e7e1f7, dark #262b3b. Heading Arial/Helvetica; system UI body; system mono for labels. No proprietary brand fonts. Spacing 4/8/12/16/24/32/48/64; 6px controls. Light mode only. Design variance 8/10; motion 4/10; density 4/10 portfolio, 7/10 app.

## Source-to-implementation matrix
- SaaS Builder UI Design and getdesign.md: explicit tokens, product classification, truthful storage states, responsive layouts.
- Taste Skill 2.5.1, UIZZE and Impeccable: clear copy, real working app, product-specific diagrams, varied editorial sections, no fake metrics or nested decorative cards.
- affectUI: transparent manual handoff and explicit context; no fake agent execution.
- Emil, Make Interfaces Feel Better, Vercel: press feedback, keyboard focus, semantic inputs, reduced-motion fallbacks, 44px major controls.
- Figma / Clay: separate pastel editorial grounds; Linear / Notion: compact workbench and labeled category colors. Adapted, not copied.
- MotionSites / Scrolltide / 60fps: short project-selection transitions and a single entrance; no scroll hijacking or unrequested WebGL.
- Footer Design / CTA Gallery: clear primary action, source link and back-to-top footer.
- Lapa Ninja / FWA / Awwwards / Siteinspire / One Page Love / Behance and other visual sources: studio portfolio, actual process narrative, meaningful project links rather than repeated marketing cards.
- All 57 provided resources appear in the searchable directory. They are external links, not installed tools or API integrations. Reference descriptions are concise classifications; live pricing and rights are not guaranteed.

## Verification
Preserved `nayu-focus-desk-v1` task storage and honest read/write states. Added a context field (session-only), Atlas switching and searchable resource index. Static source checks confirmed unique IDs, required task element references, 57 resources and original storage key. Automated Playwright browser smoke workflow covers four widths, horizontal overflow, interactions, persistence, export and corrupted storage; execution results must be checked in Actions. Official Taste Skill checker, independent visual critique and full accessibility review remain unexecuted unless separately documented. No external packages required by the website; Playwright is a test-only dependency in CI.

## Previous design research and decisions
# NAYU Builder Studio — design contract

Audience: builder-program reviewers and creative collaborators. Primary task: understand the builder's work and try a genuine prototype immediately. Edition 05 classifies the site as software: a creative tool portfolio led by the working Life Atelier app. Cool paper, graphite primary controls, ice-blue product field, rose case-study section and a charcoal closing section; 6px controls, 12px workspace shell, 24px product field, pill-shaped marketing CTAs. No invented metrics or external imagery.

## Reference-driven decisions

- [affectUI](https://www.affectui.com/docs/agent-skill): distinguish actual agent activity from a local prompt handoff. Do not fake model execution, tool traces or approval states; use these patterns only when a backend exists.
- [UIZZE anti-ui-slop](https://github.com/uizze/uizze/blob/main/skills/anti-ui-slop/SKILL.md): let the product prove itself in the first view; use truthful statuses, usable empty states and coherent design tokens.
- [Taste Skill](https://github.com/Leonxlnx/taste-skill): replace abstract decoration and repetitive cards with the live product and a structured editorial work index.
- [Emil design engineering](https://github.com/emilkowalski/skills): short, targeted press feedback and motion tied to actual state; avoid unnecessary animation.
- [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines): semantic controls, keyboard focus, skip link, reduced motion, explicit form labeling, empty states and destructive-action confirmation.
- [Impeccable](https://github.com/pbakaus/impeccable): reduce visual noise and nested containers; audit responsive layout, copy, contrast and edge cases before release.
- [Make Interfaces Feel Better](https://github.com/jakubkrehel/make-interfaces-feel-better): improve type balance, tabular numerals, hit areas, surfaces and hover feedback.

- [SaaS Builder / UI Design](https://github.com/MartinOlivero/saas-builder/blob/main/skills/ui-design/SKILL.md): establish product classification and design system before implementation; separate known empty states from unknown or failed reads and distinguish confirmed persistence from an attempted write.

## Product and design parameters

- Product type: creative portfolio and local-first productivity tool, not a generic SaaS sales page.
- Style: product-led software hero, aligned archive, restrained functional workbench.
- DESIGN_VARIANCE: 8/10 (portfolio), 4/10 (workspace).
- MOTION_INTENSITY: 3/10.
- VISUAL_DENSITY: 4/10 (portfolio), 7/10 (workspace).
- Typography: Arial/Helvetica heading, system UI body, system monospace (no external font request).
- Tokens: primitive values → semantic role aliases → component aliases; spacing scale 4/8/12/16/24/32/48px, radius 6/12px. Motion and workspace shadow tokens.
- Theme: light-only; no dark theme claimed.
- Existing stack: static HTML/CSS/JavaScript. No framework migration.
- Honest states: first visit shows labeled sample tasks; saved empty list remains empty; read failure blocks mutation and presents retry instead of pretending there are zero tasks; write failure retains the session and allows retry or JSON export. Saved status follows a successful localStorage call only.
- Responsive: mobile base with min-width enhancements; validate in a browser before claiming accessibility compliance.

## Review checklist

- [x] Source updated: actual workspace in the first-screen hero, project status labels, no decorative orb or repeated project cards.
- [x] Source updated: 44px main action targets, explicit motion preferences, keyboard focus restoration, empty state and delete confirmation.
- [x] Source updated: semantic storage states, retry controls, CSS role tokens and mobile-first responsive overrides.
- [ ] Browser smoke test at desktop and mobile widths, including keyboard navigation, long task names, persistence, copy and JSON export.
- [ ] Independent visual critique against real reference screens and accessibility audit.
- [ ] Actual Grok integration with server-side secret handling and explicit consent.

The eight references were consulted for principles, not installed as executable dependencies. No paid reference catalog or component library was used. This is a static, dependency-free project; the local prompt generator is not an AI model.

## Taste Skill 2.5.1 — Edition 04 review

Source: [original SKILL.md](https://github.com/Leonxlnx/taste-skill/blob/main/skills/taste-skill/SKILL.md). Kind: software. Main action: try the focus desk. Page sequence: live software hero → project archive → closing/roadmap. Consistent content edges, screen-height targets (grow with content rather than clip), one-time hero entrance, reduced-motion fallback, and real working UI rather than decorative mockups. Copy states the audience, the functioning prototype and local operation; planned integrations are labeled as plans.

Manual adaptation only: the official palette/layout dealers, asset kit, checker and finish gate were not installed or executed. No claim of official GATE PASS, screenshot inspection, or full compliance. No photographs or WebGL were added because this is a software portfolio with an actual live app, not a physical-product or place website. Existing data and honest-state logic are preserved. Browser visual and interaction testing remains open.

## Edition 05 — getdesign.md reference synthesis

The reference collection is third-party analysis, not a brand's official system. Sources inspected: [Figma](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/figma/DESIGN.md), [Linear](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/linear.app/DESIGN.md), [Notion](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/notion/DESIGN.md), [Clay](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/clay/DESIGN.md). The Clay catalogue summary describes a creative agency while the repository document describes Clay.com, a GTM data platform; use only the latter's color-block principle, not an assumed agency identity. Notion's catalogue summary also differs from the latest repository document; use the documented category tints rather than assuming serif headings.

- Figma: monochrome controls plus distinct pastel narrative fields; applied to marketing CTAs, ice-blue product field and rose case study.
- Linear: restrained workspace chrome, thin dividers, consistent small control sizes; retained in the functional workspace.
- Notion: readable pastel category properties; adapted to Design (rose), Learning (mint), Build (sky), Research (lilac), with visible text labels independent of color.
- Clay: section-level flat color blocks, not copied artwork or warm cream palette.

NAYU palette (original adaptation): canvas #fcfcfd, text #22232b, primary #242630, hover #454853, product sky #dce8f9, narrative rose #f4e2eb, mint #dceee6, lilac #e9e3f5, closing #252933. Maintain system font stacks; no proprietary brand fonts. Marketing controls may be pill-shaped; task controls remain compact. Preserve task storage, filtering, prompt handoff and export. No external package installed, no automatic import replacing the existing design contract. Source checks only; browser QA and official design.md lint remain open.
