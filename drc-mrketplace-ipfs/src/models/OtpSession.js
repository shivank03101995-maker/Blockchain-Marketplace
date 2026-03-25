import mongoose from 'mongoose';

/**
 * OTP session for signup verification (email + phone).
 * Stores ONLY hashes of OTPs and expires automatically via TTL index.
 */
const otpSessionSchema = new mongoose.Schema(
  {
    purpose: {
      type: String,
      required: true,
      enum: ['signup', 'login'],
      default: 'signup',
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    emailOtpHash: {
      type: String,
      required: true,
    },
    phoneOtpHash: {
      type: String,
      required: true,
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
    phoneVerifiedAt: {
      type: Date,
      default: null,
    },
    emailAttempts: {
      type: Number,
      default: 0,
    },
    phoneAttempts: {
      type: Number,
      default: 0,
    },
    resendCount: {
      type: Number,
      default: 0,
    },
    twilioVerificationSid: {
      type: String,
      default: null,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

otpSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

otpSessionSchema.methods.isExpired = function isExpired() {
  return new Date() > this.expiresAt;
};

otpSessionSchema.methods.isFullyVerified = function isFullyVerified() {
  return Boolean(this.emailVerifiedAt && this.phoneVerifiedAt) && !this.isExpired();
};

export default mongoose.model('OtpSession', otpSessionSchema);

