# NAYU / Builder Studio

Design-led, AI-assisted product experiments by an independent designer.

## Try the prototype

Open [index.html](index.html) locally in a modern browser (download the file first), or serve the repository with `python -m http.server 8000` and open http://localhost:8000.

The Life Atelier Focus Desk supports adding, completing and deleting tasks, category selection, completion tracking, browser-local persistence, JSON export and structured AI prompt handoffs. No server, account or API key is required. The prompt generator uses deterministic templates; it does not call an AI model. Grok integration is a proposed future step.

## Selected work

| Project | Status |
|---|---|
| Life Atelier Focus Desk | New functional browser prototype |
| [Interactive web experiments](https://github.com/nahyunlee879-source/ARMY_project_) | Existing source code, not independently runtime-tested |
| [Designer workspace](https://github.com/nahyunlee879-source/project-for-designer) | Documented concept |
| Language Lab | Planned concept |
| Generative visual workflow | Exploration |
| Creative agent toolkit | Proposed AI integration |

## Architecture

Single static HTML file with responsive CSS and vanilla JavaScript. LocalStorage stores tasks on the user's device. No analytics or automatic data transmission. The user may voluntarily copy generated prompts to an external AI assistant.

## Publish

In this repository, open Settings → Pages → Build and deployment → Deploy from a branch → main → /(root) → Save. Once GitHub reports successful deployment, use the published Pages URL. Deployment is not confirmed by this repository alone.

## Manual smoke test

- Add a task, select a category, complete it and verify progress.
- Reload and verify persistence.
- Switch brief type and verify the text changes.
- Export JSON and verify the task list.
- Delete a task and reset sample tasks.
- Check mobile layout and keyboard navigation.

These checks are a test checklist, not a claim of completed browser testing.

## Roadmap

Validate the prototype, then explore a server-side Grok API integration with protected credentials and explicit consent before transmitting user data.

This portfolio and its new demo were created with AI-assisted coding. Project status labels distinguish working source, concepts and proposed integrations.
