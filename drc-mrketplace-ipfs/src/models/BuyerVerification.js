import mongoose from 'mongoose';

const buyerVerificationSchema = new mongoose.Schema({
  buyerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  drcId: {
    type: String,
    required: true,
    index: true,
  },
  verifiedName: {
    type: String,
    required: true,
    trim: true,
  },
  verifiedEmail: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
  },
  isVerified: {
    type: Boolean,
    default: false,
    index: true,
  },
  verifiedAt: {
    type: Date,
    default: Date.now,
  },
  expiresAt: {
    type: Date,
    // Verification expires after 24 hours
    default: function() {
      return new Date(Date.now() + 24 * 60 * 60 * 1000);
    },
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
}, {
  timestamps: true,
});

// Compound index for efficient queries
buyerVerificationSchema.index({ buyerId: 1, drcId: 1, isVerified: 1 });
buyerVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Method to check if verification is valid
buyerVerificationSchema.methods.isValid = function() {
  return this.isVerified && new Date() < this.expiresAt;
};

export default mongoose.model('BuyerVerification', buyerVerificationSchema);
