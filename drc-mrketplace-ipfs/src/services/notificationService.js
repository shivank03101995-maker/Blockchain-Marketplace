import logger from '../utils/logger.js';
import { normalizePhone } from '../utils/otp.js';

/**
 * Best-effort email sender.
 * - If SMTP env vars are configured, uses nodemailer.
 * - Otherwise logs OTP to server logs (dev-friendly) so the flow still works.
 */
export async function sendEmailOtp({ to, otp }) {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = process.env.SMTP_PORT;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || smtpUser;

  if (!smtpHost || !smtpPort || !smtpUser || !smtpPass || !from) {
    logger.warn(`SMTP not configured; EMAIL OTP for ${to}: ${otp}`);
    return { delivered: false, channel: 'log' };
  }

  // Lazy import so the server can run even if nodemailer isn't installed yet.
  const nodemailer = await import('nodemailer');
  const transporter = nodemailer.default.createTransport({
    host: smtpHost,
    port: parseInt(smtpPort, 10),
    secure: String(process.env.SMTP_SECURE || 'false') === 'true',
    auth: { user: smtpUser, pass: smtpPass },
  });

  await transporter.sendMail({
    from,
    to,
    subject: 'Your DRC Marketplace OTP',
    text: `Your OTP is: ${otp}\nIt expires soon. Do not share it with anyone.`,
  });

  return { delivered: true, channel: 'smtp' };
}

/**
 * Best-effort SMS sender via Twilio.
 * - If VERIFY_SERVICE_SID is configured, uses Twilio Verify Service (recommended - handles OTP generation automatically).
 * - Otherwise falls back to manual SMS via Twilio Messages API (if TWILIO_PHONE_NUMBER is set).
 * - If neither is configured, logs OTP to server logs (dev-friendly, does not throw).
 * Does not break the app if Twilio is not configured.
 * @param {string} to - Phone number to send OTP to
 * @param {string|null} otp - OTP code (null if using Verify Service, which generates its own)
 */
export async function sendSmsOtp({ to, otp = null }) {
  const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const token = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const verifyServiceSid = (process.env.VERIFY_SERVICE_SID || '').trim();
  
  // Normalize phone number using the utility function (handles country code auto-correction)
  const normalizedTo = normalizePhone(to);
  
  if (!normalizedTo || !normalizedTo.startsWith('+')) {
    logger.warn(`Invalid phone number format: ${to}. Expected format: +91XXXXXXXXXX (with country code)`);
    return { delivered: false, channel: 'error', message: 'Invalid phone number format' };
  }

  if (!sid || !token) {
    logger.warn(`Twilio not configured (TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN); SMS OTP for ${normalizedTo}: ${otp}`);
    return { delivered: false, channel: 'log' };
  }

  // Option 1: Use Twilio Verify Service (recommended - better phone validation and delivery)
  if (verifyServiceSid) {
    logger.info(`Sending OTP SMS to ${normalizedTo} via Twilio Verify Service`);
    
    try {
      const twilioMod = await import('twilio');
      const client = twilioMod.default(sid, token);

      // Twilio Verify Service generates and sends OTP automatically
      // It handles phone number validation better than manual SMS
      const verification = await client.verify.v2.services(verifyServiceSid)
        .verifications
        .create({
          to: normalizedTo,
          channel: 'sms',
        });

      logger.info(`OTP SMS sent successfully via Twilio Verify Service to ${normalizedTo} (Verification SID: ${verification.sid}, Status: ${verification.status})`);
      return { 
        delivered: true, 
        channel: 'twilio-verify', 
        verificationSid: verification.sid,
        status: verification.status,
        // Note: With Verify Service, Twilio generates the OTP code
        // We'll verify it using Verify Service API in the verify endpoint
      };
    } catch (error) {
      const status = error.status || error.code;
      const errMsg = error.message || String(error);

      logger.error('Twilio Verify Service error:', {
        status,
        message: errMsg,
        to: normalizedTo,
        fullError: process.env.NODE_ENV !== 'production' ? error : undefined,
      });

      if (status === 400) {
        if (error.code === 60200) {
          logger.warn(`Twilio 60200: Invalid phone number format. Verify Service requires E.164 format (e.g., +917905135387)`);
        } else if (error.code === 60203) {
          logger.warn(`Twilio 60203: Max verification attempts reached for this phone number.`);
        }
      }

      // Fall back to manual SMS if Verify Service fails (only if we have an OTP to send)
      if (otp) {
        logger.info('Falling back to manual SMS sending...');
        return await sendSmsOtpManual({ to: normalizedTo, otp, sid, token });
      } else {
        logger.error('Twilio Verify Service failed and no OTP provided for fallback');
        return { delivered: false, channel: 'error', message: 'Verify Service failed' };
      }
    }
  }

  // Option 2: Fall back to manual SMS (if VERIFY_SERVICE_SID not set)
  // Only works if OTP is provided
  if (!otp) {
    logger.warn('No OTP provided and Verify Service not configured. Cannot send SMS.');
    return { delivered: false, channel: 'log', message: 'No OTP provided' };
  }
  return await sendSmsOtpManual({ to: normalizedTo, otp, sid, token });
}

