import { useEffect, useState } from "react";
import { approvePendingRequest, getPendingRequests } from "../api";

function RequestCard({ request, approving, onApprove }) {
  const details = request?.drcDetails || {};
  const isPurchase = request?.requestType === "purchase";

  return (
    <article className="request-card">
      <div className="request-card-head">
        <div>
          <p className="request-kicker">{isPurchase ? "Purchase Approval" : "Issuance Approval"}</p>
          <h3>{request?.drcId || request?.requestId || "Unknown Request"}</h3>
        </div>
        <span className={`request-badge ${isPurchase ? "purchase" : "issuance"}`}>
          {isPurchase ? "L2" : "L1"}
        </span>
      </div>

      <div className="request-grid">
        <p><strong>Citizen:</strong> {request?.citizenName || "Unknown"}</p>
        <p><strong>Buyer:</strong> {request?.buyerName || "N/A"}</p>
        <p><strong>Area:</strong> {request?.area || 0}</p>
        <p><strong>Submitted:</strong> {request?.submittedDate || "N/A"}</p>
        <p><strong>Location:</strong> {details.location || "N/A"}</p>
        <p><strong>Status:</strong> {details.status || "N/A"}</p>
      </div>

      {details.documentHash || details.ipfsHash ? (
        <div className="request-meta">
          {details.documentHash ? <p><strong>Document:</strong> {details.documentHash}</p> : null}
          {details.ipfsHash ? <p><strong>IPFS:</strong> {details.ipfsHash}</p> : null}
        </div>
      ) : null}

      <div className="request-actions">
        <button type="button" disabled={approving} onClick={() => onApprove(request)}>
          {approving ? "Approving..." : isPurchase ? "Approve Purchase" : "Approve DRC"}
        </button>
      </div>
    </article>
  );
}

export default function PendingRequestsPanel({ token, refreshKey = 0, onChanged }) {
  const [requests, setRequests] = useState([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [approvingId, setApprovingId] = useState("");

  async function loadRequests() {
    if (!token) {
      setRequests([]);
      setBusy(false);
      return;
    }

    setBusy(true);
    try {
      const res = await getPendingRequests(token);
      setRequests(res?.data?.requests || []);
      setMessage("");
    } catch (error) {
      setMessage(error.message || "Could not load pending requests.");
      setRequests([]);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    loadRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, refreshKey]);

  async function handleApprove(request) {
    const drcId = request?.drcId || request?.requestId;
    if (!drcId) return;

    setApprovingId(drcId);
    setMessage("");
    try {
      const res = await approvePendingRequest(
        { drcId, requestType: request?.requestType },
        token
      );
      setMessage(res?.message || `${drcId} approved successfully.`);
      await loadRequests();
      onChanged?.();
    } catch (error) {
      setMessage(error.message || `Could not approve ${drcId}.`);
    } finally {
      setApprovingId("");
    }
  }

  return (
    <section className="pending-panel">
      <div className="pending-panel-head">
        <div>
          <h2>Pending Requests</h2>
          <p>Review authority approvals waiting in the backend.</p>
        </div>
        <button type="button" className="secondary-button" onClick={loadRequests} disabled={busy}>
          {busy ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {message ? <p className="status">{message}</p> : null}

      {busy ? <div className="panel">Loading pending requests...</div> : null}

      {!busy && requests.length === 0 ? (
        <div className="panel">No pending requests right now.</div>
      ) : null}

      {!busy && requests.length > 0 ? (
        <div className="requests-list">
          {requests.map((request) => {
            const drcId = request?.drcId || request?.requestId || Math.random().toString(36);
            return (
              <RequestCard
                key={drcId}
                request={request}
                approving={approvingId === drcId}
                onApprove={handleApprove}
              />
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
