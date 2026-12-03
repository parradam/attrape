# NNN — Plan

**Spec:** NNN-spec.md
**Status:** Draft | Approved | Built

## 1. Decisions for you
Anything the spec didn't settle that you would notice or that would be expensive to reverse: behaviour, new dependencies and architectural choices. One line each, with a recommendation. If there are none, write "None". Nothing you would notice in the app is decided anywhere else in this plan.

- D1. Where the selection goes after a task leaves the view. **Recommend:** the next task down, or the one above if it was the last.
- D2. …

## 2. Test cases
Every example in the spec has at least one test. Write each test in plain English, without code identifiers. Anything you'd see in the browser also gets a manual check, which Claude does by running the app.

| ID | Covers | Given → when → then | Level |
|----|--------|---------------------|-------|
| T1 | E1 | An open Inbox task → press `n` → it's in Next Actions and leaves the Inbox view | UI |
| T2 | E1 | A done task → move it → nothing changes, including when it was last updated | domain |
| M1 | E1 | Run the app, press `n` on an Inbox task → it disappears and shows in Next Actions | manual |

Levels: domain, store, HTTP, UI or manual.

## 3. Steps
Each step lists the tests it makes pass.

1. Schema: T1, T2
2. …

## 4. Technical notes
Kept short, for Claude and for later specs. Write "None" if a part doesn't apply.
- **Data:** tables, columns and migrations.
- **Interfaces:** endpoints and the functions or components other code relies on, one line each.
- **Files:** new and changed files.

## Changes during the build
Anything that differed from the approved plan, and why, added as it happens.

---

## How Claude uses this plan
Delete this section from each plan; it stays only in the template.

**Before asking for approval**
1. Have a fresh subagent review the plan against the spec. It checks four things: every example has a test, no example or test is subjective or impossible to check, nothing you'd notice is decided outside section 1, and nothing out of scope is planned. Fix what it finds.
2. Commit the plan, then stop. You approve sections 1 and 2.

**For each step**
1. Write only that step's tests. Run them and check they fail for the expected reason, not because of a compile error or a typo. Commit them as `WIP: tests for <step>`.
2. Write the least code that makes them pass. Don't change an approved test to make it pass; if a test is wrong, stop and ask.
3. Fold the WIP commit into one commit with the code (`git reset --soft HEAD~1`, then commit), with `just lint` and `just test` passing. Every commit left in the branch has its tests and code together.
4. For a step with manual checks, run the app and do them. Write down what you did and what you saw, for the PR description.

**After approval**
Sections 1–3 are never edited. A change to behaviour or tests means stopping to ask. Once you've had an answer, record it under "Changes during the build".

**When the build is done**
Tick the spec's examples, set the spec to Done and the plan to Built, and update `specs/ROADMAP.md`.
