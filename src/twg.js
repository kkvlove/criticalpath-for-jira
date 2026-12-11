// Teamwork Graph enhancement layer (curated queries only, no registration).
// Best-effort: any failure or empty result degrades to a note, never an
// error in the main path. Missing scopes silently omit data, so empty
// results are reported as "no graph context returned", not as facts.
import apiImport from '@forge/api';
const api = apiImport?.default ?? apiImport;

async function twg(query, variables) {
  const res = await api.asUser().requestTeamworkGraph(query, variables);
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
    try {
      const data = await twg(
        `query criticalpath_ownerContext($userId: ID!) {
           atlassianUserAssignedJiraWorkItems(userId: $userId, first: 25) {
             edges { node { ... on JiraWorkItem { id title } } }
           }
           atlassianUserInTeams(userId: $userId, first: 10) {
             edges { node { ... on AtlassianTeam { id displayName } } }
           }
         }`,
        { userId: accountId.startsWith('ari:') ? accountId : `ari:cloud:identity::user/${accountId}` }
      );
      const items = data?.atlassianUserAssignedJiraWorkItems?.edges || [];
      const teams = data?.atlassianUserInTeams?.edges || [];
      owners.push({
        accountId,
        name: namesById[accountId] || null,
        assignedWorkItemsInGraph: items.length,
        sampleTitles: items.slice(0, 5).map((e) => e.node?.title).filter(Boolean),
        teams: teams.map((e) => e.node?.displayName).filter(Boolean),
      });
    } catch (e) {
      owners.push({ accountId, name: namesById[accountId] || null, error: 'unavailable' }); // never surface raw graph errors
    }
  }
  const anyData = owners.some((o) => o.assignedWorkItemsInGraph > 0 || o.teams?.length);
  return {
    owners,
    note: anyData
      ? 'Teamwork Graph context via curated queries atlassianUserAssignedJiraWorkItems + atlassianUserInTeams.'
      : 'Teamwork Graph returned no rows for these owners (scope not granted or graph has no data yet); core analysis is unaffected.',
  };
}
