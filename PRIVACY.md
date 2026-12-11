# Privacy Policy — CriticalPath for Jira

CriticalPath computes schedule analysis (critical path, float, risks, slip
simulation) from data already inside your Jira site: issue summaries,
status, estimates, due dates, assignees and "Blocks" links.

- **No personal data is stored by the app.** The app keeps no database and
  writes nothing to Forge storage. Analysis is computed on demand, in
  memory, per request.
- **Data stays in Atlassian.** Requests run inside Atlassian Forge and call
  Jira / Teamwork Graph APIs as the viewing user. Nothing is sent to any
  external server, analytics service or third party.
- **Writes are explicit.** The only write is the optional "Load demo
  dataset" button, which creates clearly labelled demo issues
  (`criticalpath-demo`) in the current project at the user's request.
- **No tracking, no cookies, no ads.**

Questions: open an issue in this repository.
