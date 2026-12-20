import crypto from 'crypto';
import type { PoolClient } from 'pg';
import { sendAccountSetupEmail, type EmailSendResult } from './emailService';

export function hashSetupToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createPasswordSetupToken(
  client: PoolClient,
  userId: string
): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSetupToken(rawToken);

  await client.query(
    `INSERT INTO password_setup_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '24 hours')`,
    [userId, tokenHash]
  );

  return rawToken;
}

export async function dispatchAccountSetupEmail(params: {
  email: string;
  name: string;
  roleLabel: 'Instructor' | 'Learner';
  rawToken: string;
}): Promise<EmailSendResult> {
  return sendAccountSetupEmail({
    to: params.email,
    recipientName: params.name,
    roleLabel: params.roleLabel,
    setupToken: params.rawToken,
  });
}
