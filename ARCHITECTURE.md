# Architecture

One public repository that is two things at once: a Library of Skills and the CLI that checks and installs them. Vocabulary in [CONTEXT.md](CONTEXT.md).

Version 1 covers three steps of the flow: Submission (Check + Approval), the Library in three Tiers, and installation into the Tools. Usage data and evals are version 2; the places they attach are listed at the end and nothing of them is built now.

```
skill-shelf/
  skills/
    always-on/<name>/SKILL.md
    core/<name>/SKILL.md
    domain/<area>/<name>/SKILL.md
  src/                  the CLI (TypeScript)
  test/
  .github/
    workflows/check.yml the Check, on every pull request
    CODEOWNERS          the Reviewers
  package.json          one package, bin: skill-shelf
```

## The Library

- A Skill is a folder with a `SKILL.md` and, optionally, `scripts/`, `references/` and `assets/`. This is the layout both Tools already read, so an installed Skill is a plain copy of its folder.
- The Tier is the path. Nothing inside the Skill says which Tier it is in, so a Promotion is a pull request that moves one folder and changes no file.
- The Area is the folder between `domain/` and the Skill. Core and Always-on have none.
- The Name is the folder name and must equal `name` in the front matter. It is unique across all three Tiers, which is what lets an Installation survive a Promotion.

### Submission, Check, Approval

| Step | Mechanism |
|---|---|
| Submission | a pull request against `main` |
| Check | the `check` workflow runs `skill-shelf check` on the whole Library; required to merge |
| Approval | one approving review from a code owner of the paths touched |
| Promotion | a pull request that moves the folder; the code owner of the destination Tier approves |
| Retirement | a pull request that deletes the folder |

`CODEOWNERS` maps `skills/domain/<area>/` to that Area's Reviewers and `skills/core/` and `skills/always-on/` to the Library's maintainers. GitHub does not let an author approve their own pull request, so for a Library with a single maintainer the merge is the Approval, and the code-owner rule only binds outside contributors. Branch protection (required check, required code-owner review) is repository configuration, written down in the README, not in code.

### The Check

One implementation, used by CI and by anyone locally (`skill-shelf check`). In CI the CLI is taken from `main` and pointed at the pull request's tree, so a Submission that only touches `skills/` cannot weaken the rules that judge it. The workflow file, `CODEOWNERS` and `src/` are owned by the maintainers in `CODEOWNERS`, so changing how Submissions are judged needs their review. It reads the working tree and fails with one line per broken rule, naming the Skill, the value found and what was expected.

| Rule | Why |
|---|---|
| Every Skill folder has a `SKILL.md` whose first line opens YAML front matter | both Tools require it |
| `name` and `description` are present and non-empty | Codex requires both; Claude Code only recommends them, so the stricter rule wins |
| `name` equals the folder name and matches `^[a-z0-9]+(-[a-z0-9]+)*$` | identity is the Name |
| The Name is unique across the Library | so a Promotion never collides |
| A Skill sits at exactly `always-on/<name>`, `core/<name>` or `domain/<area>/<name>` | the Tier is the path |
| `description` is at most 1,024 characters | this project's own limit, under the 1,536 characters at which Claude Code cuts a listing |
| `SKILL.md` is at most 500 lines; a Skill folder is at most 1 MB | 500 lines is Claude Code's guidance, enforced here as a limit; 1 MB is this project's own |
| No file matches the secret patterns (private keys, cloud and API token formats) | the Library is public |
| Every `skills/domain/<area>/` has a `CODEOWNERS` entry | a Skill with no Reviewer cannot be approved |

## The CLI

Node 26 (the current LTS and the newest stable line), TypeScript, ES modules. `engines`, `.nvmrc` and `.node-version` pin 26.

