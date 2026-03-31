import { useEffect, useMemo, useState } from "react";
import { clearAuth, getIpfsAssetUrl, getMyAssets } from "../api";
import PageShell from "../components/PageShell";
import AboutUs from "./AboutUS/AboutUs";
import ContactUs from "./ContactUs/ContactUs";
import Helpdesk from "./Helpdesk/Helpdesk";
import PortalGuidelines from "./PortalGuidelines/PortalGuidelines";
import SiteMap from "./SiteMap/SiteMap";

const DASHBOARD_SECTIONS = [
  { id: "dashboard", label: "Dashboard", icon: "dashboard" },
  { id: "properties", label: "My Properties", icon: "properties" },
  { id: "history", label: "Transaction History", icon: "history" },
  { id: "documents", label: "Documents", icon: "documents" },
  { id: "support", label: "Support", icon: "support" }
];

function safeParseUser(userLabel) {
  try {
    return JSON.parse(userLabel || "{}");
  } catch {
    return {};
  }
}

function formatDate(value) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
}

function truncateHash(hash) {
  if (!hash) return "Pending";
  if (hash.length <= 20) return hash;
  return `${hash.slice(0, 10)}...${hash.slice(-8)}`;
}

function humanizeTransactionType(type) {
  if (!type) return "Update";
  return String(type)
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function parseAddressFields(address) {
  const parts = String(address || "")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);

  const extracted = {};
  for (const part of parts) {
    const [key, ...rest] = part.split(":");
    if (!key || rest.length === 0) continue;
    extracted[key.trim().toLowerCase()] = rest.join(":").trim();
  }

  return {
    khasraNumber: extracted.khasra || "450",
    katauniDetails: extracted.katauni || "Holding 100%",
    mutationDetails: extracted["dakhil kharij"] || extracted.dakhilkharij || "Sale Deed",
    geotagLocation: extracted.geotag || ""
  };
}

function getMapEmbedUrl(asset, parsedAddress) {
  if (asset?.latitude && asset?.longitude) {
    return `https://www.google.com/maps?q=${asset.latitude},${asset.longitude}&z=16&output=embed`;
  }

  const query = parsedAddress.geotagLocation || asset?.location || [asset?.city, asset?.state].filter(Boolean).join(", ");
  return query ? `https://www.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed` : "";
}

function getDisplayOwner(user, asset) {
  return asset?.currentOwner?.name || user?.name || user?.email || "Owner not available";
}

function getLastMutation(asset) {
  return asset?.transactions?.find((tx) => tx.type === "bought" || tx.type === "transferred") || null;
}

function getPropertyStats(asset, parsedAddress, user) {
  const lastMutation = getLastMutation(asset);

  return {
    owner: getDisplayOwner(user, asset),
    khasraNumber: parsedAddress.khasraNumber,
    katauniDetails: parsedAddress.katauniDetails,
    mutationType: lastMutation ? humanizeTransactionType(lastMutation.type) : parsedAddress.mutationDetails,
    mutationDate: lastMutation?.timestamp || asset?.updatedAt || asset?.createdAt,
    area: asset?.area ? `${asset.area} Acres` : "Not available",
    plotNumber: asset?.drcId || parsedAddress.khasraNumber
  };
}

function getSectionMeta(activeSection) {
  switch (activeSection) {
    case "properties":
      return {
        title: "My Properties",
        description: "Browse all blockchain-linked properties owned by this account."
      };
    case "history":
      return {
        title: "Transaction History",
        description: "Review blockchain transaction events, timestamps, and ownership flow."
      };
    case "documents":
      return {
        title: "Documents",
        description: "Open the exact blockchain-backed record and map files uploaded by admin."
      };
    case "support":
      return {
        title: "Support",
        description: "Property verification, blockchain transaction, and document support details."
      };
    default:
      return {
        title: "My Property Details",
        description: "Blockchain-synced land record dashboard with live ownership and document metadata."
      };
  }
}

