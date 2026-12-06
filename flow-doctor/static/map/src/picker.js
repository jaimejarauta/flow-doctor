// What to tell the user about the project list: a stalled Jira read is not an empty account, and a cap is not a slow read.
const WHY = { slow: 'Jira was slow', cap: 'There are more projects than we list', error: 'Jira failed partway' };
export const pickerMessage = ({ partial, why, projects }) => (partial ? `${WHY[why] ?? WHY.slow}; the project list may be incomplete` : projects.length ? null : 'No projects found for your account.');
