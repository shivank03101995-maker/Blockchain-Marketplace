import bcrypt from 'bcryptjs';
import logger from './logger.js';

export function generateNumericOtp(length = 6) {
  const digits = '0123456789';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += digits[Math.floor(Math.random() * digits.length)];
  }
  return out;
}

export async function hashOtp(otp) {
  const saltRounds = parseInt(process.env.BCRYPT_ROUNDS || 12, 10);
  const salt = await bcrypt.genSalt(saltRounds);
  return bcrypt.hash(String(otp), salt);
}

export async function verifyOtp(otp, otpHash) {
  if (!otp || !otpHash) return false;
  return bcrypt.compare(String(otp), String(otpHash));
}

export function normalizeEmail(email) {
  return String(email || '').toLowerCase().trim();
}

/**
 * Normalizes phone numbers to E.164 format for Twilio.
 * - Strips spaces, dashes, parentheses
 * - Ensures + prefix for international format
 * - Auto-corrects common country code mistakes (e.g., +7905... -> +91905... for India)
 */
export function normalizePhone(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  
  // Strip all non-digit characters except leading +
  const hasPlus = raw.startsWith('+');
  const digits = raw.replace(/[^\d]/g, '');
  
  if (!digits) return '';
  
  // If no + prefix, add it
  let normalized = hasPlus ? `+${digits}` : `+${digits}`;
  
  // Auto-correct common mistakes:
  const original = normalized;
  
  // Case: +7905... (Russia +7 but number starts with 7/8/9) -> likely India +91
  // Example input: "7905135387" (10 digits) -> normalized to "+7905135387" (11 chars)
  // Should become: "+917905135387" (13 chars: +91 + all 10 digits)
  if (normalized.startsWith('+7')) {
    // Use the original digits (before adding +) to preserve all digits
    // If normalized is "+7905135387", digits is "7905135387" (10 digits)
    // We want to replace +7 with +91, keeping all 10 digits: +917905135387
    if (digits.length === 11 && digits.startsWith('7')) {
      // digits = "7905135387" (11 digits: 7 + 10 more)
      // Take everything after the first 7: "905135387" (9 digits) - WRONG!
      // Actually, we want all 10 digits after the country code
      // So: take digits starting from index 1: digits.substring(1) = "905135387" (9 digits) - still wrong!
      
      // Correct approach: if digits starts with "7" and has 11 digits total,
      // it means: country code "7" + 10-digit number
      // We want: country code "91" + same 10-digit number
      const mobileNumber = digits.substring(1); // Everything after the first "7"
      if (mobileNumber.length === 10 && /^[789]/.test(mobileNumber)) {
        normalized = `+91${mobileNumber}`;
        logger.info(`Phone number auto-corrected: ${original} -> ${normalized} (detected India +91, preserved all 10 digits)`);
      }
    }
    // If digits has 10 digits total and starts with 7, it's likely "7905135387" format
    // meaning: first 7 is mistaken country code, rest 9 digits are part of Indian number
    // But Indian numbers are 10 digits, so this case shouldn't happen with correct input
    else if (digits.length === 10 && digits.startsWith('7')) {
      // This means input was "7905135387" (10 digits), normalized to "+7905135387"
      // digits extracted = "7905135387" (10 digits)
      // We want: +91 + all 10 digits = +917905135387
      normalized = `+91${digits}`;
      logger.info(`Phone number auto-corrected: ${original} -> ${normalized} (detected India +91, using all ${digits.length} digits)`);
    }
  }
  // If no country code and starts with 0, remove leading 0 and assume India (+91)
  else if (!hasPlus && digits.startsWith('0') && digits.length >= 10) {
    normalized = `+91${digits.substring(1)}`;
  }
  // If no country code and 10 digits, assume India (+91)
  else if (!hasPlus && digits.length === 10) {
    normalized = `+91${digits}`;
  }
  
  return normalized;
}

