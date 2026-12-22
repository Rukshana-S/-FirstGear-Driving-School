import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../app';
import { closeDatabase, pool } from '../config/database';
import { env } from '../config/env';

test('One-click demo login (4 roles), production toggle, and normal login flows', async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  let inactiveUserId: string | null = null;
  const origDemoFlag = env.demoLoginEnabled;

  try {
    // 1. Test all 4 one-click demo logins
    for (const role of ['admin', 'staff', 'instructor', 'learner'] as const) {
      const res = await fetch(`${baseUrl}/auth/demo-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      assert.equal(res.status, 200, `Demo login failed for role ${role}`);
      const json = (await res.json()) as {
        success: boolean;
        token: string;
        user: { id: string; role: string; email: string; password_hash?: unknown };
      };
      assert.equal(json.success, true);
      assert.ok(json.token);
      assert.equal(json.user.role, role);
      assert.equal(json.user.password_hash, undefined);

      // Verify issued JWT works against /auth/me
      const meRes = await fetch(`${baseUrl}/auth/me`, {
        headers: { Authorization: `Bearer ${json.token}` },
      });
      assert.equal(meRes.status, 200);
      const meJson = (await meRes.json()) as { user: { role: string } };
      assert.equal(meJson.user.role, role);
    }

    // 2. Reject invalid role
    const badRole = await fetch(`${baseUrl}/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'superuser' }),
    });
    assert.equal(badRole.status, 400);

    // 3. Reject when demo login is disabled (e.g., production default)
    env.demoLoginEnabled = false;
    const disabledRes = await fetch(`${baseUrl}/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin' }),
    });
    assert.equal(disabledRes.status, 403);
    env.demoLoginEnabled = origDemoFlag;

    // 4. Normal login: valid, invalid password, unknown email, inactive account
    const validLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@firstgear.com', password: 'FirstGear@2026' }),
    });
    assert.equal(validLogin.status, 200);

    const wrongPwd = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@firstgear.com', password: 'WrongPassword!' }),
    });
    assert.equal(wrongPwd.status, 401);

    const unknownEmail = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@firstgear.com', password: 'FirstGear@2026' }),
    });
    assert.equal(unknownEmail.status, 401);

    const inactiveHash = await bcrypt.hash('FirstGear@2026', 10);
    const ins = await pool.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash, role, phone, status)
       VALUES ('Inactive Test', 'inactive.demo.test@example.com', $1, 'learner', '9998887776', 'Inactive')
       RETURNING id`,
      [inactiveHash]
    );
    inactiveUserId = ins.rows[0].id;

    const inactiveLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'inactive.demo.test@example.com',
        password: 'FirstGear@2026',
      }),
    });
    assert.equal(inactiveLogin.status, 403);
  } finally {
    env.demoLoginEnabled = origDemoFlag;
    if (inactiveUserId) {
      await pool.query(`DELETE FROM users WHERE id = $1`, [inactiveUserId]);
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase();
  }
});
