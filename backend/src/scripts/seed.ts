import bcrypt from 'bcrypt';
import { closeDatabase, initializeDatabase, withTransaction } from '../config/database';

async function seedDatabase(): Promise<void> {
  await initializeDatabase();

  const demoPasswordHash = await bcrypt.hash('FirstGear@2026', 10);

  await withTransaction(async (client) => {
    // 1. Demo Users (idempotent by email)
    const users = [
      { name: 'Admin User', email: 'admin@firstgear.com', role: 'admin', phone: '9876543210' },
      { name: 'Staff Coordinator', email: 'staff@firstgear.com', role: 'staff', phone: '9876543211' },
      { name: 'David Miller', email: 'david.miller@firstgear.com', role: 'instructor', phone: '9876543212' },
      { name: 'Priya Sharma', email: 'priya.sharma@firstgear.com', role: 'learner', phone: '9876543213' },
    ];

    for (const u of users) {
      await client.query(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, $4, $5, 'Active')
         ON CONFLICT (email) DO NOTHING`,
        [u.name, u.email, demoPasswordHash, u.role, u.phone]
      );
    }

    // 2. Official FirstGear Courses (idempotent by title)
    const courses = [
      {
        title: 'Two-Wheeler',
        description: '10 riding lessons of 30 minutes on a scooter and a road signs class',
        durationWeeks: 2,
        lessonPackageCount: 10,
        vehicleCategory: 'Automatic',
        fee: 3500,
      },
      {
        title: 'Car Learner',
        description: '20 driving lessons of 45 minutes in a dual-control car, with pick-up from home, theory classes and 4 simulator sessions',
        durationWeeks: 4,
        lessonPackageCount: 20,
        vehicleCategory: 'Manual',
        fee: 7500,
      },
      {
        title: 'Car + Licence',
        description: 'Everything in Car Learner, plus help with licence forms, an RTO test booking and the school car on test day',
        durationWeeks: 6,
        lessonPackageCount: 20,
        vehicleCategory: 'Manual',
        fee: 10500,
      },
      {
        title: 'Refresher',
        description: 'One-hour lesson for licence holders who want their confidence back',
        durationWeeks: 1,
        lessonPackageCount: 5,
        vehicleCategory: 'Automatic',
        fee: 700,
      },
    ];

    for (const c of courses) {
      await client.query(
        `INSERT INTO courses (title, description, duration_weeks, lesson_package_count, vehicle_category, fee, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'Active')
         ON CONFLICT (title) DO NOTHING`,
        [c.title, c.description, c.durationWeeks, c.lessonPackageCount, c.vehicleCategory, c.fee]
      );
    }

    // 3. Demo Instructor linked to David Miller user
    const insUserRes = await client.query<{ id: string }>(
      `SELECT id FROM users WHERE email = 'david.miller@firstgear.com' LIMIT 1`
    );
    if (insUserRes.rows[0]) {
      await client.query(
        `INSERT INTO instructors (user_id, name, email, phone, gender, licence_number, courses, availability_days, status)
         VALUES ($1, 'David Miller', 'david.miller@firstgear.com', '9876543212', 'Male', 'INS-TN-2026-01', ARRAY['Car Learner', 'Car + Licence'], ARRAY['Mon','Tue','Wed','Thu','Fri'], 'Active')
         ON CONFLICT (email) DO NOTHING`,
        [insUserRes.rows[0].id]
      );
    }

    // 4. Demo Learner linked to Priya Sharma user
    const lrnUserRes = await client.query<{ id: string }>(
      `SELECT id FROM users WHERE email = 'priya.sharma@firstgear.com' LIMIT 1`
    );
    const courseRes = await client.query<{ id: string }>(
      `SELECT id FROM courses WHERE title = 'Car Learner' LIMIT 1`
    );
    if (lrnUserRes.rows[0]) {
      await client.query(
        `INSERT INTO learners (user_id, name, email, phone, address, course_id, course_name, total_lessons, total_fee, amount_paid, payment_status, training_access, account_status)
         VALUES ($1, 'Priya Sharma', 'priya.sharma@firstgear.com', '9876543213', 'Chennai, TN', $2, 'Car Learner', 20, 7500, 7500, 'Paid', 'Allowed', 'Active')
         ON CONFLICT (email) DO NOTHING`,
        [lrnUserRes.rows[0].id, courseRes.rows[0]?.id ?? null]
      );
    }

    // 5. Demo Vehicle
    await client.query(
      `INSERT INTO vehicles (registration_number, name, model, vehicle_type, manufacturer, manufacturing_year, fuel_type, transmission, odometer_reading, status, insurance_provider, insurance_expiry)
       VALUES ('TN 36 BV 5775', 'Swift Dual-Control', 'Swift VXi', 'Car', 'Maruti Suzuki', 2024, 'Petrol', 'Manual', 14200, 'Available', 'HDFC ERGO', '2027-06-30')
       ON CONFLICT (registration_number) DO NOTHING`
    );
  });

  console.log('[SEED] Idempotent demo seed completed.');
  await closeDatabase();
}

seedDatabase().catch((err) => {
  console.error('[SEED] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
