# 0143. Performance is its own module

- Status: Accepted
- Date: 2026-12-26

## Context

Goals, review cycles, feedback and improvement plans (checklist section 14) need employees, reporting lines and branch visibility.

## Decision

A `performance` module with its own feature key. It reads employees through `EmployeesService` and visibility through `PeopleScope`, and needs People and Employees turned on.

Employees and managers use `performance/me/*`, where access follows the reporting line and needs no permission. HR uses `performance/*` with `performance:*` permissions.

## Consequences

People stays about the employment record. A tenant can leave appraisals off.
