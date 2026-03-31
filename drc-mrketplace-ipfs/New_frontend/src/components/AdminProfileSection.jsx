function formatLabel(key) {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (char) => char.toUpperCase());
}

function formatValue(value) {
  if (value === null || value === undefined || value === "") return "Not available";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function AdminProfileSection({ user }) {
  const entries = Object.entries(user || {});

  return (
    <section className="panel profile-panel">
      <div className="profile-header">
        <div>
          <h2>Admin Profile</h2>
          <p>All available details for the currently logged-in admin account are shown below.</p>
        </div>
      </div>

      <div className="profile-grid">
        {entries.length ? (
          entries.map(([key, value]) => (
            <article key={key} className="profile-item">
              <span className="profile-label">{formatLabel(key)}</span>
              <strong className="profile-value">{formatValue(value)}</strong>
            </article>
          ))
        ) : (
          <p className="profile-empty">No admin profile details are available in the current session.</p>
        )}
      </div>
    </section>
  );
}
