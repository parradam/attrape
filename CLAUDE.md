# CLAUDE.md

## Workflow
- **Features** follow `specs/SPEC.md`, then `specs/PLAN.md`. If I haven't written the spec, interview me until you can, then draft it for me to edit. Stop for approval after the plan, and follow the build rules in `specs/PLAN.md`.
- **Small changes** (fixes and tweaks, no new behaviour to decide) need no spec or plan: write a failing test, then the fix, in one commit.
- **Read only the current spec and plan.** Done ones are history and may be out of date; the code, `DECISIONS.md` and `ARCHITECTURE.md` describe how things are now. `specs/ROADMAP.md` shows where later work goes.
- If the spec or plan turns out to be wrong or unclear, stop and ask. Don't silently work around it.

## Before finishing a PR
- **DECISIONS.md:** add an entry for any choice that would be expensive to reverse, such as a new dependency, a schema pattern, how auth or dates work, or a library chosen over an alternative. Add one too if you deviated from an existing decision. Never rewrite an existing entry; add a new one that supersedes it.
- **ARCHITECTURE.md:** update it if the package layout, data flow, or where certain logic lives has changed. It should describe the code as it is now, not as planned.
- Run `/code-review` on the branch and fix what it finds.
- **PR description:** copy in the plan, with each test ID ticked and the commit that added it, and each manual check ticked with what you ran and what you saw.

## Conventions
- Business rules live in one place (`internal/domain`), with table-driven tests. Handlers and UI components don't re-implement them.
- Ask before adding a dependency.
- British English in UI text.
- Specs and plans must make sense on their own. Explain every reference or say where to find it, and name things instead of counting them: "Inbox, Next Actions, Waiting and Someday", not "the four lists".
- Keep it simple and consistent with existing code. Later work copies its patterns.

## Commands
- `just dev`: run locally
- `just lan`: run locally, open to other devices on the network
- `just test`: run all tests
- `just build`: production build
- `just lint`: check formatting, lint rules and types (Go, TypeScript, Tailwind, CSS, JSON)
- `just fmt`: fix formatting and auto-fixable lint issues

Run `just lint` and `just test` before each commit; both must pass. The only exception is a `WIP:` commit of failing tests, which is folded into the code commit before moving on.
