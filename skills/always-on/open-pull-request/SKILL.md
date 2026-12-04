---
name: open-pull-request
description: Use when you are about to open or update a pull request for a change you made. Covers diff size, the title, the body and linking the issue. Do not use for reviewing someone else's pull request or for commit message style.
---

# Open a pull request

A pull request is read by someone with no memory of your session. Write it for that reader.

## Before you open it

1. Read your own diff from top to bottom as if someone else wrote it. Remove debug output, stray files and unrelated formatting changes.
2. Run the project's tests and its linter. Do not open the pull request on a red build you could have seen locally.
3. Check that the diff holds one change. If it holds two, split it into two pull requests. A reviewer can approve a 100-line change in minutes and will postpone a 1,000-line one.
4. Make sure the branch is up to date with the target branch, so the reviewer sees only your change.

## The title

- State the change in the imperative, under about 70 characters: "Reject empty names when creating a project".
- Name the behavior that changes, not the files you touched.
- Follow the project's own convention if it has one (a prefix, a ticket key).

## The body

Use these headings, and keep each part short.

- **What**: one or two sentences on what the change does.
- **Why**: the problem, with the evidence that it exists. Link the issue or ticket. Use "Closes #123" so the issue closes on merge.
- **How**: only the decisions a reader could not guess from the diff, and the alternatives you rejected.
- **How to test**: the exact commands or steps, and the result you saw.

If the change is visible, add a screenshot or a before and after.

## After you open it

- Mark it as a draft if it is not ready for review.
- Say in the body what you did not do and why, so the reviewer does not look for it.
- Answer every review comment, either with a change or with a reason. Push fixes as new commits until the reviewer approves, unless the project asks for a rewritten history.
- Never merge your own pull request over an open objection.

## Checklist

- The diff holds one change and nothing unrelated.
- The title says what changes.
- The body has what, why, how and how to test.
- The issue is linked.
- Tests pass locally.
