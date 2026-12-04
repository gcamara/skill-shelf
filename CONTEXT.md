# Context

The vocabulary of skill-shelf: a shared library of agent skills, how a skill gets into it, how it moves between tiers, and how it reaches the coding tools on a machine. Terms, not implementation.

## Library

**Skill** — a folder of instructions that teaches a coding agent how to do one job. Identified by its Name, never by where it sits in the Library.

**Name** — the unique, lower-case identifier of a Skill. Unique across the whole Library, whatever the Tier. A Skill keeps its Name when it is promoted.

**Library** — one git repository holding Skills, organised by Tier. The single source every machine installs from. There is a default Library; a team may point at its own.

**Tier** — how far a Skill is trusted and how widely it is installed. There are three: Domain, Core and Always-on. A Skill is in exactly one.

**Domain** — the entry Tier. A Skill here belongs to one Area and is installed only by people who ask for it.

**Core** — the Tier for Skills that are useful beyond one Area and are maintained with care. Installed on request.

**Always-on** — the Tier for the few Skills every machine gets without asking.

**Area** — a named group of Domain Skills with its own Reviewers, for example a team, a product or a technology. Only Domain Skills have an Area.

## Getting a Skill in

**Submission** — a proposed change to the Library: a new Skill, an edit to one, a Promotion or a Retirement.

**Check** — the automatic verdict on a Submission: every rule passes or the Submission is blocked. No person is involved.

**Reviewer** — a person allowed to approve Submissions for one Area, or for the Core and Always-on Tiers. Named by the Library, not by the tool.

**Approval** — a Reviewer accepting a Submission that already passed the Check. A Submission needs one. When the person submitting is the only Reviewer, merging it is the Approval.

**Promotion** — moving a Skill up one Tier. A Submission like any other, approved by a Reviewer of the Tier it moves into.

**Retirement** — removing a Skill from the Library because it is no longer needed. Machines that have it are told; nothing is deleted from them without being asked.

## Getting a Skill out

**Tool** — a coding agent that can load Skills, for example Claude Code or Codex.

**Scope** — where an Installation lives: User (every project on the machine) or Project (one repository).

**Installation** — one Skill placed where one Tool reads it, in one Scope, at one Revision.

**Revision** — the exact content of a Skill at the moment it was installed. Two Installations with the same Revision hold identical files.

**Sync** — bringing a machine in line with the Library: install the Always-on Skills it lacks and update the Installations whose Skill changed.

**Foreign Skill** — a Skill folder in a Tool's directory that skill-shelf did not install. Never changed or removed by skill-shelf.

**Local Edit** — an Installation whose files were changed on the machine after it was installed. Sync leaves it alone and reports it.
