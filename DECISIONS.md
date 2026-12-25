# Decisions (Employee Self-Service)

| Question | Advice | Chosen | Why |
|---|---|---|---|
| Who reads grievances? | Keep admin grants explicit, without grievances | HR roles with a separate grievance permission; managers never; not anonymous | Approved with the plan |
| First bank entry: write or hold? | Always hold on self-service | Held for approval; HR and onboarding paths unchanged | Otherwise an unreviewed account would be paid |
| Which HR files can an employee see? | Enforce in list and download | Own uploads, plus files HR shares (`shared_with_employee`, default off) | Approved with the plan |
| Self routes: extend existing controller or new file? | New file | `people/my-profile.controller.ts` | `feat/hrms-org` changes the existing controllers |
| Migration number | 0019 or later | People `0019` | 0017 and 0018 are taken on `feat/hrms-org`; migrations are tracked by name |
| Which People tabs do non-admins see? | Gate admin tabs | Hide designations, grades and rules; keep directory, departments, HR profiles; land on My profile | Members already have read access to the directory and profiles |
| Where to keep these two files? | - | Root of the ESS worktree, committed with the work | The main checkout is in use by another session |
| May pull requests be merged? | - | Yes: merge each ESS pull request into `main` once its checks pass | The user wrote "merge to main and push" |
