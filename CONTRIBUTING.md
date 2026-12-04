# Contributing

## Add a Skill

1. Pick the Tier. New Skills start in Domain: `skills/domain/<area>/<name>/SKILL.md`. If the Area does not exist yet, add a line for it in `.github/CODEOWNERS`.
2. Add a line for the Skill itself in `.github/CODEOWNERS`, such as `/skills/domain/<area>/<name>/ @your-handle`. The people on that line are its Owners, and the Check fails without it. A Promotion moves the line along with the folder.
3. Write the `SKILL.md` with front matter that has `name` (equal to the folder name, lower-case kebab) and `description` (when to use the Skill and when not).
4. Run `node src/main.ts check` from the repository root. Fix every line it reports.
5. Open a pull request and fill in the template. A Reviewer of that Area approves it.

## Run the tests

```
npm ci
npm test
node src/main.ts check
```

`npm run typecheck` runs the TypeScript compiler without emitting files.

## Code style

- Keep functions small, with one job each.
- Give every function explicit parameter and return types. Do not use `any`.
- Do not add a dependency without opening an issue first. The runtime has one YAML parser and nothing else.
- Every new function gets a test. Every bug fix gets a regression test.
- Comments say why the code is the way it is, not what it does.
