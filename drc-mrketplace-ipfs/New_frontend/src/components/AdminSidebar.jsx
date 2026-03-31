const sections = [
  { id: "dashboard", label: "Dashboard" },
  { id: "push-data", label: "Push Data" },
  { id: "pending-requests", label: "Pending Requests" },
  { id: "manage-records", label: "Manage Records" }
];

export default function AdminSidebar({ activeSection, onSectionChange }) {
  return (
    <aside className="sidebar" aria-label="Admin sections">
      {sections.map((section) => (
        <button
          key={section.id}
          className={activeSection === section.id ? "active" : ""}
          type="button"
          onClick={() => onSectionChange(section.id)}
        >
          {section.label}
        </button>
      ))}
    </aside>
  );
}
