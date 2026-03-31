import "./Helpdesk.css";

const supportTopics = [
  {
    title: "Portal Access Support",
    description:
      "Get assistance with login issues, OTP access problems, session interruptions, or difficulty reaching the correct service section on the portal."
  },
  {
    title: "Land Record Query Support",
    description:
      "Users may seek help for record lookup issues, document visibility concerns, missing entries, or mismatched information observed during record access or verification."
  },
  {
    title: "Blockchain Workflow Assistance",
    description:
      "Support is available for blockchain push status checks, workflow confirmation issues, and guidance related to record events that appear delayed, pending, or under verification."
  },
  {
    title: "Document Submission Help",
    description:
      "Use the helpdesk when uploaded files are rejected, unclear, incomplete, or not appearing properly in the portal workflow after submission."
  },
  {
    title: "Technical Issue Reporting",
    description:
      "Report page loading errors, form submission failures, unexpected portal behavior, or display issues that affect smooth usage of the service."
  },
  {
    title: "Escalation and Follow-up",
    description:
      "If a submitted issue is not resolved within the expected timeframe, the helpdesk can guide users on follow-up steps and appropriate escalation channels."
  }
];

export default function Helpdesk() {
  return (
    <section className="panel info-panel helpdesk-panel">
      <div className="helpdesk-header">
        <h2 className="panel-title">Helpdesk</h2>
        <p className="panel-text">
          The helpdesk is available to support users with portal usage, record access issues, blockchain-
          related workflow concerns, document submissions, and general service assistance.
        </p>
      </div>

      <div className="helpdesk-meta-grid">
        <article className="helpdesk-meta-card">
          <h3>Primary Support</h3>
          <p><strong>Email:</strong> helpdesk@landrecords.gov</p>
          <p><strong>Phone:</strong> +91 9876543210</p>
          <p><strong>Working Hours:</strong> Monday to Friday, 10:00 AM to 6:00 PM</p>
        </article>

        <article className="helpdesk-meta-card">
          <h3>Before You Raise a Ticket</h3>
          <p>Keep your name, contact details, district, subject, and a clear description of the issue ready.</p>
          <p>Where relevant, include the record reference, submission context, and the date or time when the problem occurred.</p>
        </article>

        <article className="helpdesk-meta-card">
          <h3>Expected Support Flow</h3>
          <p>Queries are reviewed based on clarity, urgency, and service dependency. Users may be contacted for additional information before resolution or escalation.</p>
        </article>
      </div>

      <div className="helpdesk-topic-grid">
        {supportTopics.map((item) => (
          <article key={item.title} className="helpdesk-topic-card">
            <h3>{item.title}</h3>
            <p>{item.description}</p>
          </article>
        ))}
      </div>

      <div className="helpdesk-note">
        <p>
          For formal complaints, sensitive matters, or unresolved service delays, users should use the
          Contact Us form and provide complete details so the helpdesk team can route the issue correctly.
        </p>
      </div>
    </section>
  );
}