/**
 * Manual SMS sending via Twilio Messages API (fallback when Verify Service not available).
 */
async function sendSmsOtpManual({ to, otp, sid, token }) {
  const from = (process.env.TWILIO_PHONE_NUMBER || process.env.TWILIO_FROM_NUMBER || '').trim();
  
  if (!from) {
    logger.warn(`Twilio phone number not configured (TWILIO_PHONE_NUMBER); SMS OTP for ${to}: ${otp}`);
    return { delivered: false, channel: 'log' };
  }

  const normalizedFrom = normalizePhone(from);
  
  if (!normalizedFrom || !normalizedFrom.startsWith('+')) {
    logger.warn(`Invalid Twilio from number format: ${from}. Expected format: +1XXXXXXXXXX`);
    return { delivered: false, channel: 'error', message: 'Invalid Twilio from number format' };
  }

  logger.info(`Sending OTP SMS to ${to} via Twilio Messages API (from: ${normalizedFrom})`);

  try {
    const twilioMod = await import('twilio');
    const client = twilioMod.default(sid, token);

    const message = await client.messages.create({
      body: `Your DRC Marketplace OTP is: ${otp}. Valid for a few minutes. Do not share.`,
      from: normalizedFrom,
      to,
    });

    logger.info(`OTP SMS sent successfully to ${to} (Twilio SID: ${message.sid})`);
    return { delivered: true, channel: 'twilio-sms', messageSid: message.sid };
  } catch (error) {
    const status = error.status || error.code;
    const errMsg = error.message || String(error);

    logger.error('Twilio SMS error:', {
      status,
      message: errMsg,
      to,
      from: normalizedFrom,
      fullError: process.env.NODE_ENV !== 'production' ? error : undefined,
    });

    if (status === 400) {
      if (error.code === 21211) {
        logger.warn(`Twilio 21211: Invalid phone number format. Ensure phone numbers include country code (e.g., +91XXXXXXXXXX for India)`);
      } else if (error.code === 21265) {
        logger.warn(`Twilio 21265: Phone number appears to be a short code or invalid format. Indian numbers should be +91 followed by 10 digits (e.g., +917905135387)`);
      } else {
        logger.warn(`Twilio 400: Invalid phone number. Error code: ${error.code}`);
      }
    }
    if (status === 401 || error.code === 20003) {
      logger.warn('Twilio 401/20003: Check that TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are correct.');
    }
    if (status === 403 || error.code === 20008) {
      logger.warn('Twilio 403/20008: Your Twilio account may not have permission to send SMS, or the from number is not verified.');
    }

    // Do not throw: allow signup flow to continue; OTP may still be in logs or user can retry
    return { delivered: false, channel: 'error', status, message: errMsg };
  }
}

