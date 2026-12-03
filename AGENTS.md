# AGENTS.md — Financial Freedom

Permanent instructions for any AI coding assistant (Claude Code, OpenAI Codex, Cursor, Copilot and others) working in this repository. `CLAUDE.md` holds the same workflow for Claude Code.

## Permanent documentation and handover workflow (applies to every AI coding assistant)

The owner switches between Claude Code, OpenAI Codex and other AI coding assistants. A session can end at any moment, for example when a usage limit is reached, so the repository itself must always hold enough context for the next assistant to carry on with no access to earlier conversations.

### Read before you change anything

1. `HANDOVER.md`: current status, the exact stopping point and the next step. **Start here.**
2. `PROJECT_OVERVIEW.md`: what the app is for and what the owner wants it to become.
3. `ARCHITECTURE.md` and `DESIGN_GUIDELINES.md`: decisions that must be preserved.
4. `TASKS.md` and `KNOWN_ISSUES.md`: open work and open bugs.
5. `SETUP.md`: how to run, test and deploy.
6. `DEVELOPMENT_LOG.md`: history, for when you need the reason behind something.

Do not rebuild, restyle or rewrite working functionality unless the owner asks for it. Extend what exists.

### The documentation set (keep every file current)

| File | What it holds |
|---|---|
| `PROJECT_OVERVIEW.md` | Purpose, features, requirements, overall vision |
| `HANDOVER.md` | Current status, unfinished work, exact stopping point, next steps |
| `DEVELOPMENT_LOG.md` | Dated history of changes, newest first |
| `ARCHITECTURE.md` | Stack, folder structure, data structure, APIs, technical decisions |
| `DESIGN_GUIDELINES.md` | Branding, colours, fonts, UI rules, layouts, design decisions |
| `TASKS.md` | Completed, in-progress and pending tasks, by priority |
| `KNOWN_ISSUES.md` | Bugs, errors, attempted fixes, outstanding fixes |
| `SETUP.md` | Install, configure, run, test, deploy |
| `AGENTS.md` / `CLAUDE.md` | Permanent instructions for AI assistants (this workflow) |

### Update the docs continuously, during the session

Do not wait for the owner to ask for a handover. After every significant checkpoint (a feature step done, a bug fixed, a decision made, tests run), and before any risky or long step:

- Add a dated entry to `DEVELOPMENT_LOG.md`: what changed, and which files were created, modified or removed.
- Record new instructions or requirements from the owner in `PROJECT_OVERVIEW.md` (requirements) or `DESIGN_GUIDELINES.md` (look and feel), in the owner's words where it matters.
- Update `HANDOVER.md`: current status, what is half-done, the exact stopping point (file and function where relevant) and **the single next step**.
- Move items in `TASKS.md`; add or close entries in `KNOWN_ISSUES.md`, including what was tried.
- Record test results and verification status: what was run, the pass/fail counts, and what could not be verified.
- Update `ARCHITECTURE.md`, `DESIGN_GUIDELINES.md` and `SETUP.md` whenever what they describe changes.

Never invent information. If something cannot be verified from the code, git history or the owner, write it down as **Unverified** and say what would confirm it.

### Git and GitHub rules

- Commit in small steps with descriptive messages, and commit the documentation updates with the code they describe.
- Push safe checkpoints to the session's authorised working branch (never `main` directly unless the owner says so).
- Never force-push, rewrite shared history, or overwrite changes you did not make. If a push is rejected, fetch and merge; do not discard remote work.
- Never merge incomplete or untested work into `main` without the owner's approval.
- Never commit passwords, API keys, access tokens, private keys, service-account files or other secrets. (Public web config that is meant to ship in the page, such as a Firebase web `apiKey` or a VAPID **public** key, is not a secret; anything private goes in GitHub Actions secrets.)
- At the end of a session, or if anything could not be committed or pushed, say so plainly in `HANDOVER.md` and to the owner.

### New repositories

Every new application starts with this full documentation set and this workflow in its `AGENTS.md` and `CLAUDE.md`.

## Project-specific rules: Financial Freedom

- **The app is one file, `index.html`.** No framework, no bundler, no build step. Keep it that way unless the owner decides otherwise.
- **Free tier only.** Firebase Spark plan, GitHub Actions free minutes. No Cloud Functions, no Firebase Storage, no paid APIs.
- **Keep the look.** Use the `:root` tokens, existing components and the system font. See `DESIGN_GUIDELINES.md`.
- **Phones first.** Changes for wide screens (≥1024px) must not change the phone layout.
- **Always change state through `save()`.** It stamps `_u` times and tombstones that the two-phone merge (`mergeStates`) depends on.
- **Anything read automatically** (receipts, balance screenshots) goes through a confirm sheet before saving.
- **Feature process used so far:** short design in `docs/superpowers/specs/` → owner approval → plan in `docs/superpowers/plans/` → small tested commits → final review. Keep following it for new features.
- **Tests:** `cd push && npm ci`, then `node --test` on each file in `tests/`. Keep them all green; add tests for new behaviour. Use the `window.__FF_TEST__` hook (see `tests/helpers.mjs`) instead of real Firebase.
- **`firestore.rules` keeps placeholder emails** in the repo. If you change the rules, tell the owner to paste and publish them in the Firebase console.
- **Private keys** (the Firebase service-account key and the VAPID private key) live only in GitHub Actions secrets. `firebase-config.js` and `VAPID_PUBLIC` are public by design.
- **The owner's related app** `sajad96s/Haul-ledger` has matching receipt, layout and reminder features; the owner likes features to work the same way in both.
