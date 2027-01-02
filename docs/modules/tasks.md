# Tasks Module

Project task tracking: board, list, sprints and a task page. Feature key `tasks`. API under `/api/v1/tasks`.

## Features
- **Access:** a project is open to everyone with Tasks, or private to its members (viewer, member, manager); owners and admins see all. Enforced for lists, task pages, links, files, exports and mail.
- **Projects:** archive/restore, delete when empty, per-user stars, custom fields (text, number, date, select). A PATCH merges `customFields` into what is stored; an empty value clears one.
- **Tasks:** types, priorities, labels, assignees, watchers, due date, story points, estimate, parent/subtask, `blocks`/`relates`/`duplicates` links, comments with mentions, time logs, attachments, history.
- **Statuses:** per project, each counting as to do, in progress or done. Allowed next statuses, entry requirements and a work-in-progress limit. Every change is kept in `task_status_history`.
- **Board:** server-paged columns, drag or arrow keys to reorder.
- **List:** server paging and sorting, bulk update and delete. Priority, type and status sort by rank, not by spelling. `backlog=true` lists tasks in no sprint.
- **Sprints:** one active sprint per project, close with carry-over, burndown, drag between sprints and backlog.
- **CSV:** import and export run in the worker.
- **Events:** `tasks.task.created`, `tasks.task.updated`, `tasks.comment.added`, `tasks.task.due` (outbox).
- **Notifications:** email to assignees, watchers and mentioned employees; needs the `notifications` feature.
- **Reminders:** worker job, `TASKS_REMINDER_CRON` and `TASKS_REMINDER_LEAD_HOURS`.

## Rules
- Task keys come from a per-project counter and are never reused. Keys do not change when a task moves.
- Assignees and watchers are **employees**. They are matched to the signed-in user by email ("My tasks", skipping self-notification).
- The primary assignee is always in the assignee list.
- Permissions are the generic `modules:*` keys. Deletes need `modules:delete`.

## Code
`apps/api/src/modules/tasks/` (services per area, pure rules in `domain/`), `apps/web/src/modules/tasks/`, `apps/mobile/src/modules/tasks/`, shared constants in `packages/contracts/src/tasks.ts`.

## Limits
- Mobile covers my/all tasks, task page with status and comments, and task creation.
- Burndown counts only tasks still in the sprint; carried-over tasks leave it.
- The sprint drag view loads open work a page at a time; finished tasks outside a sprint are left out.
