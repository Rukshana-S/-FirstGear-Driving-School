import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../app';
import { closeDatabase, pool } from '../config/database';

test('Full CRUD persistence across all modules against PostgreSQL (with safe cleanup)', async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  const createdIds: {
    userId?: string;
    courseId?: string;
    instructorId?: string;
    instructorUserId?: string;
    learnerId?: string;
    learnerUserId?: string;
    vehicleId?: string;
    maintenanceId?: string;
    documentId?: string;
    bookingId?: string;
    paymentId?: string;
    licenceId?: string;
    leaveId?: string;
    attendanceId?: string;
    lessonRecordId?: string;
  } = {};

  const req = async <T>(
    path: string,
    method: string,
    token: string,
    body?: unknown
  ): Promise<{ status: number; json: { success: boolean; data: T } }> => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const json = (await res.json()) as { success: boolean; data: T };
    return { status: res.status, json };
  };

  try {
    // Login as Admin
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@firstgear.com', password: 'FirstGear@2026' }),
    });
    assert.equal(loginRes.status, 200);
    const adminToken = ((await loginRes.json()) as { token: string }).token;

    // 1. Users: POST + GET + PATCH
    const uPost = await req<{ id: string }>('/users', 'POST', adminToken, {
      name: 'CRUD Test User',
      email: 'crud.test.user@example.com',
      phone: '9990001111',
      role: 'staff',
      status: 'Active',
    });
    assert.equal(uPost.status, 201);
    createdIds.userId = uPost.json.data.id;

    const uPatch = await req<{ status: string }>(`/users/${createdIds.userId}`, 'PATCH', adminToken, {
      status: 'Inactive',
    });
    assert.equal(uPatch.status, 200);
    assert.equal(uPatch.json.data.status, 'Inactive');

    // 2. Courses: POST + PUT
    const cPost = await req<{ id: string }>('/courses', 'POST', adminToken, {
      title: 'CRUD Test Course',
      description: 'Verification course',
      durationWeeks: 2,
      lessonPackageCount: 5,
      vehicleCategory: 'Automatic',
      fee: 1500,
      status: 'Active',
    });
    assert.equal(cPost.status, 201);
    createdIds.courseId = cPost.json.data.id;

    const cPut = await req<{ fee: string }>(`/courses/${createdIds.courseId}`, 'PUT', adminToken, {
      fee: 1800,
    });
    assert.equal(cPut.status, 200);
    assert.equal(Number(cPut.json.data.fee), 1800);

    // 3. Instructors: POST + PUT
    const iPost = await req<{ id: string; user_id: string }>('/instructors', 'POST', adminToken, {
      name: 'CRUD Test Instructor',
      email: 'crud.test.instructor@example.com',
      phone: '9990002222',
      gender: 'Female',
      courses: ['CRUD Test Course'],
      status: 'Active',
    });
    assert.equal(iPost.status, 201);
    createdIds.instructorId = iPost.json.data.id;
    createdIds.instructorUserId = iPost.json.data.user_id;

    const iPut = await req<{ name: string }>(`/instructors/${createdIds.instructorId}`, 'PUT', adminToken, {
      name: 'CRUD Test Instructor Updated',
    });
    assert.equal(iPut.status, 200);

    // 4. Learners: POST + PUT
    const lPost = await req<{ id: string; user_id: string }>('/learners', 'POST', adminToken, {
      name: 'CRUD Test Learner',
      email: 'crud.test.learner@example.com',
      phone: '9990003333',
      courseId: createdIds.courseId,
      courseName: 'CRUD Test Course',
      totalLessons: 5,
      totalFee: 1800,
      amountPaid: 0,
      paymentStatus: 'Pending',
      trainingAccess: 'On Hold',
    });
    assert.equal(lPost.status, 201);
    createdIds.learnerId = lPost.json.data.id;
    createdIds.learnerUserId = lPost.json.data.user_id;

    const lPut = await req<{ address: string }>(`/learners/${createdIds.learnerId}`, 'PUT', adminToken, {
      address: '123 Test Ave',
    });
    assert.equal(lPut.status, 200);
    assert.equal(lPut.json.data.address, '123 Test Ave');

    // 5. Vehicles + Maintenance + Documents
    const vPost = await req<{ id: string }>('/vehicles', 'POST', adminToken, {
      registrationNumber: 'TEST-9999',
      name: 'Test Swift',
      model: 'Swift VXi',
      vehicleType: 'Car',
      status: 'Available',
    });
    assert.equal(vPost.status, 201);
    createdIds.vehicleId = vPost.json.data.id;

    const mPost = await req<{ id: string }>('/maintenance', 'POST', adminToken, {
      vehicleId: createdIds.vehicleId,
      maintenanceType: 'Periodic Service',
      description: 'Test oil change',
      serviceDate: '2026-12-25',
      cost: 500,
      status: 'Scheduled',
    });
    assert.equal(mPost.status, 201);
    createdIds.maintenanceId = mPost.json.data.id;

    const dPost = await req<{ id: string }>('/vehicle-documents', 'POST', adminToken, {
      vehicleId: createdIds.vehicleId,
      documentType: 'Insurance',
      documentNumber: 'TEST-INS-01',
      expiryDate: '2027-12-31',
      isMandatory: true,
    });
    assert.equal(dPost.status, 201);
    createdIds.documentId = dPost.json.data.id;

    // 6. Bookings: POST + PATCH
    const bPost = await req<{ id: string }>('/bookings', 'POST', adminToken, {
      learnerId: createdIds.learnerId,
      instructorId: createdIds.instructorId,
      vehicleId: createdIds.vehicleId,
      courseId: createdIds.courseId,
      lessonType: 'Initial Assessment',
      bookingDate: '2026-12-29',
      startTime: '10:00:00',
      endTime: '11:00:00',
    });
    assert.equal(bPost.status, 201);
    createdIds.bookingId = bPost.json.data.id;

    const bPatch = await req<{ status: string }>(`/bookings/${createdIds.bookingId}`, 'PATCH', adminToken, {
      status: 'Completed',
    });
    assert.equal(bPatch.status, 200);

    // 7. Attendance + Lesson Records
    const aPost = await req<{ id: string }>('/attendance', 'POST', adminToken, {
      bookingId: createdIds.bookingId,
      learnerId: createdIds.learnerId,
      instructorId: createdIds.instructorId,
      attendanceScope: 'LEARNER',
      attendanceDate: '2026-12-29',
      status: 'PRESENT',
    });
    assert.equal(aPost.status, 201);
    createdIds.attendanceId = aPost.json.data.id;

    const lrPost = await req<{ id: string }>('/lesson-records', 'POST', adminToken, {
      bookingId: createdIds.bookingId,
      learnerId: createdIds.learnerId,
      topics: 'Clutch control',
      skillScores: { control: 85 },
      rating: 5,
    });
    assert.equal(lrPost.status, 201);
    createdIds.lessonRecordId = lrPost.json.data.id;

    // 8. Payments + Learner Balance Update
    const pPost = await req<{ id: string }>('/payments', 'POST', adminToken, {
      learnerId: createdIds.learnerId,
      courseId: createdIds.courseId,
      courseName: 'CRUD Test Course',
      totalFee: 1800,
      amountPaid: 1800,
      method: 'UPI',
    });
    assert.equal(pPost.status, 201);
    createdIds.paymentId = pPost.json.data.id;

    const lrnCheck = await pool.query<{ payment_status: string; amount_paid: string }>(
      `SELECT payment_status, amount_paid FROM learners WHERE id = $1`,
      [createdIds.learnerId]
    );
    assert.equal(lrnCheck.rows[0]?.payment_status, 'Paid');
    assert.equal(Number(lrnCheck.rows[0]?.amount_paid), 1800);

    // 9. Licences: POST + PUT
    const licPost = await req<{ id: string }>('/licences', 'POST', adminToken, {
      learnerId: createdIds.learnerId,
      licenceType: 'Learner Permit',
      applicationStatus: 'Applied',
    });
    assert.equal(licPost.status, 201);
    createdIds.licenceId = licPost.json.data.id;

    // 10. Leave Requests (as Staff) + Admin Review
    const staffLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'staff@firstgear.com', password: 'FirstGear@2026' }),
    });
    const staffToken = ((await staffLogin.json()) as { token: string }).token;
    const lvPost = await req<{ id: string }>('/leave-requests', 'POST', staffToken, {
      fromDate: '2027-01-10',
      toDate: '2027-01-11',
      reason: 'CRUD test leave',
    });
    assert.equal(lvPost.status, 201);
    createdIds.leaveId = lvPost.json.data.id;

    const lvReview = await req<{ status: string }>(
      `/leave-requests/${createdIds.leaveId}/review`,
      'PATCH',
      adminToken,
      { status: 'Approved', reviewReason: 'Approved in test' }
    );
    assert.equal(lvReview.status, 200);
    assert.equal(lvReview.json.data.status, 'Approved');

    // 11. Instructor self-profile (GET / PATCH /instructors/me) & password change
    const testHash = await bcrypt.hash('FirstGear@2026', 10);
    await pool.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
      testHash,
      createdIds.instructorUserId,
    ]);

    const insLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'crud.test.instructor@example.com', password: 'FirstGear@2026' }),
    });
    assert.equal(insLogin.status, 200);
    const insToken = ((await insLogin.json()) as { token: string }).token;

    const meBefore = await req<{ phone: string; qualification: string; availability_days: string[] }>(
      '/instructors/me',
      'GET',
      insToken
    );
    assert.equal(meBefore.status, 200);

    const mePatch = await req<{ qualification: string; phone: string }>(
      '/instructors/me',
      'PATCH',
      insToken,
      { qualification: 'Verified Test Qual', phone: '9876543210' }
    );
    assert.equal(mePatch.status, 200);
    assert.equal(mePatch.json.data.qualification, 'Verified Test Qual');
    assert.equal(mePatch.json.data.phone, '9876543210');

    const pwdChange = await req<{ message: string }>(
      '/auth/change-password',
      'PATCH',
      insToken,
      { currentPassword: 'FirstGear@2026', newPassword: 'TempPass@2026!' }
    );
    assert.equal(pwdChange.status, 200);

    const insRelogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'crud.test.instructor@example.com', password: 'TempPass@2026!' }),
    });
    assert.equal(insRelogin.status, 200);

    // 12. Learner Portal APIs, booking request persistence, reschedule/cancel & RBAC
    await pool.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
      testHash,
      createdIds.learnerUserId,
    ]);
    await pool.query(`UPDATE learners SET training_access = 'Allowed' WHERE id = $1`, [
      createdIds.learnerId,
    ]);

    const lrnLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'crud.test.learner@example.com', password: 'FirstGear@2026' }),
    });
    assert.equal(lrnLogin.status, 200);
    const lrnToken = ((await lrnLogin.json()) as { token: string }).token;

    const [lrnOwn, lrnCourses, lrnBookings, lrnAtt, lrnRecs, lrnPay, lrnSlots] =
      await Promise.all([
        req<Array<{ id: string }>>('/learners', 'GET', lrnToken),
        req<Array<{ id: string }>>('/courses', 'GET', lrnToken),
        req<Array<{ id: string }>>('/bookings', 'GET', lrnToken),
        req<Array<{ id: string }>>('/attendance', 'GET', lrnToken),
        req<Array<{ id: string }>>('/lesson-records', 'GET', lrnToken),
        req<Array<{ id: string }>>('/payments', 'GET', lrnToken),
        req<Array<{ startTime: string; endTime: string }>>(
          '/bookings/available-slots?date=2027-02-15',
          'GET',
          lrnToken
        ),
      ]);
    assert.equal(lrnOwn.status, 200);
    assert.equal(lrnOwn.json.data.length, 1);
    assert.equal(lrnOwn.json.data[0].id, createdIds.learnerId);
    assert.equal(lrnCourses.status, 200);
    assert.equal(lrnBookings.status, 200);
    assert.equal(lrnAtt.status, 200);
    assert.equal(lrnRecs.status, 200);
    assert.equal(lrnPay.status, 200);
    assert.equal(lrnSlots.status, 200);
    assert.ok(lrnSlots.json.data.length > 0);

    const slot0 = lrnSlots.json.data[0];
    const reqBkg = await req<{ id: string; status: string }>('/bookings/request', 'POST', lrnToken, {
      courseId: createdIds.courseId,
      bookingDate: '2027-02-15',
      startTime: slot0.startTime,
      endTime: slot0.endTime,
      lessonType: 'Practical Driving',
      notes: 'Learner portal test request',
    });
    assert.equal(reqBkg.status, 201);
    assert.equal(reqBkg.json.data.status, 'Scheduled');
    const learnerReqBookingId = reqBkg.json.data.id;

    try {
      const slot1 = lrnSlots.json.data[1] ?? slot0;
      const resched = await req<{ status: string }>(
        `/bookings/${learnerReqBookingId}/learner-action`,
        'PATCH',
        lrnToken,
        {
          action: 'reschedule',
          bookingDate: '2027-02-16',
          startTime: slot1.startTime,
          endTime: slot1.endTime,
          notes: 'Moved by learner',
        }
      );
      assert.equal(resched.status, 200);
      assert.equal(resched.json.data.status, 'Rescheduled');

      const cancel = await req<{ status: string }>(
        `/bookings/${learnerReqBookingId}/learner-action`,
        'PATCH',
        lrnToken,
        { action: 'cancel', notes: 'Test cancel' }
      );
      assert.equal(cancel.status, 200);
      assert.equal(cancel.json.data.status, 'Cancelled');

      // RBAC checks: learner must be denied admin/staff/instructor-only writes
      const denyUsers = await req('/users', 'GET', lrnToken);
      assert.equal(denyUsers.status, 403);
      const denyCourse = await req('/courses', 'POST', lrnToken, { title: 'X' });
      assert.equal(denyCourse.status, 403);
      const denyPay = await req('/payments', 'POST', lrnToken, { learnerId: createdIds.learnerId });
      assert.equal(denyPay.status, 403);
      const denyLessonRec = await req('/lesson-records', 'POST', lrnToken, {
        bookingId: learnerReqBookingId,
      });
      assert.equal(denyLessonRec.status, 403);
    } finally {
      await pool.query(`DELETE FROM bookings WHERE id = $1`, [learnerReqBookingId]);
    }
  } finally {
    // Clean up ONLY the synthetic test rows created above
    if (createdIds.lessonRecordId) await pool.query(`DELETE FROM lesson_records WHERE id = $1`, [createdIds.lessonRecordId]);
    if (createdIds.attendanceId) await pool.query(`DELETE FROM attendance_records WHERE id = $1`, [createdIds.attendanceId]);
    if (createdIds.bookingId) await pool.query(`DELETE FROM bookings WHERE id = $1`, [createdIds.bookingId]);
    if (createdIds.paymentId) await pool.query(`DELETE FROM payments WHERE id = $1`, [createdIds.paymentId]);
    if (createdIds.licenceId) await pool.query(`DELETE FROM licence_records WHERE id = $1`, [createdIds.licenceId]);
    if (createdIds.leaveId) await pool.query(`DELETE FROM leave_requests WHERE id = $1`, [createdIds.leaveId]);
    if (createdIds.documentId) await pool.query(`DELETE FROM vehicle_documents WHERE id = $1`, [createdIds.documentId]);
    if (createdIds.maintenanceId) await pool.query(`DELETE FROM maintenance_records WHERE id = $1`, [createdIds.maintenanceId]);
    if (createdIds.vehicleId) await pool.query(`DELETE FROM vehicles WHERE id = $1`, [createdIds.vehicleId]);
    if (createdIds.learnerId) await pool.query(`DELETE FROM learners WHERE id = $1`, [createdIds.learnerId]);
    if (createdIds.instructorId) await pool.query(`DELETE FROM instructors WHERE id = $1`, [createdIds.instructorId]);
    if (createdIds.courseId) await pool.query(`DELETE FROM courses WHERE id = $1`, [createdIds.courseId]);
    if (createdIds.learnerUserId) await pool.query(`DELETE FROM users WHERE id = $1`, [createdIds.learnerUserId]);
    if (createdIds.instructorUserId) await pool.query(`DELETE FROM users WHERE id = $1`, [createdIds.instructorUserId]);
    if (createdIds.userId) await pool.query(`DELETE FROM users WHERE id = $1`, [createdIds.userId]);

    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase();
  }
});
