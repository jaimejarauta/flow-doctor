// Text of one "Then" row. A joint action names every approval each ticket needs (needsLine, as the stand-up does), not the generic "other issues".
export const thenText = (t) => t.alsoNeeded?.length
  ? `Clear ${[t.issue, ...t.alsoNeeded].join(' and ')} together. ${t.needsLine ? `${t.needsLine}. ` : ''}${t.action}. ${t.why}`
  : `${t.action}. ${t.why}`;
