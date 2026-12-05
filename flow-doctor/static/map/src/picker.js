// What to tell the user about the project list: a stalled Jira read is not an empty account.
export const pickerMessage = ({ partial, projects }) => (partial ? 'Jira was slow; the project list may be incomplete' : projects.length ? null : 'No projects found for your account.');
