# NAYU / Open Studio

[Open the studio](https://nahyunlee879-source.github.io/personal/) · [Design contract](DESIGN.md) · [Reference library](REFERENCES.md) · [Browser test runs](https://github.com/nahyunlee879-source/personal/actions)

An independent designer's AI-assisted builder portfolio. Edition 07 includes:

- Studio Atlas: interactive project selection with four original sculptural SVG concept illustrations and truthful development stages.
- Project gallery: working prototype, existing code and documented concepts, presented with original visual motifs.
- Life Atelier Focus Desk v0.2: tasks, categories, filters, completion, local persistence, optional brief context, template-based prompt handoff and JSON export.
- Case file: problem, design decisions, implementation and open questions.
- Resource library: 57 searchable design skills, reference sites and external AI tools.

## Run locally
Serve the repository with `python -m http.server 8000`, then open http://localhost:8000. The website uses plain HTML, CSS and JavaScript; no accounts or API keys. Task data is stored under the existing browser-local key. Brief context is session-only. No analytics or automated external transmission. Grok is an external link; no AI model is integrated.

## Test
GitHub Actions runs the browser smoke workflow. It checks widths 390, 768, 1024, 1440, project switching, resource filtering, task persistence, export and corrupted-storage handling. See Actions for actual results and screenshot artifacts. Do not treat a committed test as a passing test. The official Taste Skill checker and independent visual/accessibility audit are separate open tasks.

## Deployment
GitHub Pages publishes the main branch. Verify the active deployment before sharing the URL. Resources are external references; service availability, price and commercial rights can change.
