import mongoose from 'mongoose';

const drcSchema = new mongoose.Schema({
  drcId: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  appUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  currentOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  status: {
    type: String,
    enum: ['pending', 'approved-l1', 'approved-l2', 'listed', 'pending-purchase-approval', 'sold', 'suspended', 'redeemed', 'rejected'],
    default: 'pending',
    index: true,
  },
  purchaseRequestId: {
    type: String,
    index: true,
  },
  // Business fields
  zone: {
    type: String,
    required: true,
  },
  fsi: {
    type: Number,
    required: true,
  },
  area: {
    type: Number,
    required: true,
  },
  location: {
    type: String,
    required: true,
  },
  city: {
    type: String,
    default: '',
  },
  state: {
    type: String,
    default: '',
  },
  address: {
    type: String,
    default: '',
  },
  pincode: {
    type: String,
    default: '',
  },
  latitude: {
    type: Number,
    default: null,
  },
  longitude: {
    type: Number,
    default: null,
  },
  imageHash: {
    type: String,
    default: null,
    index: true,
  },
  documentHash: {
    type: String,
    default: null,
    index: true,
  },
  ipfsHash: {
    type: String,
    required: true,
  },
  // Listing information
  isListed: {
    type: Boolean,
    default: false,
    index: true,
  },
  listingType: {
    type: String,
    enum: ['sell', 'rent', 'lease'],
    index: true,
  },
  listedPrice: {
    type: Number,
  },
  lastSalePrice: {
    type: Number,
    index: true,
  },
  listedAt: {
    type: Date,
  },
  // For rent/lease: duration in months
  listingDuration: {
    type: Number,
  },
  // Transaction history
  transactions: [{
    type: {
      type: String,
      enum: ['created', 'listed', 'unlisted', 'bought', 'transferred', 'approved-l1', 'approved-l2', 'suspended', 'rejected', 'sent-back', 'purchase-requested', 'purchase-rejected', 'transfer-certificate-generated'],
    },
    from: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    to: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    price: Number,
    timestamp: {
      type: Date,
      default: Date.now,
    },
    txId: String, // Blockchain transaction ID
  }],
  // Blockchain metadata
  blockchainTxId: {
    type: String,
    index: true,
  },
  approvalTxId: {
    type: String,
    index: true,
  },
  // Transfer certificate information
  transferCertificate: {
    certificateId: {
      type: String,
      index: true,
    },
    generatedAt: Date,
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    certificateTxId: String,
    ipfsHash: String,
    status: {
      type: String,
      enum: ['pending', 'generated', 'issued'],
      default: 'pending',
    },
  },
  blockNumber: Number,
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
}, {
  timestamps: true,
});

// Indexes for efficient queries
drcSchema.index({ currentOwner: 1, status: 1 });
drcSchema.index({ isListed: 1, status: 1 });
drcSchema.index({ listingType: 1, isListed: 1 });
// Note: drcId index is already defined above with unique: true

export default mongoose.model('DRC', drcSchema);

