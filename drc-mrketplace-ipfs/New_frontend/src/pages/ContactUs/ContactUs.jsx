import { useState } from "react";
import "./ContactUs.css";

const initialForm = {
  fullName: "",
  email: "",
  phone: "",
  district: "",
  subject: "",
  category: "general",
  message: "",
  preferredContact: "email"
};

export default function ContactUs() {
  const [form, setForm] = useState(initialForm);
  const [status, setStatus] = useState("");

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    setStatus("Your query has been recorded successfully. Our team will get back to you soon.");
    setForm(initialForm);
  }

  return (
    <section className="panel info-panel contact-panel">
      <div className="contact-header">
        <h2 className="panel-title">Contact Us</h2>
        <p className="panel-text">
          Reach out for support related to land record access, blockchain-backed record verification,
          approval workflows, document submission issues, or portal usage guidance.
        </p>
      </div>

      <div className="contact-layout">
        <aside className="contact-details-card">
          <h3>Support Information</h3>
          <p className="panel-text">
            Use the query form to raise complaints, request assistance, or report issues connected with
            land record visibility, blockchain push status, or administrative workflows.
          </p>

          <div className="contact-detail-list">
            <div className="contact-detail-item">
              <strong>Email</strong>
              <span>support@landrecords.gov</span>
            </div>
            <div className="contact-detail-item">
              <strong>Phone</strong>
              <span>+91 9876543210</span>
            </div>
            <div className="contact-detail-item">
              <strong>Helpdesk Hours</strong>
              <span>Monday to Friday, 10:00 AM to 6:00 PM</span>
            </div>
            <div className="contact-detail-item">
              <strong>Office Address</strong>
              <span>Land Records Department, CityName, StateName</span>
            </div>
          </div>
        </aside>

        <form className="contact-form-card" onSubmit={handleSubmit}>
          <h3>Submit Your Query</h3>

          <div className="contact-form-grid two-column">
            <label className="contact-field">
              <span>Full Name</span>
              <input
                type="text"
                name="fullName"
                value={form.fullName}
                onChange={handleChange}
                placeholder="Enter your full name"
                required
              />
            </label>

            <label className="contact-field">
              <span>Email Address</span>
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="Enter your email"
                required
              />
            </label>

            <label className="contact-field">
              <span>Phone Number</span>
              <input
                type="tel"
                name="phone"
                value={form.phone}
                onChange={handleChange}
                placeholder="Enter your phone number"
                required
              />
            </label>

            <label className="contact-field">
              <span>District / Location</span>
              <input
                type="text"
                name="district"
                value={form.district}
                onChange={handleChange}
                placeholder="Enter district or location"
                required
              />
            </label>

            <label className="contact-field">
              <span>Query Category</span>
              <select name="category" value={form.category} onChange={handleChange}>
                <option value="general">General Query</option>
                <option value="record-access">Land Record Access</option>
                <option value="blockchain-status">Blockchain Status</option>
                <option value="document-upload">Document Upload</option>
                <option value="approval-support">Approval Support</option>
                <option value="technical-issue">Technical Issue</option>
              </select>
            </label>

            <label className="contact-field">
              <span>Preferred Contact Method</span>
              <select name="preferredContact" value={form.preferredContact} onChange={handleChange}>
                <option value="email">Email</option>
                <option value="phone">Phone</option>
              </select>
            </label>
          </div>

          <label className="contact-field">
            <span>Subject</span>
            <input
              type="text"
              name="subject"
              value={form.subject}
              onChange={handleChange}
              placeholder="Enter subject of your query"
              required
            />
          </label>

          <label className="contact-field">
            <span>Query Details</span>
            <textarea
              name="message"
              value={form.message}
              onChange={handleChange}
              placeholder="Describe your issue or request in detail"
              rows="6"
              required
            />
          </label>

          <div className="contact-form-actions">
            <button type="submit" className="contact-submit">
              Submit Query
            </button>
            {status ? <p className="contact-status">{status}</p> : null}
          </div>
        </form>
      </div>
    </section>
  );
}
