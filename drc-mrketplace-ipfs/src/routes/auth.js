import express from 'express';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import User from '../models/User.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { authLimiter, otpLimiter, validateRequest } from '../middleware/security.js';
import { uploadFileBuffer } from '../services/ipfsService.js';
import Joi from 'joi';
import logger from '../utils/logger.js';
import OtpSession from '../models/OtpSession.js';
import { generateNumericOtp, hashOtp, normalizeEmail, normalizePhone, verifyOtp } from '../utils/otp.js';
import { sendSmsOtp } from '../services/notificationService.js';
import { sendEmailOTP } from '../utils/mailService.js';

// Multer for image uploads (profile picture)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit for profile pictures
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  },
});

// Multer for KYC document uploads
const uploadKycDocument = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/jpg',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PDF, Word, or image files are allowed'), false);
    }
  },
});


const router = express.Router();

// Read at request time so dotenv has already loaded (module load runs before dotenv.config() in server.js)
function getBypassOtp() {
  const v = (process.env.BYPASS_OTP || '').trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}
function getBypassOtpCode() {
  return (process.env.BYPASS_OTP_CODE || '123456').trim();
}

// Validation schemas
const signupSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(8).required(),
  role: Joi.string().valid('citizen', 'developer', 'authority', 'registrar').required(),
  level: Joi.string().valid('L1', 'L2').when('role', {
    is: 'authority',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
  name: Joi.string().required(),
  phone: Joi.string().required(),
  otpSessionId: Joi.string().optional(), // Required when getBypassOtp() is false
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
  otpSessionId: Joi.string().optional(), // Optional for backward compatibility, but required for OTP flow
  emailOtp: Joi.string().length(6).optional(),
  phoneOtp: Joi.string().length(6).optional(),
});

const requestLoginOtpSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

const requestOtpSchema = Joi.object({
  email: Joi.string().email().required(),
  phone: Joi.string().min(8).max(20).required(),
});

const verifyOtpSchema = Joi.object({
  otpSessionId: Joi.string().required(),
  emailOtp: Joi.string().length(6).required(),
  phoneOtp: Joi.string().length(6).required(),
});

const OTP_TTL_MINUTES = parseInt(process.env.OTP_TTL_MINUTES || 10, 10);
const OTP_MAX_ATTEMPTS = parseInt(process.env.OTP_MAX_ATTEMPTS || 5, 10);

/**
 * POST /auth/signup/request-otp
 * Creates an OTP session and sends OTP to email + phone.
 */
