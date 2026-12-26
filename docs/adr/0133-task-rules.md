# 0133. Task automation rules run with their owner's access

Status: accepted

## Context
Project managers want tasks to be assigned, moved or escalated without doing it by hand. A rule acts when nobody is at
the keyboard, so it needs an identity, and it must not become a way round permissions, status rules or approvals.

## Decision
- A rule has one owner, the person who last saved it. Every run looks up that person's access as it is then. If they
  are no longer active or no longer manage the project, the run is skipped and recorded.
- Actions go through the same update path as a person's edit: transitions, required fields, work-in-progress limits and
  approval gates all apply.
- Triggers, conditions and actions come from fixed lists. There is no scripting and no outbound call.
- A rule never reacts to a change its own chain caused, and a chain is at most `TASK_RULE_MAX_DEPTH` long.
- A rule runs at most once per triggering event, or once per task and waiting period for time triggers.

## Consequences
A manager leaving stops their rules until someone else saves them. Refusals are kept as failed runs for the project's
managers to read, and are not retried.
