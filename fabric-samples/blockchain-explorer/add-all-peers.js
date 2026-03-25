#!/usr/bin/env node
/**
 * Script to manually add all peers from connection profile to database
 * This ensures all peers are visible in the explorer dashboard
 */

const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const connectionProfilePath = path.join(__dirname, 'app/platform/fabric/connection-profile/test-network.json');
const connectionProfile = JSON.parse(fs.readFileSync(connectionProfilePath, 'utf8'));

const dbConfig = {
  host: 'localhost',
  port: 5432,
  database: 'fabricexplorer',
  user: 'hppoc',
  password: 'password'
};

const networkName = 'test-network';

// Channel genesis hashes (you may need to update these from your database)
const channelHashes = {
  'drc-marketplace': '7df10696ca0b6570fddd91312e4eae7598154c4ba231a72a908be166be820f98',
  'approval-channel': 'bac6c77c9ab5f4f52068112bfee6e826e76033542a29aaf60a64574f0bc44572',
  'audit-channel': '60d57647e50e3845989b777f238bf2a8dbe0c4ef07540c807d04a52d0dd99342'
};

async function addAllPeers() {
  const client = new Client(dbConfig);
  
  try {
    await client.connect();
    console.log('Connected to database');
    
    // Get actual channel hashes from database
    const channelResult = await client.query(
      "SELECT channel_genesis_hash, name FROM channel WHERE network_name=$1",
      [networkName]
    );
    
    const channelMap = {};
    channelResult.rows.forEach(row => {
      channelMap[row.name] = row.channel_genesis_hash;
    });
    
    console.log('Found channels:', Object.keys(channelMap));
    
    // Process each channel
    for (const [channelName, channelHash] of Object.entries(channelMap)) {
      console.log(`\nProcessing channel: ${channelName} (${channelHash})`);
      
      // Get peers for this channel from connection profile
      const channelConfig = connectionProfile.channels[channelName];
      if (!channelConfig || !channelConfig.peers) {
        console.log(`  No peers configured for ${channelName}`);
        continue;
      }
      
      const channelPeers = Object.keys(channelConfig.peers);
      console.log(`  Found ${channelPeers.length} peers in connection profile:`, channelPeers);
      
      // Add each peer
      for (const peerName of channelPeers) {
        const peerConfig = connectionProfile.peers[peerName];
        if (!peerConfig) {
          console.log(`  Warning: Peer ${peerName} not found in peers config`);
          continue;
        }
        
        // Get MSP ID for this peer
        let mspid = null;
        for (const orgName in connectionProfile.organizations) {
          const org = connectionProfile.organizations[orgName];
          if (org.peers && org.peers.includes(peerName)) {
            mspid = org.mspid;
            break;
          }
        }
        
        if (!mspid) {
          console.log(`  Warning: Could not find MSP ID for peer ${peerName}`);
          continue;
        }
        
        const peerUrl = peerConfig.url.replace('grpcs://', '').replace('grpc://', '');
        const serverHostname = peerName;
        
        // Check if peer already exists
        const existing = await client.query(
          `SELECT id FROM peer WHERE channel_genesis_hash=$1 AND network_name=$2 AND server_hostname=$3`,
          [channelHash, networkName, serverHostname]
        );
        
        if (existing.rows.length > 0) {
          console.log(`  Peer ${peerName} already exists in database`);
          continue;
        }
        
        // Insert peer
        await client.query(
          `INSERT INTO peer (mspid, requests, server_hostname, channel_genesis_hash, peer_type, network_name, createdt)
           VALUES ($1, $2, $3, $4, 'PEER', $5, NOW())`,
          [mspid, peerUrl, serverHostname, channelHash, networkName]
        );
        
        // Insert peer-channel reference
        await client.query(
          `INSERT INTO peer_ref_channel (peerid, channelid, peer_type, network_name, createdt)
           VALUES ($1, $2, 'PEER', $3, NOW())
           ON CONFLICT DO NOTHING`,
          [serverHostname, channelHash, networkName]
        );
        
        console.log(`  ✅ Added peer: ${peerName} (${mspid})`);
      }
    }
    
    console.log('\n✅ All peers added successfully!');
    
    // Show summary
    const summary = await client.query(
      `SELECT channel_genesis_hash, COUNT(DISTINCT server_hostname) as peer_count 
       FROM peer 
       WHERE network_name=$1 AND peer_type='PEER' 
       GROUP BY channel_genesis_hash`,
      [networkName]
    );
    
    console.log('\nPeer count per channel:');
    summary.rows.forEach(row => {
      const channelName = Object.keys(channelMap).find(
        name => channelMap[name] === row.channel_genesis_hash
      );
      console.log(`  ${channelName || row.channel_genesis_hash}: ${row.peer_count} peers`);
    });
    
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

addAllPeers();












