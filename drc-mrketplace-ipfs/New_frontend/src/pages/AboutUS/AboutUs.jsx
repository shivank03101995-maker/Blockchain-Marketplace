import React from 'react';
import "./AboutUs.css"

export default function AboutUs() {
  return (
    <section className="panel info-panel">
      <h2 className="panel-title">About Us</h2>
      <h3 className="panel-subtitle">About the Portal</h3>

      <p className="panel-text">
        The Land Records Admin Panel helps authorized officers digitize land records,
        push verified documents to blockchain-backed systems, and maintain transparent
        administrative workflows.
      </p>

      <p className="panel-text">
        This portal is designed to reduce manual record dependency, improve traceability,
        and make land administration safer, faster, and easier to audit across departments.
      </p>

      <p className="panel-text">
        A key focus of the portal is the use of blockchain to strengthen trust in land
        record management. Once validated data is prepared by authorized users, important
        record references can be pushed to a blockchain-backed layer to create a tamper-
        evident history of submissions, approvals, and updates.
      </p>

      <p className="panel-text">
        This approach supports stronger integrity checks across the land administration
        lifecycle. Officers can track when a record was submitted, reviewed, approved,
        or modified, while departments benefit from a more reliable audit trail that is
        easier to verify during inspections, dispute resolution, and inter-agency review.
      </p>

      <p className="panel-text">
        By combining digital workflows with blockchain-backed verification, the portal
        aims to improve transparency, reduce the risk of unauthorized changes, and build
        greater confidence for administrators, field officials, and citizens who depend
        on secure and trustworthy land information systems.
      </p>
    </section>
  );
}
