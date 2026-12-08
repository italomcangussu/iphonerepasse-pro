import type React from "react";

/**
 * Safely render a ts_headline snippet (StartSel=<mark>, StopSel=</mark>) over a
 * raw message body. Text segments are rendered as escaped JSX children — so any
 * HTML in the message body is inert — while only the known marker delimiters
 * produce real <mark> highlights. Avoids XSS from dangerouslySetInnerHTML.
 */
export const renderSearchSnippet = (snippet: string): React.ReactNode => {
  if (!snippet) return null;
  return snippet.split(/(<mark>|<\/mark>)/g).reduce<{ nodes: React.ReactNode[]; on: boolean }>(
    (acc, part, i) => {
      if (part === '<mark>') return { ...acc, on: true };
      if (part === '</mark>') return { ...acc, on: false };
      if (part === '') return acc;
      acc.nodes.push(
        acc.on ? (
          <mark key={i} className="rounded bg-amber-200 px-0.5 text-inherit dark:bg-amber-500/40">{part}</mark>
        ) : (
          <span key={i}>{part}</span>
        )
      );
      return acc;
    },
    { nodes: [], on: false }
  ).nodes;
};
