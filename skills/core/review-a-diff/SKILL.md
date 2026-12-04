---
name: review-a-diff
description: Use when asked to review a diff, a branch or a pull request, including your own before you submit it. Finds correctness bugs first and style last. Do not use to write the change itself or to rewrite code to your taste.
---

# Review a diff

The goal is to find the bugs that would reach users. Style comments come last and are optional.

## 1. Understand the intent

Read the description, the linked issue and the commit messages. Write down in one sentence what the change is supposed to do. If you cannot, ask the author before reviewing the code.

## 2. Read the whole diff once

Read it without commenting. Note which files changed, which were expected to change and which are missing. A change to a function signature with no change to its callers is a finding by itself.

## 3. Hunt for correctness bugs

Go through each changed function and ask:

- What happens on empty input, a null value, zero, a negative number and a very large one?
- What happens on the first call, the last call and a repeated call?
- Is every error path handled, and does it leave state consistent?
- Is a loop or index off by one? Is a comparison inverted?
- Can two requests run at the same time and corrupt shared state?
- Does the code trust input that comes from a user, a file or the network?
- Does it log or return a secret?
- Is a resource (file, connection, lock) released on every path?
- Did a default, a name or a unit change in a way callers will not notice?

Open the surrounding code when the diff alone does not answer a question. A bug often sits in the unchanged line next to the changed one.

## 4. Check the tests

- Does a test fail without the change and pass with it?
- Do the tests assert behavior, or only that the code runs?
- Is the risky case from step 3 covered?

## 5. Then style

Mention naming, structure and formatting only after the bugs. Prefix them with "nit:" so the author can tell them apart. Skip anything a formatter or linter already enforces.

## Writing the review

- Put the most serious finding first.
- For each finding give the file and line, what goes wrong, and an input that triggers it.
- Say what you did not check, so the author knows the limits of the review.
- If you found nothing, say what you looked at. Do not invent comments to look thorough.
