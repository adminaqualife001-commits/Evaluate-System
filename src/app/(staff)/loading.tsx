/** Shown instantly while a page loads, so clicks feel immediate. */
export default function Loading() {
  return (
    <div className="skeleton-page" aria-busy="true" aria-label="Loading">
      <div className="sk sk-title" />
      <div className="kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card sk-card" />
        ))}
      </div>
      <div className="row">
        <div className="card sk-card grow1" style={{ height: 260 }} />
        <div className="card sk-card grow2" style={{ height: 260 }} />
      </div>
      <div className="card sk-card" style={{ height: 320 }} />
    </div>
  );
}
