export default function StatsCards({ stats }) {
  return (
    <section className="stats">
      <article>
        <h4>Cities</h4>
        <p>{stats?.cities ?? 12}</p>
      </article>
      <article>
        <h4>Tehsils</h4>
        <p>{stats?.tehsils ?? 45}</p>
      </article>
      <article>
        <h4>Villages</h4>
        <p>{stats?.villages ?? 320}</p>
      </article>
      <article>
        <h4>Records Pushed</h4>
        <p>{(stats?.records ?? 8450).toLocaleString()}</p>
      </article>
    </section>
  );
}
