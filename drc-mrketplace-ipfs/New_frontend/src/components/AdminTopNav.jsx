const topNavItems = [
  { id: "dashboard", label: "Overview" },
  { id: "about", label: "About Us" },
  { id: "profile", label: "Profile" }
];

export default function AdminTopNav({ activeView, onViewChange }) {
  return (
    <nav className="nav" aria-label="Admin top navigation">
      {topNavItems.map((item) => (
        <button
          key={item.id}
          type="button"
          className={activeView === item.id ? "active" : ""}
          onClick={() => onViewChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}