Run without installing: `npx github:<owner>/skill-shelf <command>`. npm builds a git dependency by running its `prepare` script, so `prepare` compiles `src/` to `dist/` with `tsc` and `bin` points at `dist/main.js`; `dist/` is not committed. This was tried against a local git copy of the repository, not yet against GitHub. In a checkout, Node's type stripping runs the sources directly (`node src/main.ts`), which is what the tests and the `check` workflow use. Publishing to npm comes later and changes nothing here.

Runtime dependencies: one YAML parser, behind an interface owned by this project. Everything else is the Node standard library.

### Commands

| Command | Does |
|---|---|
| `list` | every Skill in the Library by Tier and Area, marked when installed on this machine |
| `add <name>` | installs one Skill into every detected Tool, User Scope; `--project` installs into the current repository instead; `--tool` narrows to one |
| `remove <name>` | removes the Installations of that Skill that skill-shelf made |
| `sync` | installs the missing Always-on Skills and updates every Installation whose Revision changed |
| `status` | what is installed, at which Revision, and what Sync would do |
| `check` | the Check, on the Library in the current directory |

Global options: `--library <git url>` (default: this repository) and `--ref <branch or tag>` (default: `main`).

### Getting the Library onto the machine

A shallow `git clone` into `~/.skill-shelf/cache/<hash of the url>/`, refreshed with `git fetch` on each command. git is required; a missing git fails with a sentence saying so. A git checkout was chosen over downloading an archive because it works for any host, public or private, with the credentials the machine already has.

### Targets

A Target is where one Tool reads Skills.

| Tool | User Scope | Project Scope |
|---|---|---|
| Claude Code | `~/.claude/skills/<name>/` | `<repo>/.claude/skills/<name>/` |
| Codex | `~/.agents/skills/<name>/` | `<repo>/.agents/skills/<name>/` |

A Tool counts as detected when its user directory exists: `~/.claude` for Claude Code, `~/.agents` or `~/.codex` for Codex. Adding OpenCode or Cursor is one new Target and no change elsewhere.

### Installations and the lockfile

An Installation is a copy, not a link: links need elevated rights on Windows and break when the cache moves.

`~/.skill-shelf/lock.json` (User Scope) and `<repo>/.skill-shelf.lock.json` (Project Scope, meant to be committed) record every Installation:

```
{ name, tool, library, commit, revision, tier, area, installedAt }
```

`revision` is a hash of the Skill folder's file paths and bytes. The cache is cloned with line-ending conversion off (`core.autocrlf=false`) and files are copied byte for byte, so the same Skill has the same `revision` on Windows, macOS and Linux. In Project Scope only the lockfile is committed; the installed folders are git-ignored and each person runs `sync`, which keeps git from rewriting their line endings and turning every Installation into a Local Edit. `commit` is the Library commit it came from, kept for people to read; decisions use `revision`.

Three rules protect what is already on the machine:

1. **skill-shelf only touches what the lockfile lists.** A folder with the same name that is not in the lockfile is a Foreign Skill: `add` refuses and says so, `sync` and `remove` ignore it. There is no force option in version 1.
2. **A Local Edit is never overwritten.** Before updating, the installed folder is hashed; if it differs from the recorded `revision`, Sync skips it and reports it.
3. **A Retirement never deletes.** A Skill gone from the Library is reported by `status` and `sync` as retired; `remove` is the only command that deletes.

What Sync does per Installation:

| Library says | Machine has | Sync |
|---|---|---|
| same Revision | unchanged | nothing |
| new Revision | unchanged | replace the folder, update the lockfile |
| new Revision | Local Edit | skip, report |
| moved to another Tier | any | update `tier` and `area` in the lockfile; files only change if the Revision did |
| gone | any | report as retired |
| any | installed, folder deleted | install again |
| Always-on Skill not installed | nothing | install (User Scope only) |
| Always-on Skill not installed | Foreign Skill of that name | skip, report |

A rename is a Retirement plus a new Skill; version 1 does not link the two.

In Project Scope, Sync only maintains what was added to that repository. Always-on means every machine, which User Scope already covers.

