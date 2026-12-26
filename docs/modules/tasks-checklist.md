# Tasks and work management checklist

Status of the requested feature list, first surveyed in the code on 2026-12-25 and updated as items are built (`apps/api/src/modules/tasks`, `apps/web/src/modules/tasks`, the mobile tasks module and the platform features they could use). This is a code survey: nothing was run for that survey. Rows changed since are backed by tests.

`[x]` = seen in code. `[~]` = partial. `[ ]` = missing.

Totals: 67 in code, 6 partial, 6 missing, of 79.

| Section | In code | Partial | Missing |
|---|---|---|---|
| Task and work item management | 11 | 0 | 0 |
| Projects and organisation | 6 | 0 | 0 |
| Views | 4 | 0 | 0 |
| Workflow | 6 | 0 | 0 |
| Agile and planning | 7 | 0 | 0 |
| Collaboration | 5 | 0 | 1 |
| Notifications | 3 | 1 | 0 |
| Time tracking | 4 | 0 | 0 |
| Search and filters | 4 | 0 | 0 |
| Reporting | 6 | 0 | 0 |
| Intake and service requests | 3 | 0 | 1 |
| Users, security and administration | 3 | 2 | 1 |
| Integrations and platform | 2 | 3 | 1 |
| AI features | 3 | 0 | 2 |

## 1. Task and work item management

- [x] **1.1** Create, edit, clone, move, archive and delete tasks - All on the task page. Archived tasks leave lists and limits until restored. Clone and archive are web only.
- [x] **1.2** Subtasks, checklists and multi-level hierarchy (goal, epic, story, task, subtask) - A parent is never below its child. Checklists on web; mobile ticks them.
- [x] **1.3** Task types such as task, bug, story, epic and request - All five, plus subtask.
- [x] **1.4** Title, rich-text description, priority, status, labels and tags - The description is Markdown (headings, lists, links, bold, italic, code, quotes), formatted on web and mobile; raw HTML stays text.
- [x] **1.5** Single or multiple assignees, reporters, watchers and followers - Primary and more assignees, a reporter (the creator by default) and watchers, all employees. Watching is following.
- [x] **1.6** Start dates, due dates and reminders - A task cannot start after it is due. One email before the due date, and personal reminders at a chosen time (web).
- [x] **1.7** Recurring tasks and task templates - A task can be saved as a template or repeated daily, weekly or monthly (web).
- [x] **1.8** Dependencies (blocks, blocked by, relates to, duplicates) - A blocked task can still be completed.
- [x] **1.9** Milestones - Per project, with a date, progress and reached mark.
- [x] **1.10** Bulk editing - Status, priority, sprint, assignee and delete.
- [x] **1.11** Unique task IDs - Per-project keys such as TASK-000001, never reused.

## 2. Projects and organisation

- [x] **2.1** Workspaces, teams, projects and portfolios - The tenant is the workspace; user groups are teams; portfolios roll up the health and progress of projects.
- [x] **2.2** Project templates - A project's workflow, custom fields, groups, folder and description, used to start new ones. Tasks are not copied.
- [x] **2.3** Sections, folders, components and categories - Sections, components and categories per project, set and filtered on tasks; projects sit in named folders.
- [x] **2.4** Custom fields - Text, number, date and select, per project.
- [x] **2.5** Project status updates and health indicators - Managers post on track, at risk or off track with a note; the latest shows on the project.
- [x] **2.6** Cross-project tasks - A task keeps one home project and can be shown in others, which may view it but not change it.

## 3. Views

- [x] **3.1** List, board (Kanban), table, calendar, timeline and Gantt views - Per project (web). The list is the table; Gantt draws blocking links.
- [x] **3.2** Personal "My Tasks" view - Your tasks across every project (web), and the mobile default.
- [x] **3.3** Swimlanes, grouping and sorting - Group by assignee, priority, type or section: swimlanes on the board, a grouped column in the list; list sorting and board order.
- [x] **3.4** Saved and shared custom views - View, grouping and filters saved by name, optionally shared with the company.

## 4. Workflow

- [x] **4.1** Custom statuses and transitions - Each project names its statuses, orders them and says which may follow which (Project settings).
- [x] **4.2** Transition rules, required fields and validations - A status can require an assignee, due date, description, points, estimate or done blockers.
- [x] **4.3** Approval flows - A status can need approval; project managers (or the owner, or a tenant approval chain) decide, and the task moves only then.
- [x] **4.4** Work-in-progress limits - Per status; refused when full, shown on the board column.
- [x] **4.5** Trigger-based automation rules - Per project: on create, status change, overdue or time in a status; change status, priority or labels, assign, or notify. Each runs with its owner's access.
- [x] **4.6** Auto-assignment and escalation - Rules assign to a person, in turn or to whoever has least; time rules escalate and tell project managers.

## 5. Agile and planning

- [x] **5.1** Product backlog and prioritisation - Tasks outside a sprint form a backlog ranked by moving them up and down, beside priority.
- [x] **5.2** Sprint planning, start and completion - One active sprint per project; closing carries unfinished work over.
- [x] **5.3** Story points and estimation - Story points and estimated minutes.
- [x] **5.4** Epics and roadmaps - A roadmap of goals and epics across projects, dated from their children when undated.
- [x] **5.5** Release and version tracking - Releases per project with a date, progress and released mark; tasks are set and filtered by release.
- [x] **5.6** Capacity and workload planning - Owners and admins see planned hours from open estimates against capacity by week, less holidays and leave.
- [x] **5.7** Baselines and critical path - On the Gantt view: the critical path from blocking links, and saved baselines to compare due dates against.

