# skill-shelf

skill-shelf is a shared library of agent Skills and the command line tool that checks and installs them. A Skill is a folder of instructions, a `SKILL.md` plus optional scripts and references, that teaches a coding agent one job. One git repository holds the Library, and one installer puts the Skills where Claude Code and Codex read them.

The model follows what Uber Engineering described publicly about its internal skill marketplace: tiers, a check plus peer approval, and one installer for every tool. See [How Uber Evals 1 Million Agent Skill Invocations a Month](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/).

Requirements: Node 26 and git.

## How it works

1. **Submit.** Open a pull request that adds, edits, promotes or retires a Skill.
2. **Check.** A workflow runs the same checks you can run locally. A failing Check blocks the merge.
3. **Approval.** A Reviewer for that part of the Library approves the pull request.
4. **Install.** Anyone runs `sync` or `add` and gets the merged Skill in every Tool on their machine.

A Skill is in exactly one Tier. The Tier is the folder it sits in.

| Tier | Folder | Installed |
|---|---|---|
| Always-on | `skills/always-on/<name>/` | on every machine, by `sync` |
| Core | `skills/core/<name>/` | on request |
| Domain | `skills/domain/<area>/<name>/` | on request, by people in that Area |

## Quick start

```
npx github:gcamara/skill-shelf list
npx github:gcamara/skill-shelf sync
npx github:gcamara/skill-shelf add review-a-diff
```

- `list` shows every Skill by Tier and Area, and marks the ones installed here.
- `sync` installs the Always-on Skills you lack and updates the installed Skills that changed in the Library.
- `add <name>` installs one Skill into every detected Tool, for your user account.
- `add <name> --project` installs into the current repository instead. Commit `.skill-shelf.lock.json` and git-ignore the installed folders; teammates run `sync --project`. Always-on Skills are not installed into a repository.
- A Skill whose name is not safe as a folder name, differs from its folder or is used twice is ignored by every command, whatever Library you point at.
- `add <name> --tool claude-code` or `--tool codex` installs into one Tool only.
- `remove <name>`, `status` and `check` do what their names say.

Claude Code is detected by `~/.claude/` and Codex by `~/.agents/` or `~/.codex/`.

## Submit a Skill

Create a folder at the path for its Tier, starting with Domain:

```
skills/domain/<area>/<name>/
  SKILL.md
  scripts/       optional
  references/    optional
  assets/        optional
```

`SKILL.md` starts with front matter on line 1:

```
---
name: <name>
description: When to use this Skill and when not. At most 1,024 characters.
---
```

`name` must equal the folder name, in lower-case words joined by hyphens, and must be unique across the whole Library. Keep `SKILL.md` under 500 lines and the folder under 1 MB. Run `node src/main.ts check` in a clone, then open a pull request. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Promotion and Retirement

A Promotion is a pull request that moves a Skill's folder up one Tier and changes no file. A Reviewer of the destination Tier approves it. Because the Name stays the same, machines that have the Skill keep it.

A Retirement is a pull request that deletes the folder. Machines that have the Skill are told by `status` and `sync`.

A rename counts as a Retirement plus a new Skill. Version 1 does not link the two.

## What the installer will never do

- Touch a Foreign Skill. A folder in a Tool's directory that skill-shelf did not install is left alone, and `add` refuses to replace it.
- Overwrite a Local Edit. If you changed an installed Skill, `sync` skips it and reports it.
- Delete on Retirement. `sync` and `status` report a retired Skill, and only `remove` deletes.

Installations are copies, recorded in `~/.skill-shelf/lock.json`, or in `.skill-shelf.lock.json` for Project scope. skill-shelf only touches what its lockfile lists.

## Use your own Library

Point the CLI at any git repository with the same layout:

```
npx github:gcamara/skill-shelf sync --library https://github.com/your-org/your-library.git
```

Use `--ref <branch or tag>` to choose a branch other than `main`. Copy `.github/workflows/check.yml` and `.github/CODEOWNERS` into your Library and edit the owners.

Then turn on these settings for the `main` branch of your repository, because the Check and the Approval only gate anything when GitHub enforces them:

- Require status checks to pass before merging, and select the `check` check.
- Require a pull request review before merging, and turn on "Require review from Code Owners".

GitHub does not let an author approve their own pull request. With one maintainer, the merge is the Approval, and the code owner rule only binds other contributors. For that to work the maintainer has to be allowed to bypass the review requirement, otherwise their own pull requests can never be merged.

## Not built yet

- Usage data: which Skills are used, and how often.
- Evals: running a Skill against test cases before a Promotion.
- A desktop app for browsing the Library, managing the Skills you own and keeping the machine in sync. Its code is in `desktop/` and `relay/` and passes its tests, but it has not been run as an app yet; see [ARCHITECTURE.md](ARCHITECTURE.md).
- More Tools. OpenCode and Cursor are planned as new targets.
- Publishing the CLI to npm. For now it runs from GitHub.

## License

MIT. See [LICENSE](LICENSE).