The installer does not trust the Library to have passed the Check, because `--library` can point anywhere and the Name becomes a folder name on disk. A Skill whose Name fails the name rule, differs from its folder or appears twice is dropped when the Library is opened, with one printed line, and `installSkill` refuses a path-shaped Name on its own.

### Modules

```
src/
  main.ts                    parses arguments, wires the adapters, runs one command
  commands/                  one file per command; each takes its dependencies as parameters
  library/
    library-source.ts        port: fetch(url, ref) → a local path and its commit
    git-library-source.ts    adapters: git clone / fetch into the cache; a local folder used as it is
    git-runner.ts            the one place that starts the git process
    skill-catalog.ts         walks skills/ → CatalogSkill[] (name, tier, area, path, revision)
    skill-front-matter.ts    reads and validates SKILL.md front matter
    skill-name.ts            the name rule, and which catalog Skills the installer may place
    yaml-reader.ts           the thin interface over the YAML parser
  targets/
    agent-target.ts          port: tool id, directory per Scope, isDetected()
    claude-code-target.ts
    codex-target.ts
    detect-targets.ts        every Target, and the ones a command should use
  install/
    skill-installer.ts       add, remove, replace one Installation
    sync-slots.ts            catalog + lockfile + Targets → one slot per Skill and Tool to decide on
    folder-state.ts          missing, unchanged, edited or foreign
    sync-planner.ts          pure: catalog + lockfile + folder state → the list of actions above
    install-lock.ts          reads and writes the lockfile
    folder-revision.ts       hashes a Skill folder
  check/
    library-check.ts         runs the rules, returns every violation
    check-rules.ts           one function per rule
    secret-patterns.ts
```

`sync-planner.ts` decides and `skill-installer.ts` acts, so every row of the Sync table is a unit test with no filesystem. git, the clock, the home directory and the Targets reach the commands through parameters, and tests pass named fakes; the modules that copy and hash files are tested against temporary folders.

Tests: `npm test` runs `node --test` over `test/**/*.test.ts`.

## Decided: an own installer

The `skills` CLI (`npx skills add <owner>/<repo>`, from vercel-labs) already copies Skills from a GitHub repository into Claude Code, Codex and other Tools, and keeps its own lockfile at `~/.agents/.skill-lock.json`. It has no Tiers, no Always-on Sync, no Check and no Reviewers. skill-shelf keeps its own installer for full control of Sync, Foreign Skills and Local Edits. The two coexist: whatever that CLI installed is a Foreign Skill here, and skill-shelf never reads or writes its lockfile.

## Next: the management interface

A web interface to run the whole flow: browse the catalogue, approve Submissions, promote, retire, edit a Skill and see usage. It comes after the CLI and is designed separately. Two decisions are already made:

- **GitHub is the backend.** The interface signs in with GitHub, and every action is a pull request or a review through the GitHub API. The git repository stays the only source of truth and the flow has no database.
- **Usage lives in a Cloudflare Worker with D1.** Machines send it a Skill Name, a Revision, a Tool and an anonymous machine id, never prompt content. Each Library deploys its own.

## Not in version 1

Named so the seams exist, not built.

- **Usage data.** How each Tool can report that a Skill was used is not yet checked. The seam is the lockfile: it already says which Skill and Revision is installed where, so a usage event only has to carry a Name and a Revision.
- **Evals.** A Promotion would require an eval run instead of only a review. The seam is the Check: an eval becomes one more required job on a pull request that moves a folder upward. Skills would carry their cases in an `evals/` folder, which the installer would skip.
- **Bug reports filed by agents.** A Skill of the Library itself that opens an issue labelled with the Skill's Name.
- **A catalogue for the interface.** The `check` workflow can publish `catalog.json` (the output of `skill-catalog.ts`) on every merge to `main`.
- **OpenCode and Cursor Targets.**
- **Publishing the CLI to npm.**