## 6. Collaboration

- [x] **6.1** Comments, threaded replies, mentions and reactions - One level of replies and a fixed set of reactions, on web and mobile.
- [x] **6.2** File attachments and previews - Upload and download up to 5 MB; images, PDFs and plain text preview in the page.
- [x] **6.3** Activity history
- [ ] **6.4** Proofing and annotation on files
- [x] **6.5** Shared documents and wiki pages - Tasks link pages of the Documents module, which has spaces and revisions.
- [x] **6.6** Guest and client access - Invite as a guest; they see only the projects they are added to, read and comment, and are refused everywhere else.

## 7. Notifications

- [~] **7.1** In-app, email, push and chat notifications - In-app inbox and email, to assignees, watchers and mentioned people. Push needs mobile push keys and chat needs a chat app account.
- [x] **7.2** Notification inbox - Bell with an unread count and an inbox on web; inbox on mobile.
- [x] **7.3** Daily or weekly digests - Each person opts in; unread items by email, in the company's time zone, leaving out what they can no longer open.
- [x] **7.4** User-level notification preferences - Per kind of notification, in the app and by email.

## 8. Time tracking

- [x] **8.1** Timers and manual time logs - One running timer each, on web and mobile, beside manual logs.
- [x] **8.2** Estimated versus actual effort - Time spent is shown against the estimate.
- [x] **8.3** Timesheets and approvals - A week's time goes to the reporting line (or the owner); sent and approved weeks are locked, a rejected one reopens.
- [x] **8.4** Billable and non-billable hours - Each log is marked, and a timesheet totals both. No rates or invoicing.

## 9. Search and filters

- [x] **9.1** Global search - Across every project the reader can open, from the Find tasks page. The top bar still searches pages only.
- [x] **9.2** Advanced filters and query language - Filters, and a query language over status, priority, type, label, project, assignee, state, due date and words.
- [x] **9.3** Saved filters - Saved as part of a view, private or shared.
- [x] **9.4** Keyboard shortcuts and quick actions - n, /, b, l and ? on the task list, beside Cmd+K and arrow keys on cards.

## 10. Reporting

- [x] **10.1** Custom dashboards and widgets - A My work widget on the dashboard: open, overdue and due in the next 7 days, by project; your choice can be saved and shared as a view.
- [x] **10.2** Burndown, burnup and velocity charts - Sprint burndown; burnup within cumulative flow; points finished per sprint.
- [x] **10.3** Cumulative flow, cycle time and lead time - Per project, over 7 to 180 days (UTC days).
- [x] **10.4** Workload, progress and overdue reports - Per project, open and overdue work and estimates by person.
- [x] **10.5** Goals and OKR tracking - A goal has key results with start, target and current values; its progress shows on the roadmap.
- [x] **10.6** Scheduled reports and exports - Daily, weekly or monthly task exports, made with your current access; an in-app and email link, never an attachment.

## 11. Intake and service requests

- [x] **11.1** Public and internal request forms - Project forms with their own questions, filled by members or through a secret public link; submissions join the request queue. The public route was signed off.
- [ ] **11.2** Email-to-task
- [x] **11.3** Request queues and triage - Each project has a request queue; anyone who sees the project asks, those who edit it accept into a task or decline with a reason.
- [x] **11.4** SLA tracking - Per project targets to answer and to finish a request; missed ones are marked and project managers told. Elapsed hours, not working hours.

## 12. Users, security and administration

- [x] **12.1** Roles and permissions at workspace, project and task level - Tenant roles; private projects with viewer, member and manager; single tasks restricted to named people.
- [~] **12.2** Single sign-on and two-factor authentication - Has two-factor. Missing single sign-on.
- [x] **12.3** User provisioning and groups - Invites, user creation, roles, user groups, and SCIM 2.0 (users and groups) from an identity provider. Provisioned people sign in by invite until single sign-on exists. Not yet tried against a live identity provider.
- [x] **12.4** Audit logs - Platform audit trail and task history.
- [~] **12.5** Data backup, retention and encryption - Has backup and restore scripts. No task retention rules or field encryption seen.
- [ ] **12.6** Billing and subscription management - The payment adapter takes customer payments; it does not bill tenants.

## 13. Integrations and platform

- [x] **13.1** APIs and webhooks - REST API, API keys and webhooks, including task created, updated and commented (ids only).
- [~] **13.2** Chat, email, calendar, code repository and file storage integrations - Has outgoing email and file storage. Missing chat, calendar, code repository.
- [x] **13.3** Import and export (CSV, JSON) - Both from the task list; JSON import is checked row by row like CSV.
- [ ] **13.4** App marketplace and plugins
- [~] **13.5** Mobile and desktop apps with offline support - Mobile lists, opens and creates tasks; web is installable. Missing offline task data and a desktop app.
- [~] **13.6** Localisation, time zones and dark mode - Has dark mode, translatable strings and task dates judged in the tenant's time zone. Only English is shipped.

## 14. AI features

- [ ] **14.1** Task creation from natural language
- [ ] **14.2** Summaries of tasks, threads and projects
- [x] **14.3** Suggested priority, assignee and due date - Offered while creating a task, from how similarly titled tasks of the project went. Rule based, not a language model.
- [x] **14.4** Risk and delay prediction - The project report lists open tasks likely to be late and why (overdue, blocked, not started, over estimate, unassigned). Rule based, not a model.
- [x] **14.5** Duplicate detection - Likely duplicates of the title show while creating a task (shared trigrams); people can also link duplicates.
