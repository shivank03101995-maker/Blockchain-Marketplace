 import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import DashboardHeader from '../components/DashboardHeader';
import { getIPFSUrl } from '../config/ipfs';
import './AuthorityDashboard.css';

// Helper to ensure document URL always uses port 8081 (IPFS gateway), not 8080 (explorer)
const getDocumentUrl = (documentHash) => {
  if (!documentHash) return null;
  const url = getIPFSUrl(documentHash);
  if (!url) return null;
  // Force port 8081 - replace any 8080 with 8081
  if (url.includes(':8080')) {
    return url.replace(':8080', ':8081');
  }
  // If no port specified or wrong port, ensure it's 8081
  if (!url.includes(':8081')) {
    const urlObj = new URL(url);
    return `http://localhost:8081/ipfs/${documentHash}`;
  }
  return url;
};

const AuthorityDashboard = () => {
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState('Dashboard');
  const [stats, setStats] = useState({
    pendingRequests: 0,
    approvedToday: 0,
    pending: 0,
    rejectedRequests: 0,
    drcsIssuedTotal: 0,
    drcsIssuedMonthly: 0,
  });
  const [pendingRequests, setPendingRequests] = useState([]);
  const [approvedRequests, setApprovedRequests] = useState([]);
  const [rejectedRequests, setRejectedRequests] = useState([]);
  const [issuanceLog, setIssuanceLog] = useState([]);
  const [auditTrail, setAuditTrail] = useState([]);
  const [listedDRCs, setListedDRCs] = useState([]);
  const [pendingKyc, setPendingKyc] = useState([]);
  const [selectedKycDocByUser, setSelectedKycDocByUser] = useState({});
  const [loading, setLoading] = useState(true);
  const [selectedDRC, setSelectedDRC] = useState(null);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  useEffect(() => {
    // Update notifications when stats change
    if (stats.pendingRequests > 0) {
      const mockNotifications = [
        {
          id: 1,
          type: 'pending',
          message: `${stats.pendingRequests} pending requests awaiting approval`,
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
      const tasks = [
        fetchStats(),
        fetchPendingRequests(),
        fetchApprovedRequests(),
        fetchRejectedRequests(),
        fetchIssuanceLog(),
        fetchAuditTrail(),
        // fetchPendingKyc(), // temporarily disabled while Pending KYC UI is hidden
      ];
      // Only L1 should fetch listing reflections
      if (user?.level === 'L1') {
        tasks.push(fetchListedDRCs());
      }
      await Promise.all(tasks);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await api.getAuthorityStats();
      if (response.success) {
        setStats(response.data);
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchPendingRequests = async () => {
    try {
      const response = await api.getPendingRequests();
      if (response.success) {
        setPendingRequests(response.data.requests || []);
      }
    } catch (error) {
      console.error('Error fetching pending requests:', error);
    }
  };

  const fetchPendingKyc = async () => {
    try {
      const response = await api.getPendingKyc();
      if (response.success) {
        setPendingKyc(response.data.pending || []);
      }
    } catch (error) {
      console.error('Error fetching pending KYC:', error);
    }
  };

  const handleKycApprove = async (userId) => {
    try {
      const response = await api.approveKyc(userId);
      if (response.success) {
        await fetchPendingKyc();
        await fetchStats();
      } else {
        alert(response.message || 'Failed to approve KYC');
      }
    } catch (error) {
      alert(error.response?.data?.message || error.message || 'Failed to approve KYC');
    }
  };

  const handleKycReject = async (userId) => {
    const reason = window.prompt('Rejection reason (optional):');
    if (reason === null) return; // user cancelled
    try {
      const response = await api.rejectKyc(userId, reason || 'Rejected by authority');
      if (response.success) {
        await fetchPendingKyc();
        await fetchStats();
      } else {
        alert(response.message || 'Failed to reject KYC');
      }
    } catch (error) {
      alert(error.response?.data?.message || error.message || 'Failed to reject KYC');
    }
  };

  const fetchApprovedRequests = async () => {
    try {
      const response = await api.getApprovedRequests();
      if (response.success) {
        setApprovedRequests(response.data.requests || []);
      }
    } catch (error) {
      console.error('Error fetching approved requests:', error);
    }
  };

  const fetchRejectedRequests = async () => {
    try {
      const response = await api.getRejectedRequests();
      if (response.success) {
        setRejectedRequests(response.data.requests || []);
      }
    } catch (error) {
      console.error('Error fetching rejected requests:', error);
    }
  };

  const fetchIssuanceLog = async () => {
    try {
      const response = await api.getDRCIssuanceLog();
      if (response.success) {
        setIssuanceLog(response.data.log || []);
      }
    } catch (error) {
      console.error('Error fetching issuance log:', error);
    }
  };

  const fetchAuditTrail = async () => {
    try {
      const response = await api.getAuthorityAuditTrail();
      if (response.success) {
        setAuditTrail(response.data.auditTrail || []);
      }
    } catch (error) {
      console.error('Error fetching audit trail:', error);
    }
  };

  const fetchListedDRCs = async () => {
    try {
      const response = await api.getListedDRCs();
      if (response?.success) {
        setListedDRCs(response.data.listed || []);
      }
    } catch (error) {
      // Do not break dashboard if endpoint is unavailable (backward compatible)
      console.error('Error fetching listed DRCs:', error);
    }
  };

  const getDocumentMarkdown = (row) => {
    if (!row) return 'Document not available.';
    if (row.document && typeof row.document.markdown === 'string' && row.document.markdown.trim()) {
      return row.document.markdown;
    }

    // Fallback: synthesize a simple document from row fields so something useful is always shown
    const drcId = row.drcId || row.requestId || 'N/A';
    const requestType = row.requestType || 'issuance';
    const citizenName = row.citizenName || 'Unknown';
    const buyerName = row.buyerName || 'N/A';
    const landParcelId = row.landParcelId || drcId;
    const area = row.area ?? 'N/A';
    const submittedDate = row.submittedDate || row.listedDate || 'N/A';
    const purchaseRequestId = row.purchaseRequestId || 'N/A';

    const lines = [];
    lines.push(`# DRC ${requestType === 'purchase' ? 'Purchase' : requestType === 'listing' ? 'Listing' : 'Issuance'} Document`);
    lines.push('');
    lines.push(`## Identification`);
    lines.push(`- **DRC ID**: ${drcId}`);
    lines.push(`- **Land Parcel ID**: ${landParcelId}`);
    lines.push(`- **Request Type**: ${requestType}`);
    lines.push(`- **Submitted / Listed Date**: ${submittedDate}`);
    if (requestType === 'purchase') {
      lines.push(`- **Purchase Request ID**: ${purchaseRequestId}`);
    }
    lines.push('');
    lines.push(`## Parties`);
    lines.push(`- **Citizen / Owner**: ${citizenName}`);
    if (requestType === 'purchase') {
      lines.push(`- **Buyer**: ${buyerName}`);
    }
    lines.push('');
    lines.push(`## Land Details`);
    lines.push(`- **Area (sqm)**: ${area}`);
    lines.push('');
    lines.push(`(Additional details may be available in the main DRC record.)`);
    return lines.join('\n');
  };

  const handleViewDocument = (row) => {
    setSelectedDoc(row);
    setDocModalOpen(true);
  };

  const handleApprove = async (drcId) => {
    try {
      const ok = window.confirm(`Approve DRC ${drcId}?`);
      if (!ok) return;
      await handleApproveSubmit(drcId);
    } catch (error) {
      console.error('Error approving DRC:', error);
      alert('Error approving DRC: ' + (error.message || 'Unknown error'));
    }
  };

  const handleApproveSubmit = async (drcIdParam = null) => {
    const targetDrc = drcIdParam || selectedDRC;
    if (!targetDrc) return;

    try {
      let response;
      
      // Check if this is a purchase approval request
      const drc = pendingRequests.find(req => req.drcId === targetDrc);
      if (drc && drc.requestType === 'purchase') {
        // This is a purchase approval request - requires L2 authority
        console.log('Processing purchase approval request for DRC:', targetDrc);
        console.log('User level:', user?.level);
        if (user?.level !== 'L2') {
          alert('Error: Only L2 authority can approve purchase requests. Your level: ' + (user?.level || 'unknown'));
          return;
        }
        try {
          response = await api.approvePurchase(targetDrc);
        } catch (purchaseError) {
          // If purchase approval fails and error suggests it's an issuance request, try issuance approval instead
          if (purchaseError.message && purchaseError.message.includes('issuance request')) {
            console.log('Purchase approval failed, trying issuance approval instead');
            if (user.level === 'L1') {
              response = await api.approveDRCL1(targetDrc);
            } else if (user.level === 'L2') {
              response = await api.approveDRCL2(targetDrc);
            } else {
              throw purchaseError; // Re-throw if level is wrong
            }
          } else {
            throw purchaseError; // Re-throw other errors
          }
        }
      } else {
        // For DRCs created on marketplace-channel, use marketplace-chaincode approval (L1/L2)
        // Only use approval-chaincode if DRC was specifically issued on approval-channel
        // Most DRCs are created on marketplace-channel, so check marketplace first
        if (user.level === 'L1') {
          // Try marketplace-chaincode first (most common case)
          try {
            response = await api.approveDRCL1(targetDrc);
          } catch (marketplaceError) {
            // If marketplace fails, try approval-chaincode as fallback
            console.log('Marketplace approval failed, trying approval-chaincode:', marketplaceError);
            try {
              const approvalDRC = await api.getApprovalDRC(targetDrc);
              if (approvalDRC?.success && approvalDRC.data?.drc) {
                response = await api.approveDRC(targetDrc);
              } else {
                throw new Error('DRC not found on approval-channel either');
              }
            } catch (approvalError) {
              throw marketplaceError; // Throw original error
            }
          }
        } else if (user.level === 'L2') {
          // Try marketplace-chaincode first (most common case)
          try {
            response = await api.approveDRCL2(targetDrc);
          } catch (marketplaceError) {
            // If marketplace fails, try approval-chaincode as fallback
            console.log('Marketplace approval failed, trying approval-chaincode:', marketplaceError);
            try {
              const approvalDRC = await api.getApprovalDRC(targetDrc);
              if (approvalDRC?.success && approvalDRC.data?.drc) {
                response = await api.approveDRC(targetDrc);
              } else {
                throw new Error('DRC not found on approval-channel either');
              }
            } catch (approvalError) {
              throw marketplaceError; // Throw original error
            }
          }
        } else {
          throw new Error('Invalid authority level');
        }
      }

      if (response?.success) {
        alert(response.message || 'DRC approved successfully!');
        setApproveModalOpen(false);
        setSelectedDRC(null);
        fetchDashboardData();
      } else {
        alert('Error: ' + (response?.message || 'Approval failed'));
      }
    } catch (error) {
      console.error('Error approving DRC:', error);
      const errorMessage = error.response?.data?.message || error.message || 'Unknown error';
      alert('Error approving DRC: ' + errorMessage);
    }
  };

  const handleReject = async (drcId) => {
    const reason = prompt('Enter rejection reason:');
    if (!reason) return;

    try {
      let response;
      
      // Check if this is a purchase rejection request
      const drc = pendingRequests.find(req => req.drcId === drcId);
      if (drc && drc.requestType === 'purchase') {
        // This is a purchase rejection request
        response = await api.rejectPurchase(drcId, reason);
      } else {
        // Try approval-chaincode rejection first
        try {
          const approvalDRC = await api.getApprovalDRC(drcId);
          if (approvalDRC?.success && approvalDRC.data?.drc) {
            // DRC exists on approval-channel, use approval-chaincode
            response = await api.rejectDRC(drcId, reason);
          } else {
            throw new Error('DRC not found on approval-channel');
          }
        } catch (approvalError) {
          // Fall back to existing rejection endpoint (if exists)
          response = await api.rejectDRC(drcId, reason);
        }
      }
      
      if (response?.success) {
        alert('DRC rejected successfully!');
        fetchDashboardData();
      }
    } catch (error) {
      console.error('Error rejecting DRC:', error);
      alert('Error rejecting DRC: ' + (error.message || 'Unknown error'));
    }
  };

  const renderContent = () => {
    if (loading) {
      return <div className="loading-container">Loading...</div>;
    }

    switch (activeSection) {
      case 'Dashboard':
        return (
          <div className="authority-dashboard-content">
            <div className="stats-bar">
              <div className="stat-badge red">
                <span className="stat-label">Pending Requests</span>
                <span className="stat-value">{stats.pendingRequests}</span>
              </div>
              <div className="stat-badge green">
                <span className="stat-label">Approved Today</span>
                <span className="stat-value">{stats.approvedToday}</span>
              </div>
              <div className="stat-badge grey">
                <span className="stat-label">Pending</span>
                <span className="stat-value">{stats.pending}</span>
              </div>
              <div className="stat-badge blue">
                <span className="stat-label">Rejected Requests</span>
                <span className="stat-value">{stats.rejectedRequests}</span>
              </div>
              <div className="stat-badge blue">
                <span className="stat-label">DRCs Issued (Total)</span>
                <span className="stat-value">{stats.drcsIssuedTotal}</span>
              </div>
              <div className="stat-badge blue">
                <span className="stat-label">Monthly</span>
                <span className="stat-value">{stats.drcsIssuedMonthly}</span>
              </div>
            </div>

            <div className="pending-requests-section">
              <h2>Pending Land Surrender Requests</h2>
              <table className="requests-table">
                <thead>
                  <tr>
                    <th>Request ID</th>
                    <th>Citizen Name</th>
                    <th>Land Parcel ID</th>
                    <th>Area (sqm)</th>
                    <th>Submitted Date</th>
                    <th>Document</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingRequests.length > 0 ? (
                    pendingRequests.map((req, index) => (
                      <tr key={index}>
                        <td>{req.requestId}</td>
                        <td>
                          <span className={`status-badge ${req.requestType === 'purchase' ? 'purchase' : 'issuance'}`}>
                            {req.requestType === 'purchase' ? 'Purchase' : 'Issuance'}
                          </span>{' '}
                          {req.citizenName}
                        </td>
                        <td>{req.landParcelId}</td>
                        <td>{req.area}</td>
                        <td>{req.submittedDate}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <button className="btn-view" onClick={() => handleViewDocument(req)}>
                              View Details
                            </button>
                            {req.drcDetails?.documentHash && getDocumentUrl(req.drcDetails.documentHash) && (
                              <a
                                href={getDocumentUrl(req.drcDetails.documentHash)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-view"
                                style={{
                                  textDecoration: 'none',
                                  display: 'inline-block',
                                  backgroundColor: '#10b981',
                                  color: 'white',
                                  padding: '6px 12px',
                                  borderRadius: '4px',
                                  fontSize: '12px',
                                  fontWeight: '500',
                                  cursor: 'pointer',
                                }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                📎 View Document
                              </a>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="action-buttons">
                            <button
                              className="btn-approve"
                              onClick={() => handleApprove(req.drcId)}
                            >
                              ✓
                            </button>
                            <button
                              className="btn-reject"
                              onClick={() => handleReject(req.drcId)}
                            >
                              ✗
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="8" className="no-data">No pending requests</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {selectedDRC && approveModalOpen && (
              <div className="approve-modal-overlay" onClick={() => setApproveModalOpen(false)}>
                <div className="approve-modal" onClick={(e) => e.stopPropagation()}>
                  <h3>Approve DRC</h3>
                  <p>DRC ID: {selectedDRC}</p>
                  <div className="approve-flow">
                    <div className="flow-step">
                      <div className="flow-icon">📄</div>
                      <p>Document</p>
                    </div>
                    <div className="flow-arrow">→</div>
                    <div className="flow-step">
                      <div className="flow-icon">💻</div>
                      <p>System</p>
                    </div>
                    <div className="flow-arrow">→</div>
                    <div className="flow-step">
                      <div className="flow-icon">⛓️</div>
                      <p>Blockchain</p>
                    </div>
                  </div>
                  <div className="modal-actions">
                    <button className="btn-primary" onClick={handleApproveSubmit}>
                      Approve
                    </button>
                    <button className="btn-secondary" onClick={() => setApproveModalOpen(false)}>
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );

      case 'Pending Requests':
        return (
          <div className="authority-section-content">
            <h2>Pending Requests ({pendingRequests.length})</h2>
            <table className="requests-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Citizen Name</th>
                  <th>Land Parcel ID</th>
                  <th>Area (sqm)</th>
                  <th>Submitted Date</th>
                  <th>Document</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingRequests.map((req, index) => (
                  <tr key={index}>
                    <td>{req.requestId}</td>
                    <td>
                      <span className={`status-badge ${req.requestType === 'purchase' ? 'purchase' : 'issuance'}`}>
                        {req.requestType === 'purchase' ? 'Purchase' : 'Issuance'}
                      </span>{' '}
                      {req.citizenName}
                    </td>
                    <td>{req.landParcelId}</td>
                    <td>{req.area}</td>
                    <td>{req.submittedDate}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button className="btn-view" onClick={() => handleViewDocument(req)}>
                          View Details
                        </button>
                        {req.drcDetails?.documentHash && getDocumentUrl(req.drcDetails.documentHash) && (
                          <a
                            href={getDocumentUrl(req.drcDetails.documentHash)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-view"
                            style={{
                              textDecoration: 'none',
                              display: 'inline-block',
                              backgroundColor: '#10b981',
                              color: 'white',
                              padding: '6px 12px',
                              borderRadius: '4px',
                              fontSize: '12px',
                              fontWeight: '500',
                              cursor: 'pointer',
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            📎 View Document
                          </a>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button className="btn-approve" onClick={() => handleApprove(req.drcId)}>
                          Approve
                        </button>
                        <button className="btn-reject" onClick={() => handleReject(req.drcId)}>
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'Pending KYC':
        // KYC pending review UI is temporarily disabled
        return (
          <div className="authority-section-content">
            <h2>Pending KYC</h2>
            <p className="section-description">
              KYC approval management is temporarily disabled in this environment.
            </p>
          </div>
        );

      case 'Listed DRCs':
        return (
          <div className="authority-section-content">
            <h2>Listed DRCs (Reflected to L1) ({listedDRCs.length})</h2>
            <table className="requests-table">
              <thead>
                <tr>
                  <th>DRC ID</th>
                  <th>Citizen Name</th>
                  <th>Area</th>
                  <th>Listing Type</th>
                  <th>Listed Price</th>
                  <th>Listed Date</th>
                  <th>Document</th>
                </tr>
              </thead>
              <tbody>
                {listedDRCs.length > 0 ? (
                  listedDRCs.map((row, index) => (
                    <tr key={index}>
                      <td>{row.drcId}</td>
                      <td>{row.citizenName}</td>
                      <td>{row.area}</td>
                      <td>{row.listingType}</td>
                      <td>{row.listedPrice ?? 'N/A'}</td>
                      <td>{row.listedDate}</td>
                      <td>
                        <button className="btn-view" onClick={() => handleViewDocument(row)}>
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="no-data">No listed DRCs</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );

      case 'Approved Requests':
        return (
          <div className="authority-section-content">
            <h2>Approved Requests ({approvedRequests.length})</h2>
            <table className="requests-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Citizen Name</th>
                  <th>Land Parcel ID</th>
                  <th>Area (sqm)</th>
                  <th>Approved Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {approvedRequests.map((req, index) => (
                  <tr key={index}>
                    <td>{req.requestId}</td>
                    <td>{req.citizenName}</td>
                    <td>{req.landParcelId}</td>
                    <td>{req.area}</td>
                    <td>{req.approvedDate}</td>
                    <td>
                      <span className={`status-badge ${req.status}`}>
                        {req.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'Rejected / Sent Back':
        return (
          <div className="authority-section-content">
            <h2>Rejected / Sent Back Requests ({rejectedRequests.length})</h2>
            <table className="requests-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Citizen Name</th>
                  <th>Land Parcel ID</th>
                  <th>Area (sqm)</th>
                  <th>Rejected Date</th>
                </tr>
              </thead>
              <tbody>
                {rejectedRequests.map((req, index) => (
                  <tr key={index}>
                    <td>{req.requestId}</td>
                    <td>{req.citizenName}</td>
                    <td>{req.landParcelId}</td>
                    <td>{req.area}</td>
                    <td>{req.rejectedDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'DRC Issuance Log':
        return (
          <div className="authority-section-content">
            <h2>DRC Issuance Log ({issuanceLog.length})</h2>
            <table className="requests-table">
              <thead>
                <tr>
                  <th>DRC ID</th>
                  <th>Citizen Name</th>
                  <th>Land Parcel ID</th>
                  <th>Area (sqm)</th>
                  <th>Issued Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {issuanceLog.map((log, index) => (
                  <tr key={index}>
                    <td>{log.drcId}</td>
                    <td>{log.citizenName}</td>
                    <td>{log.landParcelId}</td>
                    <td>{log.area}</td>
                    <td>{log.issuedDate}</td>
                    <td>
                      <span className={`status-badge ${(log.status || '').replace(/\./g, '-')}`} title={log.status}>
                        {(log.status === 'approved-l1' || log.status === 'approved-11') ? 'L1 Approved' : log.status === 'approved-l2' ? 'L2 Approved' : (log.status || '—')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'Blockchain Audit Trail':
        return (
          <div className="authority-section-content">
            <h2>Blockchain Audit Trail</h2>
            <table className="requests-table">
              <thead>
                <tr>
                  <th>Block #</th>
                  <th>Timestamp (Date)</th>
                  <th>Timestamp (Time)</th>
                  <th>Owner ID</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {auditTrail.map((trail, index) => (
                  <tr key={index}>
                    <td>{trail.blockNumber}</td>
                    <td>{trail.timestampDate}</td>
                    <td>{trail.timestampTime}</td>
                    <td>{trail.ownerId}</td>
                    <td>{trail.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
    <div className="authority-dashboard">
      <DashboardHeader
        title="Approval Authority (DTCP / Authority Officer)"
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

      <div className="authority-layout">
        <div className="authority-sidebar">
          <nav className="sidebar-nav">
            <button
              className={activeSection === 'Dashboard' ? 'active' : ''}
              onClick={() => setActiveSection('Dashboard')}
            >
              Dashboard
            </button>
            <button
              className={activeSection === 'Pending Requests' ? 'active' : ''}
              onClick={() => setActiveSection('Pending Requests')}
            >
              Pending Requests ({stats.pendingRequests})
            </button>
            {/* Pending KYC feature hidden for now */}
            {user?.level === 'L1' && (
              <button
                className={activeSection === 'Listed DRCs' ? 'active' : ''}
                onClick={() => setActiveSection('Listed DRCs')}
              >
                Listed DRCs ({listedDRCs.length})
              </button>
            )}
            <button
              className={activeSection === 'Approved Requests' ? 'active' : ''}
              onClick={() => setActiveSection('Approved Requests')}
            >
              Approved Requests ({stats.approvedToday})
            </button>
            <button
              className={activeSection === 'Rejected / Sent Back' ? 'active' : ''}
              onClick={() => setActiveSection('Rejected / Sent Back')}
            >
              Rejected / Sent Back ({stats.rejectedRequests})
            </button>
            <button
              className={activeSection === 'DRC Issuance Log' ? 'active' : ''}
              onClick={() => setActiveSection('DRC Issuance Log')}
            >
              DRC Issuance Log ({issuanceLog.length})
            </button>
            <button
              className={activeSection === 'Blockchain Audit Trail' ? 'active' : ''}
              onClick={() => setActiveSection('Blockchain Audit Trail')}
            >
              Blockchain Audit Trail
            </button>
            <button
              className={activeSection === 'Reports' ? 'active' : ''}
              onClick={() => setActiveSection('Reports')}
            >
              Reports
            </button>
          </nav>
        </div>

        <div className="authority-main-content">
          {renderContent()}
        </div>
      </div>

      {docModalOpen && (
        <div className="doc-modal-overlay" onClick={() => setDocModalOpen(false)}>
          <div className="doc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="doc-modal-header">
              <h3>DRC Document</h3>
              <button className="doc-modal-close" onClick={() => setDocModalOpen(false)}>×</button>
            </div>
            <div className="doc-modal-meta">
              <div><strong>ID:</strong> {selectedDoc?.drcId || selectedDoc?.requestId || 'N/A'}</div>
              <div><strong>Type:</strong> {selectedDoc?.requestType || 'listing'}</div>
              {selectedDoc?.drcDetails?.documentHash && getDocumentUrl(selectedDoc.drcDetails.documentHash) && (
                <div style={{ marginTop: '12px', padding: '10px', backgroundColor: '#f0f9ff', borderRadius: '6px', border: '1px solid #3b82c4' }}>
                  <div style={{ marginBottom: '8px', fontWeight: '600', color: '#1e40af' }}>
                    📎 Supporting Document Available
                  </div>
                  <a
                    href={getDocumentUrl(selectedDoc.drcDetails.documentHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-block',
                      padding: '8px 16px',
                      backgroundColor: '#10b981',
                      color: 'white',
                      textDecoration: 'none',
                      borderRadius: '4px',
                      fontSize: '14px',
                      fontWeight: '500',
                      cursor: 'pointer',
                    }}
                  >
                    View Uploaded Document on IPFS
                  </a>
                  <div style={{ marginTop: '6px', fontSize: '12px', color: '#666' }}>
                    Hash: <code style={{ backgroundColor: '#e5e7eb', padding: '2px 6px', borderRadius: '3px' }}>{selectedDoc.drcDetails.documentHash.substring(0, 20)}...</code>
                  </div>
                </div>
              )}
            </div>
            <pre className="doc-modal-body">
{getDocumentMarkdown(selectedDoc)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuthorityDashboard;