function SidebarIcon({ kind }) {
  const paths = {
    dashboard: "M4 5h16v4H4zm0 6h9v8H4zm11 0h5v8h-5z",
    properties: "M4 7 12 3l8 4v10l-8 4-8-4z",
    history: "M12 5v7l5 3",
    documents: "M7 3h7l5 5v13H7z",
    support: "M12 18h.01M9.1 9a3 3 0 1 1 5.8 1c-.9.8-1.9 1.4-1.9 3"
  };

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[kind] || paths.dashboard} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function PropertyDashboardPage({ token, userLabel, onLogout }) {
  const user = useMemo(() => safeParseUser(userLabel), [userLabel]);
  const [activeTopView, setActiveTopView] = useState("overview");
  const [activeSection, setActiveSection] = useState("dashboard");
  const [assets, setAssets] = useState([]);
  const [selectedAssetId, setSelectedAssetId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [documentUrl, setDocumentUrl] = useState("");
  const [assetImageUrls, setAssetImageUrls] = useState({});

  useEffect(() => {
    let cancelled = false;

    async function loadAssets() {
      setLoading(true);
      setError("");

      try {
        const response = await getMyAssets(token);
        const nextAssets = response?.data?.assets || [];

        if (!cancelled) {
          setAssets(nextAssets);
          setSelectedAssetId((current) => current || nextAssets[0]?.drcId || "");
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "Could not fetch blockchain-backed property data.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (token) {
      loadAssets();
    }

    return () => {
      cancelled = true;
    };
  }, [token]);

  const selectedAsset = useMemo(() => {
    return assets.find((asset) => asset.drcId === selectedAssetId) || assets[0] || null;
  }, [assets, selectedAssetId]);

  const parsedAddress = useMemo(() => parseAddressFields(selectedAsset?.address), [selectedAsset?.address]);
  const sectionMeta = useMemo(() => getSectionMeta(activeSection), [activeSection]);
  const propertyStats = useMemo(
    () => getPropertyStats(selectedAsset, parsedAddress, user),
    [parsedAddress, selectedAsset, user]
  );
  const mapEmbedUrl = useMemo(
    () => getMapEmbedUrl(selectedAsset, parsedAddress),
    [parsedAddress, selectedAsset]
  );

  useEffect(() => {
    let cancelled = false;

    async function loadIpfsAssets() {
      if (!selectedAsset) {
        setImageUrl("");
        setDocumentUrl("");
        return;
      }

      try {
        const [nextImageUrl, nextDocumentUrl] = await Promise.all([
          selectedAsset.imageHash ? getIpfsAssetUrl(selectedAsset.imageHash) : Promise.resolve(""),
          selectedAsset.documentHash ? getIpfsAssetUrl(selectedAsset.documentHash) : Promise.resolve("")
        ]);

        if (!cancelled) {
          setImageUrl(nextImageUrl || "");
          setDocumentUrl(nextDocumentUrl || "");
        }
      } catch {
        if (!cancelled) {
          setImageUrl("");
          setDocumentUrl("");
        }
      }
    }

    loadIpfsAssets();
    return () => {
      cancelled = true;
    };
  }, [selectedAsset]);

  useEffect(() => {
    let cancelled = false;

    async function loadAssetImages() {
      if (!assets.length) {
        setAssetImageUrls({});
        return;
      }

      try {
        const resolved = await Promise.all(
          assets.map(async (asset) => [
            asset.drcId,
            asset.imageHash ? await getIpfsAssetUrl(asset.imageHash) : ""
          ])
        );

        if (!cancelled) {
          setAssetImageUrls(Object.fromEntries(resolved));
        }
      } catch {
        if (!cancelled) {
          setAssetImageUrls({});
        }
      }
    }

    loadAssetImages();
    return () => {
      cancelled = true;
    };
  }, [assets]);

  function handleLogout() {
    clearAuth();
    onLogout?.();
  }

  const footer = {
    navLinks: [
      { label: "Home", onClick: () => setActiveTopView("overview") },
      { label: "About Us", onClick: () => setActiveTopView("about") },
      { label: "Contact Us", onClick: () => setActiveTopView("contact") },
      { label: "Portal Guidelines", onClick: () => setActiveTopView("guidelines") },
      { label: "Helpdesk", onClick: () => setActiveTopView("helpdesk") },
      { label: "Site Map", onClick: () => setActiveTopView("sitemap") }
    ]
  };

  const transactionRows = selectedAsset?.transactions?.length
    ? selectedAsset.transactions
    : [
        {
          type: "created",
          timestamp: selectedAsset?.createdAt,
          txId: selectedAsset?.blockchainTxId,
          from: null,
          to: { name: getDisplayOwner(user, selectedAsset) }
        }
      ];

  function renderDashboardOverview() {
    return (
      <>
        <section className="property-overview-grid">
          <div className="property-card property-summary-card">
            <div className="property-summary-row">
              <span className="label">Property ID:</span>
              <strong>{selectedAsset.drcId}</strong>
            </div>
            <div className="property-summary-row">
              <span className="label">Location:</span>
              <strong>{selectedAsset.location || "Location not available"}</strong>
            </div>
            <div className="property-summary-row">
              <span className="label">Area:</span>
              <strong>{propertyStats.area}</strong>
            </div>
            <div className="property-summary-row property-summary-inline">
              <div>
                <span className="label">Plot Number:</span>
                <strong>{propertyStats.plotNumber}</strong>
              </div>
              <div>
                <span className="label">Khasara No:</span>
                <strong>{propertyStats.khasraNumber}</strong>
              </div>
            </div>
            <div className="property-verification-row">
              <div className={`property-verification-pill ${selectedAsset.blockchainTxId ? "verified" : ""}`}>
                <span className="checkmark">OK</span>
                <span>{selectedAsset.blockchainTxId ? "Verified on Blockchain" : "Pending Blockchain Sync"}</span>
              </div>
              <span className="property-status-text">{selectedAsset.status}</span>
            </div>
          </div>

          <div className="property-card property-map-card">
            <div className="property-card-title">Interactive Property Map</div>
            <div className="property-map-frame">
              {imageUrl ? (
                <img src={imageUrl} alt={`Property map for ${selectedAsset.drcId}`} />
              ) : mapEmbedUrl ? (
                <iframe title="Property location map" src={mapEmbedUrl} loading="lazy" />
              ) : (
                <div className="property-map-placeholder">Map preview unavailable</div>
              )}
              <div className="property-map-overlay">
                <strong>Plot No. {propertyStats.plotNumber}</strong>
                <span>Area: {propertyStats.area}</span>
              </div>
            </div>
          </div>
        </section>

        <section className="property-document-strip">
          <article className="property-mini-card">
            <h3>Khasara Details</h3>
            <div className="mini-line"><span>Khasara No:</span><strong>{propertyStats.khasraNumber}</strong></div>
            <div className="mini-line"><span>Area:</span><strong>{propertyStats.area}</strong></div>
          </article>

          <article className="property-mini-card">
            <h3>Katauni (Ownership)</h3>
            <div className="mini-line"><span>Owner:</span><strong>{propertyStats.owner}</strong></div>
            <div className="mini-line"><span>Holding:</span><strong>{propertyStats.katauniDetails}</strong></div>
          </article>

          <article className="property-mini-card">
            <h3>Dakhil Kharij</h3>
            <div className="mini-line"><span>Latest Mutation:</span><strong>{formatDate(propertyStats.mutationDate)}</strong></div>
            <div className="mini-line"><span>Type:</span><strong>{propertyStats.mutationType}</strong></div>
          </article>

          <article className="property-mini-card property-map-mini-card">
            <h3>Naksha (Map)</h3>
            <button type="button" onClick={() => window.open(imageUrl || mapEmbedUrl, "_blank", "noopener,noreferrer")}>
              View on Map
            </button>
          </article>
        </section>

        <section className="property-lower-grid">
          <div className="property-card property-history-card">
            <div className="property-card-title">Transaction History</div>
            <div className="property-table-wrap">
              <table className="property-history-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Transaction Type</th>
                    <th>Details</th>
                    <th>Verified on Blockchain</th>
                  </tr>
                </thead>
                <tbody>
                  {transactionRows.map((tx, index) => (
                    <tr key={`${tx.txId || tx.type}-${index}`}>
                      <td>{formatDate(tx.timestamp)}</td>
                      <td>{humanizeTransactionType(tx.type)}</td>
                      <td>
                        {tx.to?.name || tx.from?.name
                          ? `${tx.from?.name || "System"} -> ${tx.to?.name || propertyStats.owner}`
                          : selectedAsset.location}
                      </td>
                      <td>{tx.txId || selectedAsset.blockchainTxId ? "Verified" : "Pending"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="property-side-stack">
            <div className="property-card property-verified-card">
              <div className="property-card-title">Blockchain Verified Record</div>
              <div className="verified-line"><span>Owner:</span><strong>{propertyStats.owner}</strong></div>
              <div className="verified-line"><span>Khasara No:</span><strong>{propertyStats.khasraNumber}</strong></div>
              <div className="verified-line"><span>Mutation Type:</span><strong>{propertyStats.mutationType}</strong></div>
              <div className="verified-line"><span>Last Updated:</span><strong>{formatDate(selectedAsset.updatedAt)}</strong></div>
              <div className="verified-line hash-line">
                <span>TXN Hash:</span>
                <strong>{truncateHash(selectedAsset.blockchainTxId)}</strong>
              </div>
            </div>

            <div className="property-card property-documents-card">
              <div className="property-card-title">Documents</div>
              <div className="verified-line"><span>Document Hash:</span><strong>{truncateHash(selectedAsset.documentHash)}</strong></div>
              <div className="verified-line"><span>Image Hash:</span><strong>{truncateHash(selectedAsset.imageHash)}</strong></div>
              <div className="property-document-actions">
                <button type="button" disabled={!documentUrl} onClick={() => window.open(documentUrl, "_blank", "noopener,noreferrer")}>
                  Open Record
                </button>
                <button type="button" disabled={!imageUrl} onClick={() => window.open(imageUrl, "_blank", "noopener,noreferrer")}>
                  Open Map
                </button>
              </div>
            </div>
          </div>
        </section>

        <div className="property-blockchain-footer">
          <span className="footer-badge">LR</span>
          <span>All records verified on blockchain</span>
        </div>
      </>
    );
  }

  function renderPropertiesSection() {
    return (
      <section className="property-dashboard-gallery">
        <div className="property-gallery-grid">
          {assets.map((asset) => {
            const details = getPropertyStats(asset, parseAddressFields(asset.address), user);
            const assetMapUrl = getMapEmbedUrl(asset, parseAddressFields(asset.address));
            const assetImageUrl = assetImageUrls[asset.drcId] || "";

            return (
              <article
                key={asset.drcId}
                className={`property-card property-map-asset-card ${asset.drcId === selectedAsset?.drcId ? "selected" : ""}`}
              >
                <div className="property-map-asset-preview">
                  {assetImageUrl ? (
                    <img src={assetImageUrl} alt={`Map preview for ${asset.drcId}`} />
                  ) : assetMapUrl ? (
                    <iframe title={`Map preview for ${asset.drcId}`} src={assetMapUrl} loading="lazy" />
                  ) : (
                    <div className="property-map-placeholder">Map preview unavailable</div>
                  )}
                </div>
                <div className="property-map-asset-body">
                  <div>
                    <h3>{asset.drcId}</h3>
                    <p>{asset.location || `${asset.city}, ${asset.state}`}</p>
                  </div>
                  <div className="verified-line"><span>Area:</span><strong>{details.area}</strong></div>
                  <div className="verified-line"><span>Owner:</span><strong>{details.owner}</strong></div>
                  <div className="verified-line"><span>Status:</span><strong>{asset.status}</strong></div>
                  <div className="verified-line"><span>Blockchain Tx:</span><strong>{truncateHash(asset.blockchainTxId)}</strong></div>
                  <button type="button" onClick={() => setSelectedAssetId(asset.drcId)}>
                    Open Property
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  function renderHistorySection() {
    return (
      <section className="property-card property-history-card property-history-full">
        <div className="property-card-title">Property Transaction History</div>
        <div className="property-table-wrap">
          <table className="property-history-table">
            <thead>
              <tr>
                <th>Property</th>
                <th>Date</th>
                <th>Transaction Type</th>
                <th>Participants</th>
                <th>Blockchain Tx</th>
              </tr>
            </thead>
            <tbody>
              {assets.flatMap((asset) => {
                const rows = asset.transactions?.length
                  ? asset.transactions
                  : [{ type: "created", timestamp: asset.createdAt, txId: asset.blockchainTxId, from: null, to: asset.currentOwner }];

                return rows.map((tx, index) => (
                  <tr key={`${asset.drcId}-${tx.txId || tx.type}-${index}`}>
                    <td>{asset.drcId}</td>
                    <td>{formatDate(tx.timestamp)}</td>
                    <td>{humanizeTransactionType(tx.type)}</td>
                    <td>{`${tx.from?.name || "System"} -> ${tx.to?.name || asset.currentOwner?.name || "Owner"}`}</td>
                    <td>{truncateHash(tx.txId || asset.blockchainTxId)}</td>
                  </tr>
                ));
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  function renderDocumentsSection() {
    return (
      <section className="property-collection-grid">
        <article className="property-card property-documents-card">
          <div className="property-card-title">Active Property Documents</div>
          <div className="verified-line"><span>Property:</span><strong>{selectedAsset.drcId}</strong></div>
          <div className="verified-line"><span>Record Hash:</span><strong>{truncateHash(selectedAsset.documentHash)}</strong></div>
          <div className="verified-line"><span>Map Hash:</span><strong>{truncateHash(selectedAsset.imageHash)}</strong></div>
          <div className="verified-line"><span>Certificate Hash:</span><strong>{truncateHash(selectedAsset.transferCertificate?.ipfsHash)}</strong></div>
          <div className="property-document-actions">
            <button type="button" disabled={!documentUrl} onClick={() => window.open(documentUrl, "_blank", "noopener,noreferrer")}>
              Open Record
            </button>
            <button type="button" disabled={!imageUrl} onClick={() => window.open(imageUrl, "_blank", "noopener,noreferrer")}>
              Open Map
            </button>
          </div>
        </article>

        <article className="property-card property-documents-card">
          <div className="property-card-title">Blockchain Verification</div>
          <div className="verified-line"><span>Approval Status:</span><strong>{selectedAsset.status}</strong></div>
          <div className="verified-line"><span>Last Updated:</span><strong>{formatDate(selectedAsset.updatedAt)}</strong></div>
          <div className="verified-line"><span>Transfer Certificate:</span><strong>{selectedAsset.transferCertificate?.status || "Not generated"}</strong></div>
          <div className="verified-line"><span>Blockchain Tx:</span><strong>{truncateHash(selectedAsset.blockchainTxId)}</strong></div>
        </article>
      </section>
    );
  }

  function renderSupportSection() {
    return (
      <section className="property-collection-grid">
        <article className="property-card property-documents-card">
          <div className="property-card-title">Need Help With This Record?</div>
          <div className="verified-line"><span>Property ID:</span><strong>{selectedAsset.drcId}</strong></div>
          <div className="verified-line"><span>Owner:</span><strong>{propertyStats.owner}</strong></div>
          <div className="verified-line"><span>Blockchain Tx:</span><strong>{truncateHash(selectedAsset.blockchainTxId)}</strong></div>
          <div className="verified-line"><span>Support Type:</span><strong>Blockchain record verification</strong></div>
        </article>

        <article className="property-card property-documents-card">
          <div className="property-card-title">Support Channels</div>
          <div className="verified-line"><span>Email:</span><strong>helpdesk@landrecords.gov.in</strong></div>
          <div className="verified-line"><span>Phone:</span><strong>1800-000-2026</strong></div>
          <div className="verified-line"><span>Recommended Reference:</span><strong>{selectedAsset.drcId}</strong></div>
          <div className="verified-line"><span>Record Hash:</span><strong>{truncateHash(selectedAsset.documentHash)}</strong></div>
        </article>
      </section>
    );
  }

  function renderActiveSection() {
    switch (activeSection) {
      case "properties":
        return renderPropertiesSection();
      case "history":
        return renderHistorySection();
      case "documents":
        return renderDocumentsSection();
      case "support":
        return renderSupportSection();
      default:
        return renderDashboardOverview();
    }
  }

  function renderTopLevelContent() {
    if (activeTopView === "about") return <AboutUs />;
    if (activeTopView === "contact") return <ContactUs />;
    if (activeTopView === "guidelines") return <PortalGuidelines />;
    if (activeTopView === "helpdesk") return <Helpdesk />;
    if (activeTopView === "sitemap") return <SiteMap />;

    return (
      <div className="property-dashboard-layout">
        <aside className="property-sidebar">
          {DASHBOARD_SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              className={`property-nav-item ${activeSection === section.id ? "active" : ""}`}
              onClick={() => setActiveSection(section.id)}
            >
              <SidebarIcon kind={section.icon} />
              <span>{section.label}</span>
            </button>
          ))}
        </aside>

        <main className="property-main">
          <div className="property-page-heading">
            <div>
              <h1>{sectionMeta.title}</h1>
              <p>{sectionMeta.description}</p>
            </div>

            <div className="property-selector">
              <label htmlFor="assetSelector">Property</label>
              <select
                id="assetSelector"
                value={selectedAsset?.drcId || ""}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                disabled={loading || assets.length === 0}
              >
                {assets.length === 0 ? <option value="">No properties available</option> : null}
                {assets.map((asset) => (
                  <option key={asset.drcId} value={asset.drcId}>
                    {asset.drcId} • {asset.city || asset.state || "Property"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error ? <div className="property-status-card error">{error}</div> : null}
          {loading ? <div className="property-status-card">Loading blockchain-backed property data...</div> : null}
          {!loading && !error && !selectedAsset ? (
            <div className="property-status-card">
              No blockchain-linked properties were found for this account yet.
            </div>
          ) : null}

          {!loading && selectedAsset ? renderActiveSection() : null}
        </main>
      </div>
    );
  }

  return (
    <PageShell className="property-dashboard-page" footer={footer}>
      <div className="property-dashboard-shell">
      <header className="property-topbar">
        <div className="property-brand">
          <div className="property-brand-logo">LR</div>
          <div className="property-brand-text">Land Records Dashboard</div>
        </div>

        <nav className="property-topnav">
          <button
            type="button"
            className={activeTopView === "overview" ? "active" : ""}
            onClick={() => setActiveTopView("overview")}
          >
            Overview
          </button>
          <button
            type="button"
            className={activeTopView === "about" ? "active" : ""}
            onClick={() => setActiveTopView("about")}
          >
            About Us
          </button>
        </nav>

        <div className="property-userbar">
          <span className="property-user-copy">Welcome, {user?.name || user?.email || "Citizen"}</span>
          <div className="property-avatar">{(user?.name || user?.email || "U").slice(0, 1).toUpperCase()}</div>
          <button type="button" className="property-logout" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>
        {renderTopLevelContent()}
      </div>
    </PageShell>
  );
}
