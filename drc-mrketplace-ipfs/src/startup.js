import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config();

console.log('🚀 Starting DRC Marketplace API...\n');

// Get environment variables to pass to child processes
const env = { ...process.env };

// Start API Server
console.log('📡 Starting API Server...');
const apiServer = spawn('node', ['src/server.js'], {
  stdio: 'inherit',
  shell: false,
  cwd: path.join(__dirname, '..'),
  env: env,
});

// Start Event Listener
console.log('👂 Starting Event Listener...');
const eventListener = spawn('node', ['src/services/eventListener.js'], {
  stdio: 'inherit',
  shell: false,
  cwd: path.join(__dirname, '..'),
  env: env,
});

// Handle process termination
const shutdown = () => {
  console.log('\n🛑 Shutting down services...');
  apiServer.kill();
  eventListener.kill();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Handle child process errors
apiServer.on('error', (error) => {
  console.error('❌ API Server error:', error);
});

eventListener.on('error', (error) => {
  console.error('❌ Event Listener error:', error);
});

// Handle child process exit
apiServer.on('exit', (code) => {
  if (code !== 0 && code !== null) {
    console.error(`❌ API Server exited with code ${code}`);
    shutdown();
  }
});

eventListener.on('exit', (code) => {
  if (code !== 0 && code !== null) {
    console.warn(`⚠️  Event Listener exited with code ${code}`);
    console.warn('⚠️  Event Listener is not required for API to function. API server will continue running.');
    // Don't shutdown - API server can run without event listener
  }
});

console.log('✅ Both services started!');
console.log('📝 API Server: http://localhost:' + (process.env.PORT || 3000));
console.log('👂 Event Listener: Running in background\n');
console.log('Press Ctrl+C to stop all services\n');

