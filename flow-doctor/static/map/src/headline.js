// The map's headline and its one-line summary for the top root blocker. A joint group is named whole, and what it frees is what the whole group frees.
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const headline = (top) => {
  if (!top) return 'No single blocker stands out.';
  const owner = top.owner === 'UNASSIGNED' || !top.owner ? 'Nobody owns it.' : `Ask ${top.owner}.`;
  if (top.together?.length) {
    const names = [top.key, ...top.together];
    return `Clear ${names.join(' and ')} first. ${top.freed ? `Together they free ${plural(top.freed, 'issue')}` : `${names.length > 2 ? 'None' : 'Neither'} frees anything alone`}: ${top.needsLine}. ${top.action}.`;
  }
  return top.freed ? `Clear ${top.key} first. It frees ${plural(top.freed, 'issue')}. ${owner}` : `Clear ${top.key} first. It frees nothing alone, but the issues behind it need it. ${owner}`;
};
export const topSummary = (top) => (!top ? 'No root blocker frees any issue.' : top.together?.length ? `Clearing ${[top.key, ...top.together].join(' and ')} together frees ${top.freed ? plural(top.freed, 'issue') : 'nothing yet'}.` : top.freed ? `Clearing ${top.key} frees ${plural(top.freed, 'issue')}.` : `${top.key} frees nothing alone.`);
