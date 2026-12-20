import Icon from "./Icon.jsx";

export function Panel({ title, children, actions, className = "" }) {
  return <section className={`panel ${className}`}>
    {(title || actions) && <div className="card-heading">{title && <h2>{title}</h2>}{actions}</div>}
    {children}
  </section>;
}

export function Status({ result, empty = "No records found." }) {
  return <>
    {result.pending && <p role="status" className="feedback feedback-info"><span aria-hidden="true" className="loading-indicator" />Loading…</p>}
    {result.error && <p role="alert" className="feedback feedback-error"><Icon name="info" size={17} />{result.error}</p>}
    {!result.pending && !result.error && result.data?.items?.length === 0 && <div className="empty-state"><Icon name="empty" size={27} /><span>{empty}</span></div>}
  </>;
}

export function Table({ headings, children }) {
  return <div className="table-wrap" role="region" aria-label="Data table" tabIndex={0}>
    <table className="data-table">
      <thead><tr>
        {headings.map((heading) => <th key={heading} scope="col">{heading}</th>)}
      </tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>;
}

