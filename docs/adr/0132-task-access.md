# 0132 Who may see and change a task

Status: accepted, 2026-12-26.

## Context
Tasks had one gate: a private project's members. Task-level limits, groups, tasks shown in several projects and guests all add ways in or out. Each reader checking on its own would leak.

## Decision
- One SQL condition, `visibleTasks(caller)`, decides which tasks exist for a person. Single reads and every list use it, so they cannot disagree.
- A **restricted task** narrows its project's access to: the people listed on it, its creator, tenant owners and admins, and explicit managers of the project. It never widens access. Clones, subtasks and repeats keep it; it cannot become a template.
- **Groups** are tenant-level (usable by provisioning later). A project grants a role to a group; a person's role is the highest of their direct and group roles.
- A **task shown in another project** keeps one home project, which owns its key, status, fields and edit rights. The other project may only view it, and a restriction still applies.
- A **guest** has a system role with a single tasks permission, sees only projects they were added to, open ones included, and may at most comment.
- Work-in-progress limits and sprint totals still count tasks the viewer cannot see.

## Consequences
An assignee of a restricted task must also be listed to open it.
