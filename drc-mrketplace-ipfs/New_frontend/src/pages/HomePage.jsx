import { useEffect, useState } from "react";
import OTPAuthCard from "../components/OTPAuthCard";
import IntroSection from "../components/IntroSection";
import PageShell from "../components/PageShell";
import RoleSelectBar from "../components/RoleSelectBar";
import AboutUs from "./AboutUS/AboutUs";
import ContactUs from "./ContactUs/ContactUs";
import Helpdesk from "./Helpdesk/Helpdesk";
import PortalGuidelines from "./PortalGuidelines/PortalGuidelines";
import SiteMap from "./SiteMap/SiteMap";

const PUBLIC_SECTION_STORAGE_KEY = "landrecords-public-section";

function getInitialPublicSection() {
  if (typeof window === "undefined") {
    return "home";
  }

  const storedSection = window.sessionStorage.getItem(PUBLIC_SECTION_STORAGE_KEY);
  return storedSection === "about" ||
    storedSection === "contact" ||
    storedSection === "guidelines" ||
    storedSection === "helpdesk" ||
    storedSection === "sitemap"
    ? storedSection
    : "home";
}

export default function HomePage({ onAuthSuccess }) {
  const [selectedRole, setSelectedRole] = useState("admin");
  const [activeSection, setActiveSection] = useState(getInitialPublicSection);

  useEffect(() => {
    window.sessionStorage.setItem(PUBLIC_SECTION_STORAGE_KEY, activeSection);
  }, [activeSection]);

  const footer = {
    navLinks: [
      { label: "Home", onClick: () => setActiveSection("home") },
      { label: "About Us", onClick: () => setActiveSection("about") },
      { label: "Contact Us", onClick: () => setActiveSection("contact") },
      { label: "Portal Guidelines", onClick: () => setActiveSection("guidelines") },
      { label: "Helpdesk", onClick: () => setActiveSection("helpdesk") },
      { label: "Site Map", onClick: () => setActiveSection("sitemap") }
    ]
  };

  return (
    <PageShell className="home-page" footer={footer}>
      <RoleSelectBar
        selectedRole={selectedRole}
        onChangeRole={setSelectedRole}
        activeSection={activeSection}
        onSectionChange={setActiveSection}
      />

      {activeSection === "home" && (
        <main className="home-main">
          <IntroSection />
          <section className="auth-pane">
            <OTPAuthCard selectedRole={selectedRole} onAuthSuccess={onAuthSuccess} />
          </section>
        </main>
      )}

      {activeSection === "about" && <AboutUs />}
      {activeSection === "contact" && <ContactUs />}
      {activeSection === "guidelines" && <PortalGuidelines />}
      {activeSection === "helpdesk" && <Helpdesk />}
      {activeSection === "sitemap" && <SiteMap />}
    </PageShell>
  );
}
