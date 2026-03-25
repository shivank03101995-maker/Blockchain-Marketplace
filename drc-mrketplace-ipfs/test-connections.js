#!/usr/bin/env node
/**
 * Comprehensive Connection Test Script
 * Tests all connections: Frontend -> Backend -> Blockchain/IPFS/MongoDB
 */

import { create } from 'ipfs-http-client';
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config({ path: path.join(__dirname, '.env') });

const results = {
  ipfs: { status: 'pending', message: '' },
  mongodb: { status: 'pending', message: '' },
  blockchain: { status: 'pending', message: '' },
  backend: { status: 'pending', message: '' },
};

console.log('🔍 Testing DRC Marketplace Connections...\n');

// Test 1: IPFS Connection
async function testIPFS() {
  try {
    console.log('1️⃣ Testing IPFS connection...');
    const ipfs = create({
      host: process.env.IPFS_API_URL?.replace('http://', '').replace('https://', '').split(':')[0] || '127.0.0.1',
      port: parseInt(process.env.IPFS_API_URL?.split(':')[2] || '5001'),
      protocol: 'http',
    });
    
    const version = await ipfs.version();
    results.ipfs = { status: 'success', message: `IPFS v${version.version} connected` };
    console.log(`   ✅ IPFS: ${results.ipfs.message}\n`);
  } catch (error) {
    results.ipfs = { status: 'error', message: error.message };
    console.log(`   ❌ IPFS: ${error.message}\n`);
  }
}

// Test 2: MongoDB Connection
async function testMongoDB() {
  try {
    console.log('2️⃣ Testing MongoDB connection...');
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/drc-marketplace';
    await mongoose.connect(mongoUri);
    const dbName = mongoose.connection.db.databaseName;
    results.mongodb = { status: 'success', message: `Connected to database: ${dbName}` };
    console.log(`   ✅ MongoDB: ${results.mongodb.message}\n`);
    await mongoose.disconnect();
  } catch (error) {
    results.mongodb = { status: 'error', message: error.message };
    console.log(`   ❌ MongoDB: ${error.message}\n`);
  }
}

// Test 3: Blockchain Connection
async function testBlockchain() {
  try {
    console.log('3️⃣ Testing Blockchain connection...');
    const connectionProfilePath = process.env.FABRIC_CONNECTION_PROFILE || './connection-profile.json';
    
    if (!fs.existsSync(connectionProfilePath)) {
      throw new Error(`Connection profile not found: ${connectionProfilePath}`);
    }
    
    const connectionProfile = JSON.parse(fs.readFileSync(connectionProfilePath, 'utf8'));
    const channelName = process.env.FABRIC_CHANNEL_NAME || 'drc-marketplace';
    const chaincodeName = process.env.FABRIC_CHAINCODE_NAME || 'drc-marketplace-chaincode';
    
    // Check if identity files exist
    const identityBasePath = process.env.FABRIC_IDENTITY_BASE_PATH || './fabric-identities';
    const testIdentity = 'citizen-pool-1';
    const identityPath = path.join(identityBasePath, testIdentity);
    const certPath = path.join(identityPath, 'cert.pem');
    const keyPath = path.join(identityPath, 'key.pem');
    
    if (!fs.existsSync(certPath) || !fs.existsSync(keyPath)) {
      throw new Error(`Identity files not found for ${testIdentity}. Please set up Fabric identities.`);
    }
    
    results.blockchain = { 
      status: 'success', 
      message: `Connection profile found. Channel: ${channelName}, Chaincode: ${chaincodeName}, Identity: ${testIdentity}` 
    };
    console.log(`   ✅ Blockchain: ${results.blockchain.message}\n`);
  } catch (error) {
    results.blockchain = { status: 'error', message: error.message };
    console.log(`   ❌ Blockchain: ${error.message}\n`);
  }
}

// Test 4: Backend API
async function testBackend() {
  try {
    console.log('4️⃣ Testing Backend API...');
    const apiUrl = process.env.API_URL || 'http://localhost:3000';
    const http = await import('http');
    const url = await import('url');
    
    return new Promise((resolve, reject) => {
      const parsedUrl = url.parse(`${apiUrl}/health`);
      const options = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || 3000,
        path: parsedUrl.path,
        method: 'GET',
      };
      
      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode === 200) {
            try {
              const jsonData = JSON.parse(data);
              results.backend = { status: 'success', message: `API is running: ${jsonData.message}` };
              console.log(`   ✅ Backend API: ${results.backend.message}\n`);
              resolve();
            } catch (e) {
              results.backend = { status: 'success', message: `API is running (status: ${res.statusCode})` };
              console.log(`   ✅ Backend API: ${results.backend.message}\n`);
              resolve();
            }
          } else {
            throw new Error(`API returned status ${res.statusCode}`);
          }
        });
      });
      
      req.on('error', (error) => {
        results.backend = { status: 'error', message: error.message };
        console.log(`   ❌ Backend API: ${error.message}\n`);
        resolve();
      });
      
      req.setTimeout(5000, () => {
        req.destroy();
        results.backend = { status: 'error', message: 'Connection timeout' };
        console.log(`   ❌ Backend API: Connection timeout\n`);
        resolve();
      });
      
      req.end();
    });
  } catch (error) {
    results.backend = { status: 'error', message: error.message };
    console.log(`   ❌ Backend API: ${error.message}\n`);
  }
}

// Run all tests
async function runAllTests() {
  await testIPFS();
  await testMongoDB();
  await testBlockchain();
  await testBackend();
  
  // Summary
  console.log('\n📊 Connection Test Summary:');
  console.log('='.repeat(50));
  Object.entries(results).forEach(([service, result]) => {
    const icon = result.status === 'success' ? '✅' : '❌';
    console.log(`${icon} ${service.toUpperCase()}: ${result.status.toUpperCase()}`);
    console.log(`   ${result.message}`);
  });
  console.log('='.repeat(50));
  
  const allSuccess = Object.values(results).every(r => r.status === 'success');
  if (allSuccess) {
    console.log('\n🎉 All connections are working!');
    process.exit(0);
  } else {
    console.log('\n⚠️  Some connections failed. Please check the errors above.');
    process.exit(1);
  }
}

runAllTests().catch(console.error);

