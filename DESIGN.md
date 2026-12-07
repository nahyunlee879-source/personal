# NAYU Builder Studio — design contract

Audience: builder-program reviewers and creative collaborators. Primary task: understand the builder's work and try a genuine prototype immediately. Edition 03 is a typographic editorial studio index with an oversized NAYU masthead and a full-width periwinkle featured lab. Use cool paper, ink and a single indigo accent; restrained surfaces; 4px controls, 8px workspace shell. No decorative gradient or invented metrics.

## Reference-driven decisions

- [affectUI](https://www.affectui.com/docs/agent-skill): distinguish actual agent activity from a local prompt handoff. Do not fake model execution, tool traces or approval states; use these patterns only when a backend exists.
- [UIZZE anti-ui-slop](https://github.com/uizze/uizze/blob/main/skills/anti-ui-slop/SKILL.md): let the product prove itself in the first view; use truthful statuses, usable empty states and coherent design tokens.
- [Taste Skill](https://github.com/Leonxlnx/taste-skill): replace abstract decoration and repetitive cards with the live product and a structured editorial work index.
- [Emil design engineering](https://github.com/emilkowalski/skills): short, targeted press feedback and motion tied to actual state; avoid unnecessary animation.
- [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines): semantic controls, keyboard focus, skip link, reduced motion, explicit form labeling, empty states and destructive-action confirmation.
- [Impeccable](https://github.com/pbakaus/impeccable): reduce visual noise and nested containers; audit responsive layout, copy, contrast and edge cases before release.
- [Make Interfaces Feel Better](https://github.com/jakubkrehel/make-interfaces-feel-better): improve type balance, tabular numerals, hit areas, surfaces and hover feedback.

## Review checklist

- [x] Source updated: actual workspace in the featured lab immediately after the masthead, project status labels, no decorative orb or repeated project cards.
- [x] Source updated: 44px main action targets, explicit motion preferences, keyboard focus restoration, empty state and delete confirmation.
- [ ] Browser smoke test at desktop and mobile widths, including keyboard navigation, long task names, persistence, copy and JSON export.
- [ ] Independent visual critique against real reference screens and accessibility audit.
- [ ] Actual Grok integration with server-side secret handling and explicit consent.

The seven references were consulted for principles, not installed as executable dependencies. No paid reference catalog or component library was used. This is a static, dependency-free project; the local prompt generator is not an AI model.
