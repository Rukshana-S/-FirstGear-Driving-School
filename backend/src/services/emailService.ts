import nodemailer from 'nodemailer';
import { env } from '../config/env';

export interface EmailSendResult {
  sent: boolean;
  reason?: string;
}

export function buildAccountSetupEmailTemplate(params: {
  recipientName: string;
  roleLabel: 'Instructor' | 'Learner';
  setupUrl: string;
  expiresHours?: number;
}): { subject: string; text: string; html: string } {
  const hours = params.expiresHours ?? 24;
  const subject = `Welcome to FirstGear — Set Up Your ${params.roleLabel} Password`;

  const roleDescription =
    params.roleLabel === 'Instructor'
      ? 'access your schedule, assigned learners, and attendance tools'
      : 'view your course progress, bookings, payments, and licence tracking';

  const text = [
    `Hello ${params.recipientName},`,
    '',
    `Your FirstGear Driving School ${params.roleLabel} account has been created.`,
    `Please set up your password within ${hours} hours using the link below:`,
    '',
    params.setupUrl,
    '',
    'If you did not expect this invitation, please contact your FirstGear administrator.',
    '',
    'Regards,',
    'FirstGear Driving School',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; background-color: #FFF7E6; padding: 24px; color: #2D3A47;">
      <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 28px;">
        <h2 style="margin: 0 0 12px; color: #2D3A47;">Welcome to FirstGear</h2>
        <p style="margin: 0 0 14px; font-size: 14px; line-height: 1.6;">
          Hello <strong>${params.recipientName}</strong>,
        </p>
        <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.6;">
          Your <strong>${params.roleLabel}</strong> account has been created. Click the button below to set up your password and ${roleDescription}.
        </p>
        <p style="margin: 0 0 20px;">
          <a href="${params.setupUrl}"
             style="display: inline-block; background-color: #B46A72; color: #FFFFFF; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 8px;">
            Set Up Password
          </a>
        </p>
        <p style="margin: 0 0 10px; font-size: 12px; color: #64748B;">
          This link expires in ${hours} hours. If the button does not work, copy and paste this URL into your browser:
        </p>
        <p style="margin: 0 0 18px; font-size: 12px; word-break: break-all; color: #2D3A47;">
          ${params.setupUrl}
        </p>
        <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 18px 0;" />
        <p style="margin: 0; font-size: 12px; color: #64748B;">
          FirstGear Driving School Management System
        </p>
      </div>
    </div>
  `;

  return { subject, text, html };
}

export async function sendAccountSetupEmail(params: {
  to: string;
  recipientName: string;
  roleLabel: 'Instructor' | 'Learner';
  setupToken: string;
}): Promise<EmailSendResult> {
  if (!env.smtp) {
    return {
      sent: false,
      reason: 'SMTP_HOST, SMTP_USER, and SMTP_PASS are not configured in backend/.env.',
    };
  }

  const setupUrl = `${env.clientUrl}/setup-password?token=${encodeURIComponent(
    params.setupToken
  )}`;
  const template = buildAccountSetupEmailTemplate({
    recipientName: params.recipientName,
    roleLabel: params.roleLabel,
    setupUrl,
  });

  try {
    const transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
    });

    await transporter.sendMail({
      from: env.smtp.from,
      to: params.to,
      subject: template.subject,
      text: template.text,
      html: template.html,
    });

    return { sent: true };
  } catch (err) {
    console.error(
      `[EMAIL] Failed to send ${params.roleLabel.toLowerCase()} setup email:`,
      err instanceof Error ? err.message : 'Unknown error'
    );
    return {
      sent: false,
      reason: 'SMTP delivery failed. Check backend SMTP configuration.',
    };
  }
}
