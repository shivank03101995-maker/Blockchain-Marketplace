const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

class ApiService {
  constructor() {
    this.baseURL = API_BASE_URL;
  }

  // Get auth token from localStorage
  getToken() {
    return localStorage.getItem('token');
  }

  // Set auth token in localStorage
  setToken(token) {
    localStorage.setItem('token', token);
  }

  // Remove auth token
  removeToken() {
    localStorage.removeItem('token');
  }

  // Get user from localStorage
  getUser() {
    const userStr = localStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
  }

  // Set user in localStorage
  setUser(user) {
    localStorage.setItem('user', JSON.stringify(user));
  }

  // Remove user
  removeUser() {
    localStorage.removeItem('user');
  }

  // Generic fetch wrapper
  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const token = this.getToken();

    const config = {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
        ...options.headers,
      },
    };

    try {
      const response = await fetch(url, config);
      const data = await response.json();

      if (!response.ok) {
        // Create error with response data for better error handling
        const error = new Error(data.message || data.error || 'Request failed');
        error.response = { data, status: response.status };
        throw error;
      }

      return data;
    } catch (error) {
      console.error('API Error:', error);
      // If error doesn't have response, try to parse it
      if (!error.response && error.message) {
        error.response = { data: { message: error.message } };
      }
      throw error;
    }
  }

  // Authentication APIs
  async requestSignupOtp({ email, phone }) {
    return this.request('/auth/signup/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email, phone }),
    });
  }

  async verifySignupOtp({ otpSessionId, emailOtp, phoneOtp }) {
    return this.request('/auth/signup/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ otpSessionId, emailOtp, phoneOtp }),
    });
  }

  async signup(userData) {
    const response = await this.request('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
    
    if (response.data?.token) {
      this.setToken(response.data.token);
      this.setUser(response.data.user);
    }
    
    return response;
  }

  async requestLoginOtp({ email, password }) {
    return this.request('/auth/login/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  async verifyLoginOtp({ otpSessionId, emailOtp, phoneOtp }) {
    return this.request('/auth/login/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ otpSessionId, emailOtp, phoneOtp }),
    });
  }

  async login(email, password, otpSessionId = null, emailOtp = null, phoneOtp = null) {
    const body = { email, password };
    if (otpSessionId && emailOtp && phoneOtp) {
      body.otpSessionId = otpSessionId;
      body.emailOtp = emailOtp;
      body.phoneOtp = phoneOtp;
    }
    
    const response = await this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    
    if (response.data?.token) {
      this.setToken(response.data.token);
      this.setUser(response.data.user);
    }
    
    return response;
  } 

  async getCurrentUser() {
    return this.request('/auth/me');
  }

  async updateProfile(profileData) {
    return this.request('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData),
    });
  }

  async uploadProfilePicture(file) {
    const formData = new FormData();
    formData.append('picture', file);

    const token = this.getToken();
    const response = await fetch(`${this.baseURL}/auth/profile/upload-picture`, {
      method: 'POST',
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Profile picture upload failed');
    }
    return data;
  }

  async uploadKycDocument(file, documentType, documentName = null) {
    const formData = new FormData();
    formData.append('document', file);
    formData.append('documentType', documentType);
    if (documentName) {
      formData.append('documentName', documentName);
    }

    const token = this.getToken();
    const response = await fetch(`${this.baseURL}/auth/kyc/upload-document`, {
      method: 'POST',
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'KYC document upload failed');
    }
    return data;
  }

  async getKycStatus() {
    return this.request('/auth/kyc/status');
  }

  async submitKyc() {
    return this.request('/auth/kyc/submit', { method: 'POST' });
  }

  logout() {
    this.removeToken();
    this.removeUser();
  }

  // DRC APIs
  /**
   * Get DRC listings for buyers.
   * @param {string|null} listingType - 'sell' | 'rent' | 'lease' | null for all
   * @param {{ city?: string, pincode?: string, area?: number, areaMin?: number, areaMax?: number }|null} locationFilter - optional location filter (city, pincode, area)
   */
  async getListings(listingType = null, locationFilter = null) {
    const params = new URLSearchParams();
    if (listingType && ['sell', 'rent', 'lease'].includes(listingType)) {
      params.set('listingType', listingType);
    }

    if (locationFilter) {
      if (locationFilter.city && String(locationFilter.city).trim()) {
        params.set('city', String(locationFilter.city).trim());
      }
      if (locationFilter.pincode && String(locationFilter.pincode).trim()) {
        params.set('pincode', String(locationFilter.pincode).trim());
      }
      if (locationFilter.area != null && locationFilter.area !== '') {
        params.set('area', String(locationFilter.area));
      }
      if (locationFilter.areaMin != null && locationFilter.areaMin !== '') {
        params.set('areaMin', String(locationFilter.areaMin));
      }
      if (locationFilter.areaMax != null && locationFilter.areaMax !== '') {
        params.set('areaMax', String(locationFilter.areaMax));
      }
    }

    const query = params.toString();
    const endpoint = query ? `/api/drc/listings?${query}` : '/api/drc/listings';
    return this.request(endpoint);
  }

  async getMyAssets() {
    return this.request('/api/drc/my-assets');
  }

  async listDRC(drcId, price, listingType = 'sell', duration = null) {
    const body = { drcId, price, listingType };
    if (listingType === 'rent' || listingType === 'lease') {
      body.duration = duration;
    }
    return this.request('/api/drc/list', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async unlistDRC(drcId) {
    return this.request('/api/drc/unlist', {
      method: 'POST',
      body: JSON.stringify({ drcId }),
    });
  }

  async updateListing(drcId, price, listingType = 'sell', duration = null) {
    const body = { drcId, price, listingType };
    if (listingType === 'rent' || listingType === 'lease') {
      body.duration = duration;
    }
    return this.request('/api/drc/update-listing', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async verifyBuyer(drcId, name, email) {
    return this.request('/api/drc/verify-buyer', {
      method: 'POST',
      body: JSON.stringify({ drcId, name, email }),
    });
  }

  async buyDRC(drcId) {
    return this.request('/api/drc/buy', {
      method: 'POST',
      body: JSON.stringify({ drcId }),
    });
  }

  async transferDRC(drcId, recipientEmail) {
    return this.request('/api/drc/transfer', {
      method: 'POST',
      body: JSON.stringify({ drcId, recipientEmail }),
    });
  }

  async uploadImageToIPFS(file) {
    const formData = new FormData();
    formData.append('image', file);
    
    const token = this.getToken();
    const response = await fetch(`${this.baseURL}/api/drc/upload-image`, {
      method: 'POST',
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: formData,
    });
    
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Image upload failed');
    }
    return data;
  }

  async uploadDocumentToIPFS(file) {
    const formData = new FormData();
    formData.append('document', file);

    const token = this.getToken();
    const response = await fetch(`${this.baseURL}/api/drc/upload-document`, {
      method: 'POST',
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Document upload failed');
    }
    return data;
  }

  async createTestDRC(drcData) {
    return this.request('/api/drc/create-test', {
      method: 'POST',
      body: JSON.stringify(drcData),
    });
  }

  // Authority APIs
  async getAuthorityStats() {
    return this.request('/api/authority/dashboard/stats');
  }

  async getPendingKyc() {
    return this.request('/api/authority/kyc/pending');
  }

  async approveKyc(userId) {
    return this.request('/api/authority/kyc/approve', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
  }

  async rejectKyc(userId, rejectionReason) {
    return this.request('/api/authority/kyc/reject', {
      method: 'POST',
      body: JSON.stringify({ userId, rejectionReason }),
    });
  }

  async getPendingRequests() {
    return this.request('/api/authority/pending-requests');
  }

  async getApprovedRequests() {
    return this.request('/api/authority/approved-requests');
  }

  async getRejectedRequests() {
    return this.request('/api/authority/rejected-requests');
  }

  async getDRCIssuanceLog() {
    return this.request('/api/authority/drc-issuance-log');
  }

  async getAuthorityAuditTrail() {
    return this.request('/api/authority/blockchain-audit-trail');
  }

  async getListedDRCs() {
    return this.request('/api/authority/listed-drcs');
  }

  async rejectDRC(drcId, reason) {
    return this.request('/api/authority/reject-drc', {
      method: 'POST',
      body: JSON.stringify({ drcId, reason }),
    });
  }

  async approveDRCL1(drcId) {
    return this.request('/api/drc/approve-l1', {
      method: 'POST',
      body: JSON.stringify({ drcId }),
    });
  }

  async approveDRCL2(drcId) {
    return this.request('/api/drc/approve-l2', {
      method: 'POST',
      body: JSON.stringify({ drcId }),
    });
  }

  // Registrar APIs
  async getRegistrarStats() {
    return this.request('/api/registrar/dashboard/stats');
  }

  async getRegistrarAuditTrail() {
    return this.request('/api/registrar/blockchain-audit-trail');
  }

  async getIPFSDocuments() {
    return this.request('/api/registrar/ipfs-documents');
  }

  async getRegistrarReports(startDate, endDate) {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const query = params.toString();
    return this.request(`/api/registrar/reports${query ? '?' + query : ''}`);
  }

  // Approval Chaincode APIs (approval-channel)
  async issueDRC(drcData) {
    return this.request('/api/approval/issue-drc', {
      method: 'POST',
      body: JSON.stringify(drcData),
    });
  }

  async approveDRC(drcId) {
    return this.request('/api/approval/approve-drc', {
      method: 'POST',
      body: JSON.stringify({ drcId }),
    });
  }

  async rejectDRC(drcId, rejectionReason) {
    return this.request('/api/approval/reject-drc', {
      method: 'POST',
      body: JSON.stringify({ drcId, rejectionReason }),
    });
  }

  async getPendingDRCs() {
    return this.request('/api/approval/pending-drcs');
  }

  async getAllApprovalDRCs() {
    return this.request('/api/approval/all-drcs');
  }

  async getApprovalDRC(drcId) {
    return this.request(`/api/approval/drc/${drcId}`);
  }

  // Purchase approval APIs
  async approvePurchase(drcId) {
    return this.request('/api/approval/approve-purchase', {
      method: 'POST',
      body: JSON.stringify({ drcId }),
    });
  }

  async rejectPurchase(drcId, rejectionReason) {
    return this.request('/api/approval/reject-purchase', {
      method: 'POST',
      body: JSON.stringify({ drcId, rejectionReason }),
    });
  }

  async getPendingPurchases() {
    return this.request('/api/approval/pending-purchases');
  }

  async getTransactions() {
    return this.request('/api/drc/transactions');
  }

  async generateTransferCertificate(drcId, certificateId = null) {
    return this.request('/api/approval/generate-transfer-certificate', {
      method: 'POST',
      body: JSON.stringify({ drcId, certificateId }),
    });
  }

  async getCertificate(drcId) {
    return this.request(`/api/drc/certificate/${drcId}`);
  }

  // Blockchain Explorer APIs
  // Explorer runs on port 8080
  getExplorerToken() {
    return localStorage.getItem('explorerToken');
  }

  setExplorerToken(token) {
    localStorage.setItem('explorerToken', token);
  }

  removeExplorerToken() {
    localStorage.removeItem('explorerToken');
  }

  // Login to blockchain explorer
  async explorerLogin() {
    try {
      const response = await fetch('http://localhost:8080/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user: 'exploreradmin',
          password: 'exploreradminpw',
        }),
      });

      if (!response.ok) {
        throw new Error('Explorer login failed');
      }

      const data = await response.json();
      if (data.token) {
        this.setExplorerToken(data.token);
      }
      return data;
    } catch (error) {
      console.error('Explorer login error:', error);
      throw error;
    }
  }

  // Get explorer auth token (login if needed)
  async getExplorerAuthToken() {
    let token = this.getExplorerToken();
    if (!token) {
      await this.explorerLogin();
      token = this.getExplorerToken();
    }
    return token;
  }

  // Explorer API request wrapper
  async explorerRequest(endpoint, options = {}) {
    const token = await this.getExplorerAuthToken();
    const url = `http://localhost:8080${endpoint}`;

    const config = {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    };

    try {
      const response = await fetch(url, config);
      const data = await response.json();

      if (response.status === 401) {
        // Token expired, re-login
        await this.explorerLogin();
        return this.explorerRequest(endpoint, options);
      }

      if (!response.ok) {
        throw new Error(data.error || data.message || 'Explorer request failed');
      }

      return data;
    } catch (error) {
      console.error('Explorer API Error:', error);
      throw error;
    }
  }

  // Channel hashes for drc-marketplace and approval-channel
  getChannelHash(channelName) {
    const channels = {
      'drc-marketplace': '7df10696ca0b6570fddd91312e4eae7598154c4ba231a72a908be166be820f98',
      'approval-channel': 'bac6c77c9ab5f4f52068112bfee6e826e76033542a29aaf60a64574f0bc44572',
    };
    return channels[channelName];
  }

  // Get all channels info
  async getExplorerChannels() {
    return this.explorerRequest('/api/channels/info');
  }

  // Get channel status (blocks, transactions, peers, chaincodes)
  async getChannelStatus(channelName = 'drc-marketplace') {
    const channelHash = this.getChannelHash(channelName);
    if (!channelHash) {
      throw new Error(`Channel ${channelName} not found`);
    }
    return this.explorerRequest(`/api/status/${channelHash}`);
  }

  // Get peer status for a channel
  async getChannelPeers(channelName = 'drc-marketplace') {
    return this.explorerRequest(`/api/peersStatus/${channelName}`);
  }

  // Get blocks for a channel
  async getChannelBlocks(channelName = 'drc-marketplace', page = 0, size = 10) {
    const channelHash = this.getChannelHash(channelName);
    if (!channelHash) {
      throw new Error(`Channel ${channelName} not found`);
    }
    return this.explorerRequest(`/api/blockAndTxList/${channelHash}/0?page=${page}&size=${size}`);
  }

  // Get block by number
  async getBlock(channelName = 'drc-marketplace', blockNumber) {
    const channelHash = this.getChannelHash(channelName);
    if (!channelHash) {
      throw new Error(`Channel ${channelName} not found`);
    }
    return this.explorerRequest(`/api/block/${channelHash}/${blockNumber}`);
  }

  // Get transaction by ID
  async getTransaction(channelName = 'drc-marketplace', txId) {
    const channelHash = this.getChannelHash(channelName);
    if (!channelHash) {
      throw new Error(`Channel ${channelName} not found`);
    }
    return this.explorerRequest(`/api/transaction/${channelHash}/${txId}`);
  }

  // Get transactions by organization
  async getTransactionsByOrg(channelName = 'drc-marketplace') {
    const channelHash = this.getChannelHash(channelName);
    if (!channelHash) {
      throw new Error(`Channel ${channelName} not found`);
    }
    return this.explorerRequest(`/api/txByOrg/${channelHash}`);
  }

  // Get chaincode list for a channel
  async getChannelChaincodes(channelName = 'drc-marketplace') {
    const channelHash = this.getChannelHash(channelName);
    if (!channelHash) {
      throw new Error(`Channel ${channelName} not found`);
    }
    return this.explorerRequest(`/api/chaincode/${channelHash}`);
  }

  // Get dashboard stats for a channel
  async getExplorerDashboard(channelName = 'drc-marketplace') {
    const [status, peers, channels] = await Promise.all([
      this.getChannelStatus(channelName).catch(() => null),
      this.getChannelPeers(channelName).catch(() => null),
      this.getExplorerChannels().catch(() => null),
    ]);

    return {
      status,
      peers,
      channels,
      channelName,
    };
  }

  // IPFS Integration APIs
  // IPFS Gateway URL (port 8081 to avoid conflict with explorer on 8080)
  getIPFSGatewayUrl() {
    return import.meta.env.VITE_IPFS_GATEWAY_URL || 'http://localhost:8081';
  }

  // Get IPFS URL for a hash/CID
  getIPFSUrl(hash) {
    if (!hash || hash === 'QmNoHash') return null;
    return `${this.getIPFSGatewayUrl()}/ipfs/${hash}`;
  }

  // Check IPFS status
  async checkIPFSStatus() {
    try {
      const response = await fetch('http://localhost:5001/api/v0/version');
      if (response.ok) {
        const data = await response.json();
        return {
          success: true,
          running: true,
          version: data.Version,
          gateway: this.getIPFSGatewayUrl(),
          api: 'http://localhost:5001',
        };
      }
      return { success: false, running: false };
    } catch (error) {
      return { success: false, running: false, error: error.message };
    }
  }

  // Get IPFS document/content by hash
  async getIPFSDocument(hash) {
    if (!hash) return null;
    const url = this.getIPFSUrl(hash);
    if (!url) return null;
    
    try {
      const response = await fetch(url);
      if (response.ok) {
        const contentType = response.headers.get('content-type');
        if (contentType?.includes('application/json')) {
          return await response.json();
        } else {
          return await response.text();
        }
      }
      return null;
    } catch (error) {
      console.error('Error fetching IPFS document:', error);
      return null;
    }
  }

  // Get IPFS document as blob (for files)
  async getIPFSFile(hash) {
    if (!hash) return null;
    const url = this.getIPFSUrl(hash);
    if (!url) return null;
    
    try {
      const response = await fetch(url);
      if (response.ok) {
        return await response.blob();
      }
      return null;
    } catch (error) {
      console.error('Error fetching IPFS file:', error);
      return null;
    }
  }
}

export default new ApiService();


