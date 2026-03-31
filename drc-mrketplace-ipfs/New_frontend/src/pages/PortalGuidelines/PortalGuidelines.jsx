import "./PortalGuidelines.css";

const guidelines = [
  {
    title: "Purpose of the Portal",
    description:
      "This portal is intended to provide guided access to land record services, administrative workflows, document visibility, and blockchain-backed record processing for authorized and legitimate users."
  },
  {
    title: "Accuracy of Information",
    description:
      "Users must provide accurate, complete, and up-to-date information while submitting queries, documents, record details, or administrative actions. False, incomplete, or misleading data may result in rejection or restricted access."
  },
  {
    title: "Authorized Usage",
    description:
      "The portal must be used only for lawful purposes connected to land record access, review, issuance, verification, or related administrative support. Any misuse, unauthorized access attempt, or activity that disrupts services is prohibited."
  },
  {
    title: "Document and Record Responsibility",
    description:
      "Users and departments remain responsible for the authenticity of uploaded documents and entered record information. Submission through the portal does not automatically validate ownership, entitlement, or legal standing unless formally verified by the competent authority."
  },
  {
    title: "Blockchain-backed Record Actions",
    description:
      "Certain validated data and workflow events may be pushed to a blockchain-backed system to create a tamper-evident audit trail. This supports transparency, traceability, and reviewability of key actions performed through the portal."
  },
  {
    title: "Privacy and Data Handling",
    description:
      "Personal and administrative information entered on the portal should be handled carefully. Users must avoid sharing confidential credentials and should use only official communication channels for support or issue escalation."
  },
  {
    title: "Security of Credentials",
    description:
      "Each user is responsible for maintaining the confidentiality of login details, OTP-based access, and device security. Suspected misuse or unauthorized activity should be reported immediately to the portal support team."
  },
  {
    title: "Service Availability",
    description:
      "Portal services may be updated, restricted, or temporarily unavailable during maintenance, security checks, or system upgrades. The administration reserves the right to modify features to improve reliability and compliance."
  },
  {
    title: "Legal and Administrative Review",
    description:
      "Outputs, records, acknowledgements, and status messages shown on the portal may still remain subject to departmental review, legal interpretation, and applicable land administration rules before final acceptance."
  },
  {
    title: "User Queries and Support",
    description:
      "Queries submitted through the Contact Us page should contain clear and genuine information. The portal team may contact users for clarification before processing requests, complaints, or service-related issues."
  }
];

export default function PortalGuidelines() {
  return (
    <section className="panel info-panel guidelines-panel">
      <div className="guidelines-header">
        <h2 className="panel-title">Portal Guidelines</h2>
        <p className="panel-text">
          These guidelines outline the common terms, usage expectations, and service conditions for
          using the Digital Land Records Portal and its blockchain-backed workflow features.
        </p>
      </div>

      <div className="guidelines-grid">
        {guidelines.map((item) => (
          <article key={item.title} className="guideline-card">
            <h3>{item.title}</h3>
            <p>{item.description}</p>
          </article>
        ))}
      </div>

      <div className="guidelines-note">
        <p>
          Continued use of the portal indicates acceptance of these general service guidelines. For
          official legal interpretation, users should refer to applicable departmental rules, government
          orders, and notified land administration procedures.
        </p>
      </div>
    </section>
  );
}
