# CriticalPath for Jira

Deterministic critical-path (CPM) schedule intelligence for Jira, built for
Atlassian Codegeist 2026 (Specialized Industries; Agents / MCP / Teamwork Graph).

## What it does
- **Project page**: Gantt with the critical chain in red and float tails,
  float table, schedule risks grouped by severity (zero-float, overdue,
  fan-out, unowned critical work), critical-owner Teamwork Graph context,
  delay attribution against a stored baseline, and slip simulation
  ("what if this task slips N days?").
- **Issue panel**: per-issue float, early start/finish day offsets, blockers and critical status.
- **Rovo agent**: answers delay questions using only computed evidence
  (float, chain, slip impact) — no invented dates.
- **MCP tools**: the same three actions exposed as managed MCP tools.
- **Teamwork Graph**: owner/team context for critical assignees as an
  enhancement layer; silently degrades if graph data is unavailable.
- **One-click demo dataset**: seeds a 33-task high-speed-rail viaduct project
  (188-working-day programme) into any project so reviewers see the full picture
  immediately. Idempotent via the `criticalpath-demo` label.

## How it works
Dependencies come from Jira "Blocks" links. Durations prefer original
estimates, then story points (as days), then created-to-due windows, else a
stated 5-day default. All durations are **working days on a Mon–Fri
calendar**: the demo programme is 188 working days, which spans more
calendar days once weekends are skipped; the page shows both. Issue reads
are paginated with a stated 1,000-issue cap. The first analysis of a
dataset stores a baseline snapshot in app storage; later visits diff
against it (float eaten, finish drift, newly critical tasks). The CPM
engine is a pure function (`src/cpm.js`) with unit tests (`npm test`).

## Develop
```
npm install
npm test
forge deploy
forge install -p Jira
```
