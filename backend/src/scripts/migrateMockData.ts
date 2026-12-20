import bcrypt from 'bcrypt';
import { closeDatabase, initializeDatabase, withTransaction } from '../config/database';

interface MigrationCounter {
  inserted: number;
  skipped: number;
}

function parse12HourTo24HourRange(timeStr: string): { start: string; end: string } {
  const match = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) {
    return { start: '09:00:00', end: '10:00:00' };
  }
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3].toUpperCase();
  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;

  const endHour = hour + 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    start: `${pad(hour)}:${pad(minute)}:00`,
    end: `${pad(endHour)}:${pad(minute)}:00`,
  };
}

function mapLicenceStatus(
  raw: string
): 'Not Applied' | 'Applied' | 'Test Scheduled' | 'Passed' | 'Failed' | 'Issued' {
  if (raw === 'Test Scheduled' || raw === 'Passed' || raw === 'Failed' || raw === 'Issued') {
    return raw;
  }
  if (raw === 'Verified' || raw === 'Submitted' || raw === 'Applied') {
    return 'Applied';
  }
  return 'Not Applied';
}

async function migrateMockData(): Promise<void> {
  await initializeDatabase();
  const defaultPasswordHash = await bcrypt.hash('FirstGear@2026', 10);

  const summary: Record<string, MigrationCounter> = {
    users: { inserted: 0, skipped: 0 },
    courses: { inserted: 0, skipped: 0 },
    instructors: { inserted: 0, skipped: 0 },
    learners: { inserted: 0, skipped: 0 },
    vehicles: { inserted: 0, skipped: 0 },
    maintenance_records: { inserted: 0, skipped: 0 },
    vehicle_documents: { inserted: 0, skipped: 0 },
    bookings: { inserted: 0, skipped: 0 },
    payments: { inserted: 0, skipped: 0 },
    licence_records: { inserted: 0, skipped: 0 },
    leave_requests: { inserted: 0, skipped: 0 },
    attendance_records: { inserted: 0, skipped: 0 },
  };

  await withTransaction(async (client) => {
    // 1. Users (from MOCK_MANAGED_USERS + MOCK_AUTH_USERS)
    const usersToMigrate = [
      { name: 'Admin User', email: 'admin@firstgear.com', role: 'admin', phone: '9876543210', status: 'Active' },
      { name: 'Staff Coordinator', email: 'staff@firstgear.com', role: 'staff', phone: '9876543211', status: 'Active' },
      { name: 'David Miller', email: 'david.miller@firstgear.com', role: 'instructor', phone: '9876543212', status: 'Active' },
      { name: 'Priya Sharma', email: 'priya.sharma@firstgear.com', role: 'learner', phone: '9876543213', status: 'Active' },
      { name: 'Hannah Brooks', email: 'hannah.brooks@firstgear.com', role: 'instructor', phone: '5553108874', status: 'Active' },
      { name: 'Carlos Mendez', email: 'carlos.mendez@firstgear.com', role: 'instructor', phone: '5553108910', status: 'Active' },
      { name: 'Claire Bennett', email: 'claire.bennett@firstgear.com', role: 'staff', phone: '5552014429', status: 'Active' },
      { name: 'Sophia Chen', email: 'sophia.chen@example.com', role: 'learner', phone: '5554091102', status: 'Active' },
      { name: 'Liam O’Connor', email: 'liam.oconnor@example.com', role: 'learner', phone: '5554091103', status: 'Active' },
      { name: 'Amara Patel', email: 'amara.patel@example.com', role: 'learner', phone: '5554091104', status: 'Active' },
      { name: 'Ethan Alvarez', email: 'ethan.alvarez@example.com', role: 'learner', phone: '5554091105', status: 'Active' },
      { name: 'Noah Takahashi', email: 'noah.takahashi@example.com', role: 'learner', phone: '5554091106', status: 'Inactive' },
    ];

    for (const u of usersToMigrate) {
      const res = await client.query(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (email) DO NOTHING
         RETURNING id`,
        [u.name, u.email.toLowerCase(), defaultPasswordHash, u.role, u.phone, u.status]
      );
      if (res.rowCount && res.rowCount > 0) summary.users.inserted++;
      else summary.users.skipped++;
    }

    // 2. Courses (from MOCK_COURSES)
    const coursesToMigrate = [
      {
        title: 'Two-Wheeler',
        description: '10 riding lessons of 30 minutes on a scooter and a road signs class.',
        durationWeeks: 3,
        lessonPackageCount: 10,
        vehicleCategory: 'Automatic',
        fee: 3500,
      },
      {
        title: 'Car Learner',
        description: '20 driving lessons of 45 minutes in a dual-control car, with pick-up from home, theory classes and 4 simulator sessions.',
        durationWeeks: 5,
        lessonPackageCount: 20,
        vehicleCategory: 'Manual',
        fee: 7500,
      },
      {
        title: 'Car + Licence',
        description: 'Everything in Car Learner, plus help with licence forms, an RTO test booking and the school car on test day.',
        durationWeeks: 6,
        lessonPackageCount: 20,
        vehicleCategory: 'Manual',
        fee: 10500,
      },
      {
        title: 'Refresher',
        description: 'One-hour lesson for licence holders who want their confidence back.',
        durationWeeks: 1,
        lessonPackageCount: 1,
        vehicleCategory: 'Automatic',
        fee: 700,
      },
    ];

    for (const c of coursesToMigrate) {
      const res = await client.query(
        `INSERT INTO courses (title, description, duration_weeks, lesson_package_count, vehicle_category, fee, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'Active')
         ON CONFLICT (title) DO NOTHING
         RETURNING id`,
        [c.title, c.description, c.durationWeeks, c.lessonPackageCount, c.vehicleCategory, c.fee]
      );
      if (res.rowCount && res.rowCount > 0) summary.courses.inserted++;
      else summary.courses.skipped++;
    }

    // 3. Instructors (from MOCK_INSTRUCTORS)
    const instructorsToMigrate = [
      {
        name: 'David Miller',
        email: 'david.miller@firstgear.com',
        phone: '9876543212',
        gender: 'Male',
        licenceNumber: 'INS-TN-2026-01',
        courses: ['Car Learner', 'Car + Licence'],
        availabilityDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        status: 'Active',
      },
      {
        name: 'Hannah Brooks',
        email: 'hannah.brooks@firstgear.com',
        phone: '5553108874',
        gender: 'Female',
        licenceNumber: 'INS-TN-2026-02',
        courses: ['Two-Wheeler', 'Refresher'],
        availabilityDays: ['Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        status: 'Active',
      },
      {
        name: 'Carlos Mendez',
        email: 'carlos.mendez@firstgear.com',
        phone: '5553108910',
        gender: 'Male',
        licenceNumber: 'INS-TN-2026-03',
        courses: ['Car Learner', 'Car + Licence'],
        availabilityDays: ['Mon', 'Wed', 'Fri'],
        status: 'On Leave',
      },
    ];

    for (const ins of instructorsToMigrate) {
      const uRes = await client.query<{ id: string }>(
        `SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`,
        [ins.email.toLowerCase()]
      );
      const res = await client.query(
        `INSERT INTO instructors (user_id, name, email, phone, gender, licence_number, courses, availability_days, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (email) DO NOTHING
         RETURNING id`,
        [
          uRes.rows[0]?.id ?? null,
          ins.name,
          ins.email.toLowerCase(),
          ins.phone,
          ins.gender,
          ins.licenceNumber,
          ins.courses,
          ins.availabilityDays,
          ins.status,
        ]
      );
      if (res.rowCount && res.rowCount > 0) summary.instructors.inserted++;
      else summary.instructors.skipped++;
    }

    // 4. Learners (from MOCK_LEARNERS)
    const learnersToMigrate = [
      {
        name: 'Sophia Chen',
        email: 'sophia.chen@example.com',
        phone: '5554091102',
        address: '42 Oakridge Ave, Springfield',
        courseName: 'Car Learner',
        lessonsCompleted: 14,
        totalLessons: 20,
        totalFee: 7500,
        amountPaid: 5000,
        paymentStatus: 'Partial',
        licenceStatus: 'Test Scheduled',
        trainingAccess: 'Allowed',
        accountStatus: 'Active',
        licenceNumber: 'LP-2026-8841',
        testDate: '2026-12-28',
      },
      {
        name: 'Liam O’Connor',
        email: 'liam.oconnor@example.com',
        phone: '5554091103',
        address: '19 Maple Street, Springfield',
        courseName: 'Car + Licence',
        lessonsCompleted: 10,
        totalLessons: 20,
        totalFee: 10500,
        amountPaid: 10500,
        paymentStatus: 'Paid',
        licenceStatus: 'Applied',
        trainingAccess: 'Allowed',
        accountStatus: 'Active',
        licenceNumber: 'LP-2026-8902',
        testDate: '2027-01-14',
      },
      {
        name: 'Amara Patel',
        email: 'amara.patel@example.com',
        phone: '5554091104',
        address: '88 Cedar Court, Springfield',
        courseName: 'Car Learner',
        lessonsCompleted: 4,
        totalLessons: 20,
        totalFee: 7500,
        amountPaid: 0,
        paymentStatus: 'Pending',
        licenceStatus: 'Applied',
        trainingAccess: 'On Hold',
        accountStatus: 'Active',
        licenceNumber: '',
        testDate: null,
      },
      {
        name: 'Ethan Alvarez',
        email: 'ethan.alvarez@example.com',
        phone: '5554091105',
        address: '305 Birchwood Rd, Springfield',
        courseName: 'Refresher',
        lessonsCompleted: 1,
        totalLessons: 1,
        totalFee: 700,
        amountPaid: 700,
        paymentStatus: 'Paid',
        licenceStatus: 'Passed',
        trainingAccess: 'Allowed',
        accountStatus: 'Active',
        licenceNumber: 'DL-2026-7731',
        testDate: '2026-12-12',
      },
      {
        name: 'Noah Takahashi',
        email: 'noah.takahashi@example.com',
        phone: '5554091106',
        address: '14 Pineview Terrace, Springfield',
        courseName: 'Two-Wheeler',
        lessonsCompleted: 6,
        totalLessons: 10,
        totalFee: 3500,
        amountPaid: 1500,
        paymentStatus: 'Partial',
        licenceStatus: 'Not Applied',
        trainingAccess: 'On Hold',
        accountStatus: 'Inactive',
        licenceNumber: '',
        testDate: null,
      },
    ];

    for (const l of learnersToMigrate) {
      const uRes = await client.query<{ id: string }>(
        `SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`,
        [l.email.toLowerCase()]
      );
      const cRes = await client.query<{ id: string }>(
        `SELECT id FROM courses WHERE title = $1 LIMIT 1`,
        [l.courseName]
      );
      const res = await client.query(
        `INSERT INTO learners (
           user_id, name, email, phone, address, course_id, course_name,
           lessons_completed, total_lessons, total_fee, amount_paid,
           payment_status, licence_status, training_access, account_status,
           licence_number, test_date
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         ON CONFLICT (email) DO NOTHING
         RETURNING id`,
        [
          uRes.rows[0]?.id ?? null,
          l.name,
          l.email.toLowerCase(),
          l.phone,
          l.address,
          cRes.rows[0]?.id ?? null,
          l.courseName,
          l.lessonsCompleted,
          l.totalLessons,
          l.totalFee,
          l.amountPaid,
          l.paymentStatus,
          l.licenceStatus,
          l.trainingAccess,
          l.accountStatus,
          l.licenceNumber,
          l.testDate,
        ]
      );
      if (res.rowCount && res.rowCount > 0) summary.learners.inserted++;
      else summary.learners.skipped++;
    }

    // 5. Vehicles (from MOCK_VEHICLES + fleetStore)
    const vehiclesToMigrate = [
      {
        registrationNumber: 'FG-102',
        name: 'Honda Civic',
        model: 'Honda Civic (2024)',
        vehicleType: 'Car',
        manufacturer: 'Honda',
        manufacturingYear: 2024,
        fuelType: 'Petrol',
        transmission: 'Manual',
        odometerReading: 28450,
        status: 'Available',
        insuranceProvider: 'HDFC ERGO',
        insuranceExpiry: '2027-08-30',
      },
      {
        registrationNumber: 'FG-104',
        name: 'Toyota Corolla',
        model: 'Toyota Corolla (2023)',
        vehicleType: 'Car',
        manufacturer: 'Toyota',
        manufacturingYear: 2023,
        fuelType: 'Petrol',
        transmission: 'Automatic',
        odometerReading: 21300,
        status: 'Available',
        insuranceProvider: 'ICICI Lombard',
        insuranceExpiry: '2027-05-15',
      },
      {
        registrationNumber: 'FG-107',
        name: 'Mazda 3',
        model: 'Mazda 3 (2022)',
        vehicleType: 'Car',
        manufacturer: 'Mazda',
        manufacturingYear: 2022,
        fuelType: 'Petrol',
        transmission: 'Manual',
        odometerReading: 34200,
        status: 'Under Maintenance',
        insuranceProvider: 'Bajaj Allianz',
        insuranceExpiry: '2027-03-01',
      },
      {
        registrationNumber: 'FG-109',
        name: 'Hyundai i30',
        model: 'Hyundai i30 (2024)',
        vehicleType: 'Car',
        manufacturer: 'Hyundai',
        manufacturingYear: 2024,
        fuelType: 'Petrol',
        transmission: 'Automatic',
        odometerReading: 11800,
        status: 'Available',
        insuranceProvider: 'HDFC ERGO',
        insuranceExpiry: '2027-11-20',
      },
    ];

    for (const v of vehiclesToMigrate) {
      const res = await client.query(
        `INSERT INTO vehicles (
           registration_number, name, model, vehicle_type, manufacturer,
           manufacturing_year, fuel_type, transmission, odometer_reading,
           status, insurance_provider, insurance_expiry
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (registration_number) DO NOTHING
         RETURNING id`,
        [
          v.registrationNumber,
          v.name,
          v.model,
          v.vehicleType,
          v.manufacturer,
          v.manufacturingYear,
          v.fuelType,
          v.transmission,
          v.odometerReading,
          v.status,
          v.insuranceProvider,
          v.insuranceExpiry,
        ]
      );
      if (res.rowCount && res.rowCount > 0) summary.vehicles.inserted++;
      else summary.vehicles.skipped++;
    }

    // 6. Bookings (from MOCK_BOOKINGS)
    const bookingsToMigrate = [
      {
        date: '2026-12-19',
        time: '02:00 PM',
        learnerName: 'Sophia Chen',
        instructorName: 'David Miller',
        reg: 'FG-102',
        lessonType: 'Highway & Merging',
        status: 'Scheduled',
      },
      {
        date: '2026-12-19',
        time: '03:15 PM',
        learnerName: 'Liam O’Connor',
        instructorName: 'Hannah Brooks',
        reg: 'FG-104',
        lessonType: 'Parallel Parking Prep',
        status: 'Scheduled',
      },
      {
        date: '2026-12-20',
        time: '10:00 AM',
        learnerName: 'Amara Patel',
        instructorName: 'David Miller',
        reg: 'FG-107',
        lessonType: 'Initial Assessment',
        status: 'Rescheduled',
      },
      {
        date: '2026-12-18',
        time: '04:00 PM',
        learnerName: 'Ethan Alvarez',
        instructorName: 'Hannah Brooks',
        reg: 'FG-104',
        lessonType: 'Mock Road Test',
        status: 'Completed',
      },
      {
        date: '2026-12-17',
        time: '11:30 AM',
        learnerName: 'Noah Takahashi',
        instructorName: 'Carlos Mendez',
        reg: 'FG-109',
        lessonType: 'City Traffic Practice',
        status: 'Cancelled',
      },
    ];

    for (const b of bookingsToMigrate) {
      const lrnRes = await client.query<{ id: string }>(
        `SELECT id FROM learners WHERE name = $1 LIMIT 1`,
        [b.learnerName]
      );
      const insRes = await client.query<{ id: string }>(
        `SELECT id FROM instructors WHERE name = $1 LIMIT 1`,
        [b.instructorName]
      );
      const vehRes = await client.query<{ id: string }>(
        `SELECT id FROM vehicles WHERE registration_number = $1 LIMIT 1`,
        [b.reg]
      );
      if (!lrnRes.rows[0] || !insRes.rows[0]) {
        summary.bookings.skipped++;
        continue;
      }

      const { start, end } = parse12HourTo24HourRange(b.time);
      const existsRes = await client.query(
        `SELECT id FROM bookings
         WHERE learner_id = $1 AND instructor_id = $2 AND booking_date = $3::date AND start_time = $4::time
         LIMIT 1`,
        [lrnRes.rows[0].id, insRes.rows[0].id, b.date, start]
      );
      if (existsRes.rows[0]) {
        summary.bookings.skipped++;
        continue;
      }

      await client.query(
        `INSERT INTO bookings (
           learner_id, instructor_id, vehicle_id, lesson_type,
           booking_date, start_time, end_time, status
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          lrnRes.rows[0].id,
          insRes.rows[0].id,
          vehRes.rows[0]?.id ?? null,
          b.lessonType,
          b.date,
          start,
          end,
          b.status,
        ]
      );
      summary.bookings.inserted++;
    }

    // 7. Payments (from MOCK_PAYMENTS)
    const paymentsToMigrate = [
      {
        learnerName: 'Sophia Chen',
        courseName: 'Car Learner',
        totalFee: 7500,
        amountPaid: 5000,
        method: 'Card',
        status: 'Partial',
        refundStatus: 'None',
        date: '2026-12-18',
        notes: 'Second installment due before road test.',
      },
      {
        learnerName: 'Liam O’Connor',
        courseName: 'Car + Licence',
        totalFee: 10500,
        amountPaid: 10500,
        method: 'Bank Transfer',
        status: 'Paid',
        refundStatus: 'None',
        date: '2026-12-10',
        notes: '',
      },
      {
        learnerName: 'Amara Patel',
        courseName: 'Car Learner',
        totalFee: 7500,
        amountPaid: 0,
        method: 'Card',
        status: 'Pending',
        refundStatus: 'None',
        date: '2026-12-19',
        notes: 'Invoice sent on enrolment.',
      },
      {
        learnerName: 'Ethan Alvarez',
        courseName: 'Refresher',
        totalFee: 700,
        amountPaid: 700,
        method: 'Cash',
        status: 'Paid',
        refundStatus: 'None',
        date: '2026-11-28',
        notes: '',
      },
      {
        learnerName: 'Noah Takahashi',
        courseName: 'Two-Wheeler',
        totalFee: 3500,
        amountPaid: 1500,
        method: 'Card',
        status: 'Partial',
        refundStatus: 'Requested',
        date: '2026-12-05',
        notes: 'Course on hold; partial refund requested for unused sessions.',
      },
    ];

    for (const p of paymentsToMigrate) {
      const lrnRes = await client.query<{ id: string }>(
        `SELECT id FROM learners WHERE name = $1 LIMIT 1`,
        [p.learnerName]
      );
      const crsRes = await client.query<{ id: string }>(
        `SELECT id FROM courses WHERE title = $1 LIMIT 1`,
        [p.courseName]
      );
      if (!lrnRes.rows[0]) {
        summary.payments.skipped++;
        continue;
      }
      const existsRes = await client.query(
        `SELECT id FROM payments
         WHERE learner_id = $1 AND course_name = $2 AND payment_date = $3::date AND amount_paid = $4
         LIMIT 1`,
        [lrnRes.rows[0].id, p.courseName, p.date, p.amountPaid]
      );
      if (existsRes.rows[0]) {
        summary.payments.skipped++;
        continue;
      }
      await client.query(
        `INSERT INTO payments (
           learner_id, course_id, course_name, total_fee, amount_paid,
           method, status, refund_status, payment_date, notes
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          lrnRes.rows[0].id,
          crsRes.rows[0]?.id ?? null,
          p.courseName,
          p.totalFee,
          p.amountPaid,
          p.method,
          p.status,
          p.refundStatus,
          p.date,
          p.notes,
        ]
      );
      summary.payments.inserted++;
    }

    // 8. Licence Records (from MOCK_LICENCES)
    const licencesToMigrate = [
      {
        learnerName: 'Sophia Chen',
        licenceType: 'Provisional',
        applicationStatus: 'Test Scheduled',
        applicationDate: '2026-08-18',
        testDate: '2026-12-28',
        testResult: 'Pending',
        retestStatus: 'Not Required',
        expiryDate: '2028-08-18',
      },
      {
        learnerName: 'Liam O’Connor',
        licenceType: 'Learner Permit',
        applicationStatus: 'Verified',
        applicationDate: '2026-09-05',
        testDate: '2027-01-14',
        testResult: 'Pending',
        retestStatus: 'Not Required',
        expiryDate: '2028-09-05',
      },
      {
        learnerName: 'Amara Patel',
        licenceType: 'Learner Permit',
        applicationStatus: 'Submitted',
        applicationDate: '2026-10-12',
        testDate: 'Not Scheduled',
        testResult: 'Pending',
        retestStatus: 'Not Required',
        expiryDate: '2028-10-12',
      },
    ];

    for (const lic of licencesToMigrate) {
      const lrnRes = await client.query<{ id: string }>(
        `SELECT id FROM learners WHERE name = $1 LIMIT 1`,
        [lic.learnerName]
      );
      if (!lrnRes.rows[0]) {
        summary.licence_records.skipped++;
        continue;
      }
      const existsRes = await client.query(
        `SELECT id FROM licence_records WHERE learner_id = $1 AND licence_type = $2 LIMIT 1`,
        [lrnRes.rows[0].id, lic.licenceType]
      );
      if (existsRes.rows[0]) {
        summary.licence_records.skipped++;
        continue;
      }
      await client.query(
        `INSERT INTO licence_records (
           learner_id, licence_type, application_status, application_date,
           test_date, test_result, retest_status, expiry_date
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          lrnRes.rows[0].id,
          lic.licenceType,
          mapLicenceStatus(lic.applicationStatus),
          lic.applicationDate,
          lic.testDate === 'Not Scheduled' ? null : lic.testDate,
          lic.testResult,
          lic.retestStatus,
          lic.expiryDate,
        ]
      );
      summary.licence_records.inserted++;
    }

    // 9. Maintenance & Vehicle Documents (from fleetStore)
    const fg107 = await client.query<{ id: string }>(
      `SELECT id FROM vehicles WHERE registration_number = 'FG-107' LIMIT 1`
    );
    if (fg107.rows[0]) {
      const mExists = await client.query(
        `SELECT id FROM maintenance_records WHERE vehicle_id = $1 AND service_date = '2026-12-19' LIMIT 1`,
        [fg107.rows[0].id]
      );
      if (!mExists.rows[0]) {
        await client.query(
          `INSERT INTO maintenance_records (
             vehicle_id, maintenance_type, description, service_date,
             next_service_date, cost, service_provider, odometer_at_service, status
           )
           VALUES ($1, 'Brake & Clutch Service', 'Dual-control brake pad and clutch cable inspection', '2026-12-19', '2027-03-19', 4500, 'FirstGear Authorized Service', 34200, 'In Progress')`,
          [fg107.rows[0].id]
        );
        summary.maintenance_records.inserted++;
      } else {
        summary.maintenance_records.skipped++;
      }
    }

    const fg102 = await client.query<{ id: string }>(
      `SELECT id FROM vehicles WHERE registration_number = 'FG-102' LIMIT 1`
    );
    if (fg102.rows[0]) {
      const dExists = await client.query(
        `SELECT id FROM vehicle_documents WHERE vehicle_id = $1 AND document_type = 'Motor Insurance' LIMIT 1`,
        [fg102.rows[0].id]
      );
      if (!dExists.rows[0]) {
        await client.query(
          `INSERT INTO vehicle_documents (
             vehicle_id, document_type, document_number, issue_date, expiry_date, is_mandatory, status
           )
           VALUES ($1, 'Motor Insurance', 'POL-FG102-2026', '2026-08-30', '2027-08-30', TRUE, 'Valid')`,
          [fg102.rows[0].id]
        );
        summary.vehicle_documents.inserted++;
      } else {
        summary.vehicle_documents.skipped++;
      }
    }

    // 10. Leave Requests (from leaveStore)
    const staffUser = await client.query<{ id: string }>(
      `SELECT id FROM users WHERE LOWER(email) = 'staff@firstgear.com' LIMIT 1`
    );
    if (staffUser.rows[0]) {
      const lExists = await client.query(
        `SELECT id FROM leave_requests WHERE requester_id = $1 AND from_date = '2026-12-23' LIMIT 1`,
        [staffUser.rows[0].id]
      );
      if (!lExists.rows[0]) {
        await client.query(
          `INSERT INTO leave_requests (requester_id, requester_role, from_date, to_date, reason, status)
           VALUES ($1, 'staff', '2026-12-23', '2026-12-24', 'Family medical appointment out of town.', 'Pending')`,
          [staffUser.rows[0].id]
        );
        summary.leave_requests.inserted++;
      } else {
        summary.leave_requests.skipped++;
      }
    }

    // 11. Attendance Record linked to completed booking (from attendanceStore)
    const completedBkg = await client.query<{ id: string; learner_id: string; instructor_id: string; booking_date: string }>(
      `SELECT id, learner_id, instructor_id, booking_date::text FROM bookings WHERE status = 'Completed' LIMIT 1`
    );
    if (completedBkg.rows[0]) {
      const aExists = await client.query(
        `SELECT id FROM attendance_records WHERE booking_id = $1 LIMIT 1`,
        [completedBkg.rows[0].id]
      );
      if (!aExists.rows[0]) {
        await client.query(
          `INSERT INTO attendance_records (
             booking_id, learner_id, instructor_id, attendance_scope, attendance_date, status, remarks
           )
           VALUES ($1, $2, $3, 'LEARNER', $4::date, 'PRESENT', 'Completed mock road test session.')`,
          [
            completedBkg.rows[0].id,
            completedBkg.rows[0].learner_id,
            completedBkg.rows[0].instructor_id,
            completedBkg.rows[0].booking_date,
          ]
        );
        summary.attendance_records.inserted++;
      } else {
        summary.attendance_records.skipped++;
      }
    }
  });

  console.log('[MIGRATE MOCK DATA] Summary:');
  for (const [table, counts] of Object.entries(summary)) {
    console.log(`  - ${table}: inserted=${counts.inserted}, skipped=${counts.skipped}`);
  }
  await closeDatabase();
}

migrateMockData().catch((err) => {
  console.error('[MIGRATE MOCK DATA] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
