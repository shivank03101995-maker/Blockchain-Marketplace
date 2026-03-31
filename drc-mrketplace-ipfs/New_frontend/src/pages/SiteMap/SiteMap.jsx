import "./SiteMap.css";

const siteMapSections = [
  {
    title: "Public Portal",
    links: [
      "Home",
      "About Us",
      "Contact Us",
      "Portal Guidelines",
      "Helpdesk",
      "Site Map"
    ]
  },
  {
    title: "Citizen and User Services",
    links: [
      "Role-based access selection",
      "OTP-based entry flow",
      "Support query submission",
      "Portal information and guidance pages"
    ]
  },
  {
    title: "Administrative Workspace",
    links: [
      "Overview dashboard",
      "Pending requests",
      "Push data to blockchain",
      "Manage records",
      "Admin profile"
    ]
  },
  {
    title: "Core Platform Functions",
    links: [
      "Land record digitization support",
      "Document upload and verification flow",
      "Blockchain-backed record push process",
      "Audit-oriented administrative tracking"
    ]
  }
];

export default function SiteMap() {
  return (
    <section className="panel info-panel sitemap-panel">
      <div className="sitemap-header">
        <h2 className="panel-title">Site Map</h2>
        <p className="panel-text">
          This page provides a quick overview of the main sections and services available within the
          Digital Land Records Portal.
        </p>
      </div>

      <div className="sitemap-grid">
        {siteMapSections.map((section) => (
          <article key={section.title} className="sitemap-card">
            <h3>{section.title}</h3>
            <ul>
              {section.links.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <div className="sitemap-note">
        <p>
          The portal structure may evolve over time as additional citizen services, record workflows,
          and departmental features are introduced.
        </p>
      </div>
    </section>
  );
}
