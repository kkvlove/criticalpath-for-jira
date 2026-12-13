// Teamwork Graph enhancement layer (curated queries only, no registration).
// Best-effort: any failure or empty result degrades to a note, never an
// error in the main path. Missing scopes silently omit data, so empty
// results are reported as "no graph context returned", not as facts.
//
// Scope check (manifest.yml): read:graph:issue:jira (JiraWorkItem),
// read:graph:user:atlassian (AtlassianUser start node) and
// read:graph:team:atlassian (AtlassianTeam) are all requested. A site
// admin must also grant them at install; ungranted scopes return no rows
// with no error, which the note below states plainly.
// The two curated fields are queried separately so one unavailable field
// (e.g. teams) cannot discard the other's rows, and the operation name
// is passed explicitly as the third requestTeamworkGraph argument.
import apiImport from '@forge/api';
const api = apiImport?.default ?? apiImport;

async function twg(operationName, query, variables) {
  const res = await api.asUser().requestTeamworkGraph(query, variables, operationName);
  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join('; '));
  }
  return json.data;
}

// Owner load + teams for the people who own critical-path work.
// accountIds: Jira account ids of critical task assignees (max 5 queried).
export async function ownerGraphContext(accountIds, namesById = {}) {
  const ids = [...new Set(accountIds.filter(Boolean))].slice(0, 5);
  if (!ids.length) return { owners: [], note: 'No assignees on critical tasks to look up in Teamwork Graph.' };
  const owners = [];
  for (const accountId of ids) {
    const userId = accountId.startsWith('ari:')
      ? accountId
      : `ari:cloud:identity::user/${accountId}`;
    const owner = { accountId, name: namesById[accountId] || null, teams: [] };
    try {
      const data = await twg(
        'criticalpath_ownerWork',
        `query criticalpath_ownerWork($userId: ID!) {
           atlassianUserAssignedJiraWorkItems(userId: $userId, first: 25) {
             edges { node { ... on JiraWorkItem { id title } } }
           }
         }`,
        { userId }
      );
      const items = data?.atlassianUserAssignedJiraWorkItems?.edges || [];
      owner.assignedWorkItemsInGraph = items.length;
      owner.sampleTitles = items.slice(0, 5).map((e) => e.node?.title).filter(Boolean);
    } catch (e) {
      owner.error = 'unavailable'; // never surface raw graph errors
    }
    try {
      const data = await twg(
        'criticalpath_ownerTeams',
        `query criticalpath_ownerTeams($userId: ID!) {
           atlassianUserInTeams(userId: $userId, first: 10) {
             edges { node { ... on AtlassianTeam { id displayName } } }
           }
         }`,
        { userId }
      );
      const teams = data?.atlassianUserInTeams?.edges || [];
      owner.teams = teams.map((e) => e.node?.displayName).filter(Boolean);
    } catch (e) {
      // Teams are optional context; absence is not an owner-level error.
    }
    owners.push(owner);
  }
  const anyData = owners.some((o) => o.assignedWorkItemsInGraph > 0 || o.teams?.length);
  return {
    owners,
    note: anyData
      ? 'Owner load and teams from Teamwork Graph curated queries (atlassianUserAssignedJiraWorkItems, atlassianUserInTeams), permission-filtered for the viewing user.'
      : 'Teamwork Graph returned no owner context for this site yet. The app requests the graph scopes, but a site admin must grant them (Connected Apps > CriticalPath > Permissions) and the graph must have indexed this site; until then owner load is shown from Jira assignees only and the critical-path analysis is unaffected.',
  };
}
