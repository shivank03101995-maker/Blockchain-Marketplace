import ipfs from "./src/config/ipfs.js";

const run = async () => {
  const { cid } = await ipfs.add("Hello from Marketplace");
  console.log("CID:", cid.toString());
};

run();
