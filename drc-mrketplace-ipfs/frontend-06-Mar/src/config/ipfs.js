// IPFS Gateway Configuration
// Use local IPFS gateway on port 8081 (to avoid conflict with blockchain explorer on 8080)
// Port 8080 = Blockchain Explorer, Port 8081 = IPFS Gateway
const DEFAULT_IPFS_GATEWAY = 'http://localhost:8081';

// Get gateway URL from env or use default, but ALWAYS ensure it's port 8081
let IPFS_GATEWAY_URL = import.meta.env.VITE_IPFS_GATEWAY_URL || DEFAULT_IPFS_GATEWAY;

// Force port 8081 - replace any 8080 with 8081 (unless it's explicitly for explorer)
if (IPFS_GATEWAY_URL.includes(':8080') && !IPFS_GATEWAY_URL.includes('explorer')) {
  console.warn('[IPFS Config] Detected port 8080 in IPFS gateway URL. Replacing with 8081.');
  IPFS_GATEWAY_URL = IPFS_GATEWAY_URL.replace(':8080', ':8081');
}

// If still not 8081, force it
if (!IPFS_GATEWAY_URL.includes(':8081')) {
  // Extract protocol and hostname, then append :8081
  const urlObj = new URL(IPFS_GATEWAY_URL);
  IPFS_GATEWAY_URL = `${urlObj.protocol}//${urlObj.hostname}:8081`;
  console.warn('[IPFS Config] Forced IPFS gateway to port 8081:', IPFS_GATEWAY_URL);
}

export { IPFS_GATEWAY_URL };

// Helper function to get IPFS URL for a hash
// ALWAYS returns URL with port 8081
export const getIPFSUrl = (hash) => {
  if (!hash || hash === 'QmNoHash') return null;
  
  // Use the validated gateway URL
  let url = `${IPFS_GATEWAY_URL}/ipfs/${hash}`;
  
  // Double-check: if URL somehow contains 8080, replace it
  if (url.includes(':8080/ipfs/')) {
    url = url.replace(':8080/ipfs/', ':8081/ipfs/');
    console.warn('[IPFS Config] Fixed URL port from 8080 to 8081:', url);
  }
  
  // Final validation: ensure it's port 8081
  if (!url.includes(':8081/ipfs/')) {
    // Extract hash and rebuild URL with correct port
    const hashMatch = url.match(/\/ipfs\/([^\/]+)/);
    if (hashMatch) {
      url = `http://localhost:8081/ipfs/${hashMatch[1]}`;
      console.warn('[IPFS Config] Rebuilt URL with port 8081:', url);
    }
  }
  
  return url;
};




