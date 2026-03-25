# Document upload and IPFS verification

## Supporting document is required

When creating a DRC, **Supporting Document** is **mandatory**. You must select a file (PDF, Word, or text) and click **Upload to IPFS** before you can create the DRC. The backend rejects create requests that do not include a valid `documentHash`.

---

## How the document is updated on IPFS

1. **Upload request**  
   The frontend sends the file to `POST /api/drc/upload-document`. The backend receives it in memory (Multer).

2. **Add to IPFS**  
   The backend calls `uploadFileBuffer(buffer, { pin: true })`, which uses the IPFS client:
   - `ipfs.add(buffer, { pin: true })` adds the content to the **local IPFS node** and **pins** it (so it is not garbage-collected).
   - The method returns only **after** the content is added. The returned **CID (hash)** is the content identifier.

3. **Meaning of “updated on IPFS”**  
   Once `ipfs.add()` completes successfully, the content **is** on IPFS (on your node). The hash (CID) is valid and can be used to retrieve the file from this node or from the network once it is propagated.

4. **Verification step**  
   To confirm the content is reachable, the backend then calls `verifyContentOnIPFS(documentHash)`:
   - It uses `ipfs.cat(cid)` to **read back** the content by CID.
   - If `cat()` succeeds, the content is verified as present on the node; the API response includes `verifiedOnIPFS: true` and optionally `verifiedSize`.
   - If `cat()` fails (e.g. node not ready, network issue), the upload response still returns the hash (upload succeeded) but `verifiedOnIPFS: false`.

---

## How you can check that the document is on IPFS

### 1. From the API response

After calling `POST /api/drc/upload-document`, the response includes:

- **`documentHash`** – CID of the uploaded file. If the request succeeded, this content was added to IPFS.
- **`verifiedOnIPFS`** – `true` if the backend could read the content back with `ipfs.cat(cid)`; otherwise `false`.
- **`verifiedSize`** – (when verification succeeded) size in bytes of the content read back.

So you can check:

- **Upload succeeded** → response has `success: true` and a non-empty `documentHash`.
- **Content confirmed on node** → `verifiedOnIPFS === true` (and optionally compare `verifiedSize` with the uploaded file size).

### 2. From the IPFS gateway

If you have an IPFS gateway (e.g. `http://localhost:8081` or the one in `VITE_IPFS_GATEWAY_URL`):

- Open: `{gateway}/ipfs/{documentHash}`  
  Example: `http://localhost:8081/ipfs/QmXxx...`

If the document is reachable from that gateway, the file will load (e.g. PDF opens or file downloads). That confirms the content is available on IPFS from that gateway’s perspective.

### 3. From the IPFS CLI (when the node is local)

If your app uses a local IPFS node (e.g. `127.0.0.1:5001`):

```bash
# List pinned objects (optional; hash will appear after upload + pin)
ipfs pin ls

# Fetch the content by CID (same as backend verification)
ipfs cat <documentHash>
```

If `ipfs cat <documentHash>` prints the file content (or the correct number of bytes), the document is stored and reachable on that node.

---

## Summary

| What you want to check | How |
|------------------------|-----|
| Upload succeeded       | API response: `success: true` and `data.documentHash` is set. |
| Content on IPFS node   | API response: `data.verifiedOnIPFS === true` (backend read it back with `ipfs.cat`). |
| Content via gateway    | Open `{gateway}/ipfs/{documentHash}` in a browser or with `curl`. |
| Content via local node | Run `ipfs cat <documentHash>` in a terminal. |

The document is **updated on IPFS** as soon as `ipfs.add()` completes; the verification step only **confirms** that the same node can read it back by CID.
