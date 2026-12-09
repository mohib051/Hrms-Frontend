export function Panel({ title, children }) {
  return <section className="panel"><h2>{title}</h2>{children}</section>;
}

export function Status({ result, empty = "No records found." }) {
  return <>
    {result.pending && <p role="status">Loading…</p>}
    {result.error && <p role="alert" className="text-red-800">{result.error}</p>}
    {result.data?.items?.length === 0 && <p>{empty}</p>}
  </>;
}

export function Table({ headings, children }) {
  return <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead><tr className="border-b border-portal-border text-left">
        {headings.map((heading) => <th key={heading} scope="col" className="px-2 py-2">{heading}</th>)}
      </tr></thead>
      <tbody className="divide-y divide-portal-border [&_td]:px-2 [&_td]:py-2">{children}</tbody>
    </table>
  </div>;
}

