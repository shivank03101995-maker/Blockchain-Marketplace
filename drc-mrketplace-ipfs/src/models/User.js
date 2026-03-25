import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
    minlength: 8,
    select: false, // Don't return password by default
  },
  role: {
    type: String,
    required: true,
    enum: ['citizen', 'developer', 'authority', 'registrar'],
  },
  level: {
    type: String,
    enum: ['L1', 'L2'],
    required: function() {
      return this.role === 'authority';
    },
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  phone: {
    type: String,
    trim: true,
  },
  emailVerified: {
    type: Boolean,
    default: false,
    index: true,
  },
  phoneVerified: {
    type: Boolean,
    default: false,
    index: true,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  // KYC (Know Your Customer) fields
  kyc: {
    status: {
      type: String,
      enum: ['pending', 'submitted', 'under_review', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectionReason: {
      type: String,
      default: null,
    },
    // KYC Documents stored on IPFS
    documents: {
      identityProof: {
        type: String, // IPFS hash
        default: null,
      },
      addressProof: {
        type: String, // IPFS hash
        default: null,
      },
      panCard: {
        type: String, // IPFS hash (for Indian users)
        default: null,
      },
      aadhaarCard: {
        type: String, // IPFS hash (for Indian users)
        default: null,
      },
      additionalDocuments: [{
        name: String,
        ipfsHash: String,
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      }],
    },
  },
  // Profile information
  profile: {
    address: {
      type: String,
      default: '',
    },
    city: {
      type: String,
      default: '',
    },
    state: {
      type: String,
      default: '',
    },
    pincode: {
      type: String,
      default: '',
    },
    dateOfBirth: {
      type: Date,
      default: null,
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other', 'prefer_not_to_say'],
      default: null,
    },
    profilePicture: {
      type: String, // IPFS hash
      default: null,
    },
  },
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

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_ROUNDS || 12));
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Remove password from JSON output
userSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

export default mongoose.model('User', userSchema);


