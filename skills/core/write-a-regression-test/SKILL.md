---
name: write-a-regression-test
description: Use when fixing a reported bug, before changing the code. Reproduce the bug in a failing automated test, then fix it and watch the test pass. Do not use for new features, or for bugs that cannot be reproduced in code.
---

# Write a regression test

A bug fix without a test comes back. The test is written first because a test that has never failed proves nothing.

## 1. Reproduce the bug by hand

Get the exact input and the exact wrong result from the report. If you cannot reproduce it, stop and ask for more detail. Do not guess a fix.

## 2. Find the smallest place to test it

Pick the lowest level at which the bug shows up: a pure function before a service, a service before an end-to-end flow. Lower tests run faster and point at the cause.

Look at the existing tests for that module and copy their setup and naming.

## 3. Write the test and watch it fail

1. Name the test after the behavior, for example `rejects_empty_name_when_creating_project`, not after the ticket number.
2. Arrange the smallest input that triggers the bug.
3. Assert the correct result, the one the code should have produced.
4. Run only this test. Confirm it fails, and that it fails for the reason in the bug report. A test that fails on a typo in the setup does not count.

Keep the failing output. It is evidence for the pull request.

## 4. Fix the code

Change the code until the test passes. Make the smallest change that fixes the cause. If you find yourself fixing two things, write a second test for the second one.

## 5. Check the neighbors

- Run the tests of the module you touched.
- Add a case for the nearest variation of the bug, such as the same input at the boundary or with a different type.
- Remove anything in the test that is not needed to trigger the bug.

## 6. Record it

Put the issue number or commit in a comment next to the test only if the test looks odd without it. Say in the pull request which test failed before and passes now.

## Common mistakes

- Writing the test after the fix and never seeing it fail.
- Asserting on the current wrong output because it is easy to copy.
- Using the real clock, network or database where a fake would do. A regression test must give the same result on every run.
- Making the test so broad that an unrelated change breaks it.