router.post('/signup/request-otp', otpLimiter, validateRequest(requestOtpSchema), async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const phone = normalizePhone(req.body.phone);

    // If user already exists, block signup OTP
    const existingByEmail = await User.findOne({ email });
    if (existingByEmail) {
      return res.status(400).json({ success: false, message: 'User already exists with this email' });
    }
    const existingByPhone = await User.findOne({ phone });
    if (existingByPhone) {
      return res.status(400).json({ success: false, message: 'User already exists with this phone number' });
    }

    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);
    const emailOtp = getBypassOtp() ? getBypassOtpCode() : generateNumericOtp(6);
    const verifyServiceSid = (process.env.VERIFY_SERVICE_SID || '').trim();
    const useVerifyService = !getBypassOtp() && Boolean(verifyServiceSid && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
    const phoneOtp = useVerifyService ? null : (getBypassOtp() ? getBypassOtpCode() : generateNumericOtp(6));

    const session = await OtpSession.create({
      purpose: 'signup',
      email,
      phone,
      emailOtpHash: await hashOtp(emailOtp),
      phoneOtpHash: useVerifyService ? 'VERIFY_SERVICE' : await hashOtp(phoneOtp),
      expiresAt,
    });

    let emailFulfilled = false;
    let smsFulfilled = false;

    if (!getBypassOtp()) {
      const [emailResult, smsResult] = await Promise.allSettled([
        sendEmailOTP(email, emailOtp),
        sendSmsOtp({ to: phone, otp: phoneOtp }),
      ]);
      if (smsResult.status === 'fulfilled' && smsResult.value?.verificationSid) {
        session.twilioVerificationSid = smsResult.value.verificationSid;
        await session.save();
      }
      emailFulfilled = emailResult.status === 'fulfilled' && emailResult.value?.delivered;
      smsFulfilled = smsResult.status === 'fulfilled' && smsResult.value?.delivered;
      if (emailResult.status === 'rejected') logger.error('OTP email promise rejected:', emailResult.reason);
      else if (!emailFulfilled && emailResult.value?.message) logger.warn('OTP email not delivered:', emailResult.value.message);
      if (smsResult.status === 'rejected') logger.error('OTP SMS promise rejected:', smsResult.reason);
      else if (!smsFulfilled && smsResult.value?.message) logger.warn('OTP SMS not delivered:', smsResult.value.message);
      if (process.env.NODE_ENV !== 'production' && (!emailFulfilled || !smsFulfilled)) {
        logger.info(`[DEV] OTPs for testing - Email: ${emailOtp}, Phone: ${useVerifyService ? 'Twilio Verify' : phoneOtp}`);
      }
    }

    res.json({
      success: true,
      message: getBypassOtp() ? `Use bypass code (${getBypassOtpCode()}) in both OTP fields. No email/SMS sent.` : 'OTP sent successfully',
      data: {
        otpSessionId: session._id.toString(),
        expiresAt: session.expiresAt,
        emailSent: emailFulfilled,
        smsSent: smsFulfilled,
      },
    });
  } catch (error) {
    logger.error('Request signup OTP error:', error);
    res.status(500).json({
      success: false,
      message: 'Error sending OTP',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * POST /auth/signup/verify-otp
 * Verifies OTP for both email + phone.
 */
router.post('/signup/verify-otp', otpLimiter, validateRequest(verifyOtpSchema), async (req, res) => {
  try {
    const { otpSessionId, emailOtp, phoneOtp } = req.body;
    const session = await OtpSession.findById(otpSessionId);

    if (!session) {
      return res.status(404).json({ success: false, message: 'OTP session not found' });
    }
    if (session.isExpired()) {
      return res.status(400).json({ success: false, message: 'OTP session expired' });
    }

    const normEmailOtpSignup = String(emailOtp ?? '').trim();
    const normPhoneOtpSignup = String(phoneOtp ?? '').trim();
    if (getBypassOtp() && normEmailOtpSignup === getBypassOtpCode() && normPhoneOtpSignup === getBypassOtpCode()) {
      session.emailVerifiedAt = new Date();
      session.phoneVerifiedAt = new Date();
      await session.save();
      return res.json({
        success: true,
        message: 'OTP verified successfully',
        data: {
          otpSessionId: session._id.toString(),
          emailVerified: true,
          phoneVerified: true,
          fullyVerified: true,
          expiresAt: session.expiresAt,
        },
      });
    }

    if ((session.emailAttempts || 0) >= OTP_MAX_ATTEMPTS || (session.phoneAttempts || 0) >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({ success: false, message: 'Too many invalid attempts. Please request a new OTP.' });
    }

    // Verify email OTP (always uses our hash)
    const emailOk = await verifyOtp(emailOtp, session.emailOtpHash);
    
    // Verify phone OTP: use Twilio Verify Service if available, otherwise use our hash
    let phoneOk = false;
    if (session.twilioVerificationSid) {
      // Verify using Twilio Verify Service API
      try {
        const twilioMod = await import('twilio');
        const client = twilioMod.default(
          (process.env.TWILIO_ACCOUNT_SID || '').trim(),
          (process.env.TWILIO_AUTH_TOKEN || '').trim()
        );
        const verifyServiceSid = (process.env.VERIFY_SERVICE_SID || '').trim();
        
        if (verifyServiceSid) {
          const verificationCheck = await client.verify.v2
            .services(verifyServiceSid)
            .verificationChecks
            .create({
              to: session.phone,
              code: phoneOtp,
            });
          
          phoneOk = verificationCheck.status === 'approved';
          if (phoneOk) {
            logger.info(`Phone OTP verified via Twilio Verify Service for ${session.phone}`);
          } else {
            logger.warn(`Phone OTP verification failed via Twilio Verify Service: ${verificationCheck.status}`);
          }
        } else {
          // Fallback to our hash if Verify Service SID missing
          logger.warn('Twilio Verification SID stored but VERIFY_SERVICE_SID env var missing. Falling back to hash verification.');
          phoneOk = await verifyOtp(phoneOtp, session.phoneOtpHash);
        }
      } catch (verifyError) {
        logger.error('Twilio Verify Service verification error:', verifyError);
        // Fallback to our hash verification
        phoneOk = await verifyOtp(phoneOtp, session.phoneOtpHash);
      }
    } else {
      // Use our hash-based verification (manual SMS or no Verify Service)
      phoneOk = await verifyOtp(phoneOtp, session.phoneOtpHash);
    }

    if (!emailOk) session.emailAttempts += 1;
    if (!phoneOk) session.phoneAttempts += 1;

    if (emailOk && !session.emailVerifiedAt) session.emailVerifiedAt = new Date();
    if (phoneOk && !session.phoneVerifiedAt) session.phoneVerifiedAt = new Date();

    await session.save();

    res.json({
      success: true,
      message: session.isFullyVerified() ? 'OTP verified successfully' : 'OTP verification partial',
      data: {
        otpSessionId: session._id.toString(),
        emailVerified: Boolean(session.emailVerifiedAt),
        phoneVerified: Boolean(session.phoneVerifiedAt),
        fullyVerified: session.isFullyVerified(),
        expiresAt: session.expiresAt,
      },
    });
  } catch (error) {
    logger.error('Verify signup OTP error:', error);
    res.status(500).json({
      success: false,
      message: 'Error verifying OTP',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * POST /auth/signup
 * User registration (App layer - no blockchain)
 */
router.post('/signup', authLimiter, validateRequest(signupSchema), async (req, res) => {
  try {
    const { email, password, role, level, name, phone, otpSessionId } = req.body;
    const normEmail = normalizeEmail(email);
    const normPhone = normalizePhone(phone);

    // Check if user already exists
    const existingUser = await User.findOne({ email: normEmail });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this email',
      });
    }
    const existingPhone = await User.findOne({ phone: normPhone });
    if (existingPhone) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this phone number',
      });
    }

    // Validate authority level
    if (role === 'authority' && !level) {
      return res.status(400).json({
        success: false,
        message: 'Authority users must specify a level (L1 or L2)',
      });
    }

    // Require OTP session verified for both email & phone (unless getBypassOtp() is set)
    if (!getBypassOtp()) {
      if (!otpSessionId) {
        return res.status(400).json({
          success: false,
          code: 'OTP_SESSION_REQUIRED',
          message: 'OTP session required. Please request and verify OTP before signup.',
        });
      }
      const session = await OtpSession.findById(otpSessionId);
      if (!session) {
        return res.status(400).json({
          success: false,
          code: 'OTP_SESSION_REQUIRED',
          message: 'OTP session required. Please request and verify OTP before signup.',
        });
      }
      if (!session.isFullyVerified()) {
        return res.status(400).json({
          success: false,
          code: 'OTP_NOT_VERIFIED',
          message: 'Please verify OTP for both email and phone before creating account.',
        });
      }
      if (normalizeEmail(session.email) !== normEmail || normalizePhone(session.phone) !== normPhone) {
        return res.status(400).json({
          success: false,
          code: 'OTP_MISMATCH',
          message: 'Email/phone does not match verified OTP session.',
        });
      }
    }

    // Create user
    const user = new User({
      email: normEmail,
      password,
      role,
      level: role === 'authority' ? level : undefined,
      name,
      phone: normPhone,
      emailVerified: true,
      phoneVerified: true,
    });

    await user.save();
    if (!getBypassOtp() && otpSessionId) {
      await OtpSession.deleteOne({ _id: otpSessionId });
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRY || '24h' }
    );

    logger.info(`New user registered: ${user.email} with role ${user.role}`);

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      data: {
        user: user.toJSON(),
        token,
      },
    });
  } catch (error) {
    logger.error('Signup error:', error);
    res.status(500).json({
      success: false,
      message: 'Error registering user',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * POST /auth/login/request-otp
 * Request OTP for login (after password verification)
 */
router.post('/login/request-otp', otpLimiter, validateRequest(requestLoginOtpSchema), async (req, res) => {
  try {
    const { email, password } = req.body;
    const normEmail = normalizeEmail(email);

    // Find user and verify password first
    const user = await User.findOne({ email: normEmail }).select('+password');
    
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is inactive. Please contact administrator.',
      });
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // Password verified, now create OTP session (and send OTP only when not bypassing)
    const phone = user.phone || '';
    if (!getBypassOtp() && !phone) {
      return res.status(400).json({
        success: false,
        message: 'Phone number not found. Please contact administrator.',
      });
    }

    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);
    const emailOtp = getBypassOtp() ? getBypassOtpCode() : generateNumericOtp(6);
    const verifyServiceSid = (process.env.VERIFY_SERVICE_SID || '').trim();
    const useVerifyService = !getBypassOtp() && Boolean(verifyServiceSid && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
    const phoneOtp = useVerifyService ? null : (getBypassOtp() ? getBypassOtpCode() : generateNumericOtp(6));

    const session = await OtpSession.create({
      purpose: 'login',
      email: normEmail,
      phone: phone || 'bypass',
      emailOtpHash: await hashOtp(emailOtp),
      phoneOtpHash: useVerifyService ? 'VERIFY_SERVICE' : await hashOtp(phoneOtp),
      expiresAt,
    });

    let emailFulfilled = false;
    let smsFulfilled = false;

    if (!getBypassOtp()) {
      const [emailResult, smsResult] = await Promise.allSettled([
        sendEmailOTP(normEmail, emailOtp),
        sendSmsOtp({ to: phone, otp: phoneOtp }),
      ]);
      if (smsResult.status === 'fulfilled' && smsResult.value?.verificationSid) {
        session.twilioVerificationSid = smsResult.value.verificationSid;
        await session.save();
      }
      emailFulfilled = emailResult.status === 'fulfilled' && emailResult.value?.delivered;
      smsFulfilled = smsResult.status === 'fulfilled' && smsResult.value?.delivered;
      if (emailResult.status === 'rejected') logger.error('Login OTP email promise rejected:', emailResult.reason);
      else if (!emailFulfilled && emailResult.value?.message) logger.warn('Login OTP email not delivered:', emailResult.value.message);
      if (smsResult.status === 'rejected') logger.error('Login OTP SMS promise rejected:', smsResult.reason);
      else if (!smsFulfilled && smsResult.value?.message) logger.warn('Login OTP SMS not delivered:', smsResult.value.message);
      if (process.env.NODE_ENV !== 'production' && (!emailFulfilled || !smsFulfilled)) {
        logger.info(`[DEV] Login OTPs for testing - Email: ${emailOtp}, Phone: ${useVerifyService ? 'Twilio Verify' : phoneOtp}`);
      }
    }

    res.json({
      success: true,
      message: getBypassOtp() ? `Use bypass code (${getBypassOtpCode()}) in both OTP fields. No email/SMS sent.` : 'OTP sent successfully. Please check your email and phone.',
      data: {
        otpSessionId: session._id.toString(),
        expiresAt: session.expiresAt,
        emailSent: emailFulfilled,
        smsSent: smsFulfilled,
      },
    });
  } catch (error) {
    logger.error('Request login OTP error:', error);
    res.status(500).json({
      success: false,
      message: 'Error sending OTP',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * POST /auth/login/verify-otp
 * Verify OTP for login
 */
router.post('/login/verify-otp', otpLimiter, validateRequest(verifyOtpSchema), async (req, res) => {
  try {
    const { otpSessionId, emailOtp, phoneOtp } = req.body;
    const session = await OtpSession.findById(otpSessionId);

    if (!session) {
      return res.status(404).json({ success: false, message: 'OTP session not found' });
    }
    if (session.purpose !== 'login') {
      return res.status(400).json({ success: false, message: 'Invalid OTP session purpose' });
    }
    if (session.isExpired()) {
      return res.status(400).json({ success: false, message: 'OTP session expired' });
    }

    const normEmailOtp = String(emailOtp ?? '').trim();
    const normPhoneOtp = String(phoneOtp ?? '').trim();
    if (getBypassOtp() && normEmailOtp === getBypassOtpCode() && normPhoneOtp === getBypassOtpCode()) {
      session.emailVerifiedAt = new Date();
      session.phoneVerifiedAt = new Date();
      await session.save();
      return res.json({
        success: true,
        message: 'OTP verified successfully',
        data: {
          emailVerified: true,
          phoneVerified: true,
          fullyVerified: true,
        },
      });
    }

    if ((session.emailAttempts || 0) >= OTP_MAX_ATTEMPTS || (session.phoneAttempts || 0) >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({ success: false, message: 'Too many invalid attempts. Please request a new OTP.' });
    }

    // Verify email OTP
    const emailOk = await verifyOtp(emailOtp, session.emailOtpHash);
    
    // Verify phone OTP: use Twilio Verify Service if available, otherwise use our hash
    let phoneOk = false;
    if (session.twilioVerificationSid) {
      try {
        const twilioMod = await import('twilio');
        const client = twilioMod.default(
          (process.env.TWILIO_ACCOUNT_SID || '').trim(),
          (process.env.TWILIO_AUTH_TOKEN || '').trim()
        );
        const verifyServiceSid = (process.env.VERIFY_SERVICE_SID || '').trim();
        
        if (verifyServiceSid) {
          const verificationCheck = await client.verify.v2
            .services(verifyServiceSid)
            .verificationChecks
            .create({
              to: session.phone,
              code: phoneOtp,
            });
          
          phoneOk = verificationCheck.status === 'approved';
          if (phoneOk) {
            logger.info(`Login phone OTP verified via Twilio Verify Service for ${session.phone}`);
          } else {
            logger.warn(`Login phone OTP verification failed via Twilio Verify Service: ${verificationCheck.status}`);
          }
        } else {
          logger.warn('Twilio Verification SID stored but VERIFY_SERVICE_SID env var missing. Falling back to hash verification.');
          phoneOk = await verifyOtp(phoneOtp, session.phoneOtpHash);
        }
      } catch (verifyError) {
        logger.error('Twilio Verify Service verification error:', verifyError);
        phoneOk = await verifyOtp(phoneOtp, session.phoneOtpHash);
      }
    } else {
      phoneOk = await verifyOtp(phoneOtp, session.phoneOtpHash);
    }

    if (!emailOk) session.emailAttempts += 1;
    if (!phoneOk) session.phoneAttempts += 1;

    if (emailOk && !session.emailVerifiedAt) session.emailVerifiedAt = new Date();
    if (phoneOk && !session.phoneVerifiedAt) session.phoneVerifiedAt = new Date();

    await session.save();

    res.json({
      success: true,
      message: emailOk && phoneOk ? 'OTP verified successfully' : 'Partial verification',
      data: {
        emailVerified: emailOk,
        phoneVerified: phoneOk,
        fullyVerified: emailOk && phoneOk,
      },
    });
  } catch (error) {
    logger.error('Verify login OTP error:', error);
    res.status(500).json({
      success: false,
      message: 'Error verifying OTP',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * POST /auth/login
 * User login with OTP verification (App layer - no blockchain)
 */
router.post('/login', authLimiter, validateRequest(loginSchema), async (req, res) => {
  try {
    const { email, password, otpSessionId, emailOtp, phoneOtp } = req.body;
    const normEmail = normalizeEmail(email);

    // Find user and include password for comparison
    const user = await User.findOne({ email: normEmail }).select('+password');
    
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is inactive. Please contact administrator.',
      });
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // If OTP session ID provided, verify OTP
    if (otpSessionId) {
      if (!emailOtp || !phoneOtp) {
        return res.status(400).json({
          success: false,
          message: 'OTP session provided but OTPs missing. Please verify OTP first.',
        });
      }

      const session = await OtpSession.findById(otpSessionId);
      if (!session) {
        return res.status(400).json({
          success: false,
          message: 'OTP session not found',
        });
      }
      if (session.purpose !== 'login') {
        return res.status(400).json({
          success: false,
          message: 'Invalid OTP session purpose',
        });
      }
      if (normalizeEmail(session.email) !== normEmail) {
        return res.status(400).json({
          success: false,
          message: 'Email does not match OTP session',
        });
      }
      if (!session.isFullyVerified()) {
        return res.status(400).json({
          success: false,
          message: 'OTP not fully verified. Please verify OTP for both email and phone.',
        });
      }

      // Cleanup OTP session after successful login
      await OtpSession.deleteOne({ _id: session._id });
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRY || '24h' }
    );

    logger.info(`User logged in: ${user.email}${otpSessionId ? ' (with OTP verification)' : ''}`);

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: user.toJSON(),
        token,
      },
    });
  } catch (error) {
    logger.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Error during login',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * GET /auth/me
 * Get current authenticated user (App layer - no blockchain)
 */
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    res.json({
      success: true,
      data: {
        user: user.toJSON(),
      },
    });
  } catch (error) {
    logger.error('Get user error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching user',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

const updateProfileSchema = Joi.object({
  name: Joi.string().trim().optional(),
  phone: Joi.string().trim().optional(),
  profile: Joi.object({
    address: Joi.string().trim().allow('').optional(),
    city: Joi.string().trim().allow('').optional(),
    state: Joi.string().trim().allow('').optional(),
    pincode: Joi.string().trim().allow('').optional(),
    dateOfBirth: Joi.date().allow(null).optional(),
    gender: Joi.string().valid('male', 'female', 'other', 'prefer_not_to_say').allow(null).optional(),
  }).optional(),
});

/**
 * PUT /auth/profile
 * Update user profile
 */
router.put('/profile', authenticate, validateRequest(updateProfileSchema), async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Update allowed fields
    if (req.body.name !== undefined) user.name = req.body.name.trim();
    if (req.body.phone !== undefined) user.phone = req.body.phone.trim();
    if (req.body.profile) {
      if (req.body.profile.address !== undefined) user.profile.address = req.body.profile.address;
      if (req.body.profile.city !== undefined) user.profile.city = req.body.profile.city;
      if (req.body.profile.state !== undefined) user.profile.state = req.body.profile.state;
      if (req.body.profile.pincode !== undefined) user.profile.pincode = req.body.profile.pincode;
      if (req.body.profile.dateOfBirth !== undefined) {
        user.profile.dateOfBirth = req.body.profile.dateOfBirth ? new Date(req.body.profile.dateOfBirth) : null;
      }
      if (req.body.profile.gender !== undefined) user.profile.gender = req.body.profile.gender;
    }

    await user.save();

    logger.info(`Profile updated for user: ${user.email}`);

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        user: user.toJSON(),
      },
    });
  } catch (error) {
    logger.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating profile',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * POST /auth/profile/upload-picture
 * Upload profile picture to IPFS
 */
router.post('/profile/upload-picture', authenticate, upload.single('picture'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No image file provided',
      });
    }

    const pictureHash = await uploadFileBuffer(req.file.buffer, { pin: true });

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    user.profile.profilePicture = pictureHash;
    await user.save();

    logger.info(`Profile picture uploaded for user: ${user.email}`);

    res.json({
      success: true,
      message: 'Profile picture uploaded successfully',
      data: {
        pictureHash,
        filename: req.file.originalname,
        size: req.file.size,
        mimetype: req.file.mimetype,
      },
    });
  } catch (error) {
    logger.error('Profile picture upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Error uploading profile picture',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * POST /auth/kyc/upload-document
 * Upload KYC document to IPFS
 */
router.post('/kyc/upload-document', authenticate, uploadKycDocument.single('document'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No document file provided',
      });
    }

    const { documentType } = req.body;
    const allowedTypes = ['identityProof', 'addressProof', 'panCard', 'aadhaarCard', 'additional'];
    
    if (!documentType || !allowedTypes.includes(documentType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid document type. Allowed: identityProof, addressProof, panCard, aadhaarCard, additional',
      });
    }

    const documentHash = await uploadFileBuffer(req.file.buffer, { pin: true });

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Store document hash only; KYC is submitted via POST /auth/kyc/submit when user clicks Submit
    // Do not change kyc.status here
    if (documentType === 'additional') {
      const { documentName } = req.body;
      user.kyc.documents.additionalDocuments.push({
        name: documentName || req.file.originalname,
        ipfsHash: documentHash,
        uploadedAt: new Date(),
      });
    } else {
      user.kyc.documents[documentType] = documentHash;
    }

    await user.save();

    logger.info(`KYC document uploaded for user: ${user.email}, type: ${documentType}`);

    res.json({
      success: true,
      message: 'KYC document uploaded successfully',
      data: {
        documentHash,
        documentType,
        filename: req.file.originalname,
        size: req.file.size,
        mimetype: req.file.mimetype,
        kycStatus: user.kyc.status,
      },
    });
  } catch (error) {
    logger.error('KYC document upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Error uploading KYC document',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * POST /auth/kyc/submit
 * Submit KYC for review. All mandatory documents must be uploaded first.
 * Mandatory: identityProof, addressProof, panCard, aadhaarCard
 */
router.post('/kyc/submit', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    if (user.kyc.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `KYC is already ${user.kyc.status}. Cannot submit again.`,
        data: { kycStatus: user.kyc.status },
      });
    }

    const docs = user.kyc?.documents || {};
    const missing = [];
    if (!docs.identityProof) missing.push('Identity Proof');
    if (!docs.addressProof) missing.push('Address Proof');
    if (!docs.panCard) missing.push('PAN Card');
    if (!docs.aadhaarCard) missing.push('Aadhaar Card');

    if (missing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'All mandatory KYC documents are required before submission.',
        code: 'KYC_MANDATORY_MISSING',
        data: { missing },
      });
    }

    user.kyc.status = 'submitted';
    user.kyc.submittedAt = new Date();
    await user.save();

    logger.info(`KYC submitted for user: ${user.email}`);

    res.json({
      success: true,
      message: 'KYC submitted successfully. It will be reviewed by the authority.',
      data: {
        kyc: user.kyc,
      },
    });
  } catch (error) {
    logger.error('KYC submit error:', error);
    res.status(500).json({
      success: false,
      message: 'Error submitting KYC',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * GET /auth/kyc/status
 * Get KYC status for current user
 */
router.get('/kyc/status', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('kyc');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    res.json({
      success: true,
      data: {
        kyc: user.kyc,
      },
    });
  } catch (error) {
    logger.error('Get KYC status error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching KYC status',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

export default router;


