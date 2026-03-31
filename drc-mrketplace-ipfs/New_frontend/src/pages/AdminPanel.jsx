import { useEffect, useMemo, useState } from "react";
import { clearAuth, getDashboardStats } from "../api";
import AdminProfileSection from "../components/AdminProfileSection";
import AdminSectionPlaceholder from "../components/AdminSectionPlaceholder";
import AdminSidebar from "../components/AdminSidebar";
import AdminTopNav from "../components/AdminTopNav";
import PageShell from "../components/PageShell";
import PendingRequestsPanel from "../components/PendingRequestsPanel";
import PushDataForm from "../components/PushDataForm";
import StatsCards from "../components/StatsCards";
import AboutUs from "./AboutUS/AboutUs";

const PUBLIC_SECTION_STORAGE_KEY = "landrecords-public-section";

function safeParseUser(userLabel) {
  try {
    return JSON.parse(userLabel || "{}");
  } catch {
    return {};
  }
}

export default function AdminPanel({ token, userLabel, onLogout }) {
  const user = useMemo(() => safeParseUser(userLabel), [userLabel]);
  const userPill = user?.email || "Admin";

  const [stats, setStats] = useState({ cities: 12, tehsils: 45, villages: 320, records: 8450 });
  const [activeView, setActiveView] = useState("dashboard");
  const [activeSection, setActiveSection] = useState("dashboard");
  const [requestRefreshKey, setRequestRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!token) return;
    getDashboardStats(token).then((res) => {
      if (cancelled) return;
      const d = res?.data;
      if (d) {
        setStats({
          cities: 12,
          tehsils: 45,
          villages: 320,
          records: d.pendingRequests || d.drcsIssuedTotal || 8450
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [token]);

  function handleLogout() {
    clearAuth();
    onLogout?.();
  }

  function handleRequestChanged() {
    setRequestRefreshKey((value) => value + 1);
    getDashboardStats(token).then((res) => {
      const d = res?.data;
      if (d) {
        setStats({
          cities: 12,
          tehsils: 45,
          villages: 320,
          records: d.pendingRequests || d.drcsIssuedTotal || 8450
        });
      }
    });
  }

  function navigateToPublicSection(section) {
    window.sessionStorage.setItem(PUBLIC_SECTION_STORAGE_KEY, section);
    clearAuth();
    onLogout?.();
  }

  function renderActiveSection() {
    if (activeSection === "dashboard") {
      return (
        <>
          <StatsCards stats={stats} />
          <PendingRequestsPanel token={token} refreshKey={requestRefreshKey} onChanged={handleRequestChanged} />
          <PushDataForm token={token} onPushed={handleRequestChanged} />
        </>
      );
    }

    if (activeSection === "push-data") {
      return <PushDataForm token={token} onPushed={handleRequestChanged} />;
    }

    if (activeSection === "pending-requests") {
      return <PendingRequestsPanel token={token} refreshKey={requestRefreshKey} onChanged={handleRequestChanged} />;
    }

    if (activeSection === "manage-records") {
      return (
        <AdminSectionPlaceholder
          title="Manage Records"
          description="This section is ready for record listing, search, and edit actions. Wire your records table or API-backed management view here next."
        />
      );
    }

    return null;
  }

  function renderMainContent() {
    if (activeView === "about") {
      return <AboutUs />;
    }

    if (activeView === "profile") {
      return <AdminProfileSection user={user} />;
    }

    return renderActiveSection();
  }

  const footer = {
    navLinks: [
      { label: "Home", onClick: () => navigateToPublicSection("home") },
      { label: "About Us", onClick: () => navigateToPublicSection("about") },
      { label: "Contact Us", onClick: () => navigateToPublicSection("contact") },
      { label: "Portal Guidelines", onClick: () => navigateToPublicSection("guidelines") },
      { label: "Helpdesk", onClick: () => navigateToPublicSection("helpdesk") },
      { label: "Site Map", onClick: () => navigateToPublicSection("sitemap") }
    ]
  };

  return (
    <PageShell className="page" footer={footer}>
      <header className="topbar">
        <div className="brand">LAND RECORDS ADMIN PANEL</div>
        <AdminTopNav activeView={activeView} onViewChange={setActiveView} />
        <div className="auth-box">
          <span className="user-pill">{userPill}</span>
          <button type="button" onClick={handleLogout}>
            Logout to Home
          </button>
        </div>
      </header>

      <div className={`layout ${activeView !== "dashboard" ? "single-column" : ""}`}>
        {activeView === "dashboard" ? (
          <AdminSidebar activeSection={activeSection} onSectionChange={setActiveSection} />
        ) : null}

        <main className="content">{renderMainContent()}</main>
      </div>
    </PageShell>
  );
}
