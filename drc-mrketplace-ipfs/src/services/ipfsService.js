import fs from "fs";
import ipfs from "../config/ipfs.js";

export const uploadJSON = async (data) => {
  const { cid } = await ipfs.add(JSON.stringify(data));
  return cid.toString();
};

export const uploadFile = async (filePath) => {
  const file = fs.readFileSync(filePath);
  const { cid } = await ipfs.add(file);
  return cid.toString();
};

export const uploadFileBuffer = async (buffer, options = {}) => {
  const { cid } = await ipfs.add(buffer, options);
  return cid.toString();
};

/**
 * Verify that content for the given CID is reachable on IPFS (e.g. after upload).
 * Reads back the content via ipfs.cat() to confirm the node has it.
 * @param {string} cid - IPFS CID (hash)
 * @returns {{ verified: boolean, size?: number, error?: string }}
 */
export const verifyContentOnIPFS = async (cid) => {
  try {
    let size = 0;
    for await (const chunk of ipfs.cat(cid)) {
      size += chunk.length;
    }
    return { verified: true, size };
  } catch (err) {
    return { verified: false, error: err.message };
  }
};
