import logger from './logger.js';

/**
 * Send OTP email via SendGrid when configured.
 * If SENDGRID_API_KEY is not set, logs OTP to server logs (dev-friendly, does not throw).
 * Does not break the app if mail is not configured.
 */
export async function sendEmailOTP(email, otp) {
  const apiKey = (process.env.SENDGRID_API_KEY || '').trim();
  const fromEmail = (process.env.SENDGRID_FROM_EMAIL || '').trim();

  if (!apiKey || !fromEmail) {
    logger.warn(`Mail not configured (SENDGRID_API_KEY/SENDGRID_FROM_EMAIL); EMAIL OTP for ${email}: ${otp}`);
    return { delivered: false, channel: 'log' };
  }

  logger.info(`Sending OTP email to ${email} via SendGrid (from: ${fromEmail})`);

  try {
    const sgMail = (await import('@sendgrid/mail')).default;
    sgMail.setApiKey(apiKey);

    const fromName = (process.env.SENDGRID_FROM_NAME || 'DRC Marketplace').trim();
    const from = fromName ? `${fromName} <${fromEmail}>` : fromEmail;

    const msg = {
      to: email,
      from,
      subject: 'Your DRC Marketplace OTP',
      text: `Your OTP is ${otp}. It is valid for a few minutes. Do not share it.`,
      html: `
        <div style="font-family: Arial, sans-serif;">
          <h2>DRC Marketplace Verification</h2>
          <p>Your OTP is:</p>
          <p style="font-size: 24px; font-weight: bold; color: #2563eb;">${otp}</p>
          <p>This code is valid for a few minutes. Do not share it with anyone.</p>
        </div>
      `,
    };

    await sgMail.send(msg);

    logger.info(`OTP email sent successfully to ${email}`);
    return { delivered: true, channel: 'sendgrid' };
  } catch (error) {
    const status = error.response?.statusCode;
    const body = error.response?.body;
    const errMsg = body?.errors?.[0]?.message || body?.message || error.message;

    logger.error('SendGrid error:', {
      status,
      message: errMsg,
      fullBody: process.env.NODE_ENV !== 'production' ? body : undefined,
    });

    if (status === 403) {
      logger.warn(
        'SendGrid 403: Verify your sender email in SendGrid dashboard. ' +
        'Go to Settings > Sender Authentication and verify SENDGRID_FROM_EMAIL: ' + fromEmail
      );
    }
    if (status === 401) {
      logger.warn('SendGrid 401: Check that SENDGRID_API_KEY is valid and has "Mail Send" permission.');
    }

    // Do not throw: allow signup flow to continue; OTP may still be in logs or user can retry
    return { delivered: false, channel: 'error', status, message: errMsg };
  }
}
