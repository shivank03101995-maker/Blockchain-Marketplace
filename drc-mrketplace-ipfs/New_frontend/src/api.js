const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";
const LOCATION_API_BASE_URL =
  import.meta.env.VITE_LOCATION_API_URL || "/api/location-db";

const LOCATION_API_BASE_URLS = Array.from(
  new Set([
    LOCATION_API_BASE_URL,
    "/api/location-db",
    "http://localhost:3001/api/location-db",
    `${API_BASE_URL}/api/location-db`
  ].filter(Boolean))
);

export function getStoredAuth() {
  return {
    token: localStorage.getItem("admin_token") || "",
    user: localStorage.getItem("admin_user") || ""
  };
}

export function clearAuth() {
  localStorage.removeItem("admin_token");
  localStorage.removeItem("admin_user");
}

export async function login(email, password, otpSessionId = null, emailOtp = null, phoneOtp = null) {
  const body = { email, password };
  if (otpSessionId && emailOtp && phoneOtp) {
    body.otpSessionId = otpSessionId;
    body.emailOtp = emailOtp;
    body.phoneOtp = phoneOtp;
  }

  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok || !data?.data?.token) {
    throw new Error(data?.message || "Login failed");
  }
  localStorage.setItem("admin_token", data.data.token);
  localStorage.setItem("admin_user", JSON.stringify(data.data.user || {}));
  return data;
}

export async function signup(payload) {
  const res = await fetch(`${API_BASE_URL}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || "Registration failed");
  }
  if (data?.data?.token) {
    localStorage.setItem("admin_token", data.data.token);
    localStorage.setItem("admin_user", JSON.stringify(data.data.user || {}));
  }
  return data;
}

async function authFetch(url, token, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`
    }
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || "Request failed");
  }
  return data;
}

export async function uploadImage(file, token) {
  const formData = new FormData();
  formData.append("image", file);
  const res = await fetch(`${API_BASE_URL}/api/drc/upload-image`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message || "Map upload failed");
  return data?.data?.imageHash;
}

export async function uploadDocument(file, token) {
  const formData = new FormData();
  formData.append("document", file);
  const res = await fetch(`${API_BASE_URL}/api/drc/upload-document`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message || "Document upload failed");
  return data?.data?.documentHash;
}

export async function createDrc(payload, token) {
  return authFetch(`${API_BASE_URL}/api/drc/create-test`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function getDashboardStats(token) {
  try {
    return await authFetch(`${API_BASE_URL}/api/authority/dashboard/stats`, token);
  } catch (_) {
    return null;
  }
}

export async function getPendingRequests(token) {
  return authFetch(`${API_BASE_URL}/api/authority/pending-requests`, token);
}

export async function getMyAssets(token) {
  return authFetch(`${API_BASE_URL}/api/drc/my-assets`, token);
}

export async function getIpfsAssetUrl(hash) {
  if (!hash) return null;
  const res = await fetch(`${API_BASE_URL}/api/ipfs/url/${encodeURIComponent(hash)}`);
  const data = await res.json();
  if (!res.ok || data?.success === false) {
    throw new Error(data?.message || "Could not resolve IPFS asset");
  }
  return data?.url || null;
}

export async function approvePendingRequest({ drcId, requestType }, token) {
  const endpoint =
    requestType === "purchase"
      ? `${API_BASE_URL}/api/approval/approve-purchase`
      : `${API_BASE_URL}/api/drc/approve-l1`;

  return authFetch(endpoint, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ drcId })
  });
}

function normalizeLocationPayload(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  return data;
}

async function parseLocationResponse(res) {
  const text = await res.text();
  let data = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error("Location API returned invalid JSON");
  }

  if (!res.ok || data?.success === false) {
    throw new Error(data?.message || "Location request failed");
  }

  return normalizeLocationPayload(data);
}

async function locationFetch(path) {
  let lastError = null;

  for (const baseUrl of LOCATION_API_BASE_URLS) {
    try {
      const res = await fetch(`${baseUrl}${path}`, {
        method: "GET",
        headers: { Accept: "application/json" }
      });
      return await parseLocationResponse(res);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("Location request failed");
}

export async function getIndianStates() {
  return locationFetch("/states");
}

export async function getIndianDistricts(stateId) {
  return locationFetch(`/districts/${encodeURIComponent(stateId)}`);
}

export async function getIndianDistrictsByName(stateName) {
  return locationFetch(`/districts/by-state-name/${encodeURIComponent(stateName)}`);
}

export async function getIndianTalukas(stateCode, districtCode) {
  return locationFetch(`/tehsils/${encodeURIComponent(stateCode)}/${encodeURIComponent(districtCode)}`);
}

export async function getIndianTalukasByName({ stateName, districtName }) {
  const params = new URLSearchParams({ stateName, districtName });
  return locationFetch(`/tehsils/by-name?${params.toString()}`);
}

export async function getIndianVillages({ stateCode, districtCode, tehsilCode }) {
  return locationFetch(
    `/villages/${encodeURIComponent(stateCode)}/${encodeURIComponent(districtCode)}/${encodeURIComponent(tehsilCode)}`
  );
}

export async function getIndianVillagesByName({ stateName, districtName, tehsilName }) {
  const params = new URLSearchParams({ stateName, districtName, tehsilName });
  return locationFetch(`/villages/by-name?${params.toString()}`);
}

export async function getIndianHierarchyByStateName(stateName) {
  return locationFetch(`/hierarchy/by-state-name/${encodeURIComponent(stateName)}`);
}

// OTP APIs (same endpoints as old DRC marketplace UI)
export async function requestLoginOtp({ email, password }) {
  const res = await fetch(`${API_BASE_URL}/auth/login/request-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message || "Could not request login OTP");
  return data;
}

export async function verifyLoginOtp({ otpSessionId, emailOtp, phoneOtp }) {
  const res = await fetch(`${API_BASE_URL}/auth/login/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ otpSessionId, emailOtp, phoneOtp })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message || "Could not verify login OTP");
  return data;
}

export async function requestSignupOtp({ email, phone }) {
  const res = await fetch(`${API_BASE_URL}/auth/signup/request-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, phone })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message || "Could not request signup OTP");
  return data;
}

export async function verifySignupOtp({ otpSessionId, emailOtp, phoneOtp }) {
  const res = await fetch(`${API_BASE_URL}/auth/signup/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ otpSessionId, emailOtp, phoneOtp })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message || "Could not verify signup OTP");
  return data;
}
