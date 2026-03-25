import dotenv from 'dotenv';
import { connectDB } from './src/config/database.js';
import DRC from './src/models/DRC.js';
import User from './src/models/User.js';

dotenv.config();

async function createTestDRC() {
  try {
    // Connect to database
    await connectDB();
    
    // Get user by ID
    const userId = '694bbd36e2fe8cb53d7d4c61';
    const user = await User.findById(userId);
    
    if (!user) {
      console.error('User not found!');
      process.exit(1);
    }
    
    console.log(`Creating DRC for user: ${user.email}`);
    
    // Check if DRC already exists
    const existingDRC = await DRC.findOne({ drcId: 'DRC-001' });
    if (existingDRC) {
      // Update owner if needed
      if (existingDRC.currentOwner.toString() !== userId) {
        existingDRC.currentOwner = user._id;
        existingDRC.appUserId = user._id;
        existingDRC.status = 'approved-l2';
        await existingDRC.save();
        console.log('DRC-001 updated and assigned to user');
      } else {
        console.log('DRC-001 already exists and is owned by this user');
      }
      process.exit(0);
    }
    
    // Create new DRC
    const drc = new DRC({
      drcId: 'DRC-001',
      appUserId: user._id,
      currentOwner: user._id,
      status: 'approved-l2',
      zone: 'Residential',
      fsi: 2.5,
      area: 1000,
      location: 'City Center',
      ipfsHash: 'QmTest123',
      transactions: [{
        type: 'created',
        timestamp: new Date(),
      }],
    });
    
    await drc.save();
    console.log('✅ DRC-001 created successfully!');
    console.log('You can now list it using the /api/drc/list endpoint');
    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

createTestDRC();


