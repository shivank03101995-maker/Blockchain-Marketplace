import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import DashboardHeader from '../components/DashboardHeader';
import './RegistrarDashboard.css';

const RegistrarDashboard = () => {
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState('Dashboard');
  const [stats, setStats] = useState({
    totalDRCs: 0,
    totalTransactions: 0,
    totalIPFSDocs: 0,
  });
  const [auditTrail, setAuditTrail] = useState([]);
  const [ipfsDocuments, setIpfsDocuments] = useState([]);
  const [reports, setReports] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  useEffect(() => {
    // Update notifications when stats change
    if (stats.totalDRCs > 0) {
      const mockNotifications = [
        {
          id: 1,
          type: 'audit',
          message: `${stats.totalDRCs} DRCs available for audit`,
          timestamp: new Date(),
          read: false,
        },
      ];
      setNotifications(mockNotifications);
    }
  }, [stats]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      await Promise.all([
        fetchStats(),
        fetchAuditTrail(),
        fetchIPFSDocuments(),
      ]);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await api.getRegistrarStats();
      if (response.success) {
        setStats(response.data);
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchAuditTrail = async () => {
    try {
      const response = await api.getRegistrarAuditTrail();
      if (response.success) {
        setAuditTrail(response.data.auditTrail || []);
      }
    } catch (error) {
      console.error('Error fetching audit trail:', error);
    }
  };

  const fetchIPFSDocuments = async () => {
    try {
      const response = await api.getIPFSDocuments();
      if (response.success) {
        setIpfsDocuments(response.data.documents || []);
      }
    } catch (error) {
      console.error('Error fetching IPFS documents:', error);
    }
  };

  const fetchReports = async () => {
    try {
      const response = await api.getRegistrarReports();
      if (response.success) {
        setReports(response.data);
      }
    } catch (error) {
      console.error('Error fetching reports:', error);
    }
  };

  const handleViewIPFS = (cid) => {
    // Open IPFS gateway URL (using local gateway on port 8081)
    const IPFS_GATEWAY_URL = import.meta.env.VITE_IPFS_GATEWAY_URL || 'http://localhost:8081';
    const ipfsUrl = `${IPFS_GATEWAY_URL}/ipfs/${cid}`;
    window.open(ipfsUrl, '_blank');
  };

  const handleVerifyHash = (cid) => {
    alert(`Document Hash: ${cid}\n\nThis hash is stored on the blockchain and can be verified.`);
  };

  const renderContent = () => {
    if (loading) {
      return <div className="loading-container">Loading...</div>;
    }

    switch (activeSection) {
      case 'Dashboard':
        return (
          <div className="registrar-dashboard-content">
            <div className="registrar-overview">
              <div className="registrar-graphic">
                <div className="registrar-icon">👤</div>
                <div className="registrar-screen">
                  <div className="screen-number">{stats.totalDRCs}</div>
                </div>
              </div>
              <div className="registrar-features">
                <h3>Registrar (Read-Only)</h3>
                <ul>
                  <li>✓ Read-only oversight</li>
                  <li>✓ Verify legality & compliance</li>
                  <li>✓ Audit Blockchain & IPFS records</li>
                  <li>✓ Generate regulatory reports</li>
                </ul>
              </div>
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon">📊</div>
                <div className="stat-info">
                  <div className="stat-label">Total DRCs</div>
                  <div className="stat-value">{stats.totalDRCs}</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">🔄</div>
                <div className="stat-info">
                  <div className="stat-label">Total Transactions</div>
                  <div className="stat-value">{stats.totalTransactions}</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">📁</div>
                <div className="stat-info">
                  <div className="stat-label">IPFS Documents</div>
                  <div className="stat-value">{stats.totalIPFSDocs}</div>
                </div>
              </div>
            </div>
          </div>
        );

      case 'Blockchain Audit Trail':
        return (
          <div className="registrar-section-content">
            <div className="section-header">
              <h2>Blockchain Audit Trail</h2>
              <div className="blockchain-badge">
                <span>⛓️</span>
                <span>Blockchain (Hyperledger Fabric)</span>
              </div>
            </div>
            <table className="audit-table">
              <thead>
                <tr>
                  <th>Block #</th>
                  <th>Timestamp</th>
                  <th>Issued DRC Transaction Hash</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {auditTrail.length > 0 ? (
                  auditTrail.map((trail, index) => (
                    <tr key={index}>
                      <td>{trail.blockNumber}</td>
                      <td>
                        <div>{trail.timestampDate}</div>
                        <div className="timestamp-time">{trail.timestampTime}</div>
                      </td>
                      <td>
                        <code className="hash-code">{trail.issuedDRCTransactionHash}</code>
                      </td>
                      <td>
                        <span className="action-badge">{trail.action}</span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="4" className="no-data">No audit trail records found</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );

      case 'IPFS Documents':
        return (
          <div className="registrar-section-content">
            <h2>IPFS Document Viewer (Read-Only)</h2>
            
            {selectedDocument ? (
              <div className="ipfs-viewer">
                <div className="viewer-screen">
                  <div className="document-icon">📄</div>
                  <div className="document-hash">{selectedDocument.cid}</div>
                </div>
                <div className="viewer-actions">
                  <button
                    className="btn-view-ipfs"
                    onClick={() => handleViewIPFS(selectedDocument.cid)}
                  >
                    View via IPFS
                  </button>
                  <button
                    className="btn-verify"
                    onClick={() => handleVerifyHash(selectedDocument.cid)}
                  >
                    Verify Document Hash
                  </button>
                </div>
              </div>
            ) : (
              <div className="ipfs-placeholder">
                <p>Select a document to view</p>
              </div>
            )}

            <div className="cids-section">
              <h3>CIDs Document Hashes</h3>
              <div className="documents-list">
                {ipfsDocuments.map((doc, index) => (
                  <div key={index} className="document-item">
                    <input
                      type="checkbox"
                      checked={selectedDocument?.cid === doc.cid}
                      onChange={() => setSelectedDocument(doc)}
                    />
                    <div className="document-info">
                      <div className="document-name">{doc.documentType}</div>
                      <div className="document-details">
                        DRC ID: {doc.drcId} | Zone: {doc.zone} | Area: {doc.area} sqm
                      </div>
                    </div>
                    <button
                      className="btn-view-ipfs-small"
                      onClick={() => handleViewIPFS(doc.cid)}
                    >
                      View via IPFS
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'Reports':
        return (
          <div className="registrar-section-content">
            <h2>Reports</h2>
            <div className="reports-section">
              <button className="btn-generate-report" onClick={fetchReports}>
                Generate Report
              </button>
              {reports && (
                <div className="reports-data">
                  <h3>Status Counts</h3>
                  <table className="reports-table">
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.statusCounts?.map((item, index) => (
                        <tr key={index}>
                          <td>{item._id}</td>
                          <td>{item.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );

      default:
        return <div>Section not implemented yet</div>;
    }
  };

  const handleNotificationsClick = () => {
    setNotificationsOpen(!notificationsOpen);
  };

  const handleSettingsClick = () => {
    alert('Settings feature coming soon!');
  };

  return (
    <div className="registrar-dashboard">
      <DashboardHeader
        title="Registrar / Audit Authority"
        onNotificationsClick={handleNotificationsClick}
        onSettingsClick={handleSettingsClick}
      />
      {notificationsOpen && (
        <div className="notifications-panel">
          <div className="notifications-header">
            <h3>Notifications</h3>
            <button onClick={() => setNotificationsOpen(false)}>×</button>
          </div>
          <div className="notifications-list">
            {notifications.length > 0 ? (
              notifications.map((notif) => (
                <div key={notif.id} className="notification-item">
                  <div className="notification-content">
                    <div className="notification-message">{notif.message}</div>
                    <div className="notification-time">
                      {new Date(notif.timestamp).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="no-notifications">No new notifications</div>
            )}
          </div>
        </div>
      )}

      <div className="registrar-layout">
        <div className="registrar-sidebar">
          <nav className="sidebar-nav">
            <button
              className={activeSection === 'Dashboard' ? 'active' : ''}
              onClick={() => setActiveSection('Dashboard')}
            >
              Dashboard
            </button>
            <button
              className={activeSection === 'Blockchain Audit Trail' ? 'active' : ''}
              onClick={() => setActiveSection('Blockchain Audit Trail')}
            >
              Blockchain Audit Trail
            </button>
            <button
              className={activeSection === 'IPFS Documents' ? 'active' : ''}
              onClick={() => setActiveSection('IPFS Documents')}
            >
              IPFS Documents
            </button>
            <button
              className={activeSection === 'Reports' ? 'active' : ''}
              onClick={() => setActiveSection('Reports')}
            >
              Reports
            </button>
          </nav>
        </div>

        <div className="registrar-main-content">
          {renderContent()}
        </div>
      </div>
    </div>
  );
};

export default RegistrarDashboard;

