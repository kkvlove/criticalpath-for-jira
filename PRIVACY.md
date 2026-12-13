# Privacy Policy — CriticalPath for Jira

CriticalPath computes schedule analysis (critical path, float, risks, slip
simulation) from data already inside your Jira site: issue summaries,
status, estimates, due dates, assignees and "Blocks" links.

- **No personal data is stored by the app.** Schedule analysis runs on
  demand inside Atlassian Forge. The only data written to Forge app storage
  (`storage:app`) is a per-project schedule baseline snapshot
  (`baseline:<projectKey>:<mode>`): capture date, project duration and
  finish date, critical-path task keys, and per-task schedule numbers
  (`dur`, `es`, `ef`, `float`, `isCritical`). No issue summaries, comments,
  assignees, account IDs, or other personal data are persisted.
- **Data stays in Atlassian.** Requests run inside Atlassian Forge and call
  Jira / Teamwork Graph APIs as the viewing user. Nothing is sent to any
  external server, analytics service or third party.
- **Project and baseline writes.** The first analysis of a Jira project
  records a baseline snapshot in Forge app storage so subsequent runs can
  diff float drift, and "Reset baseline" replaces it on demand. The only
  Jira write is the optional "Load demo dataset" button, which creates
  clearly labelled demo issues (`criticalpath-demo`) in the current project
  at the user's request (and clears that project's stored baselines).
- **No tracking, no cookies, no ads.**

Questions: open an issue in this repository.
