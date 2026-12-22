import 'dotenv/config';
import bcrypt from 'bcrypt';
import { pool, closeDatabase } from '../config/database';

function addDays(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const TARGET = 420;

const FIRST_NAMES = [
  'Aarav', 'Aditi', 'Akash', 'Amara', 'Ananya', 'Arjun', 'Bhavya', 'Charan',
  'Deepika', 'Dev', 'Divya', 'Eswar', 'Fathima', 'Gokul', 'Harini', 'Ishaan',
  'Janani', 'Karthik', 'Kavya', 'Keerthi', 'Lavanya', 'Madhav', 'Meenakshi',
  'Nandhini', 'Nikhil', 'Omprakash', 'Pavithra', 'Prakash', 'Pranav', 'Priya',
  'Raghav', 'Rithika', 'Sanjana', 'Shruti', 'Surya', 'Tarun', 'Uthra', 'Varun',
  'Vikram', 'Yamini',
];

const LAST_NAMES = [
  'Subramanian', 'Venkatesh', 'Rajagopal', 'Murugan', 'Balakrishnan', 'Krishnan',
  'Natarajan', 'Palanisamy', 'Ramasamy', 'Senthil', 'Selvam', 'Velu', 'Iyer',
  'Deshmukh', 'Narasimhan', 'Aravind', 'Mohan', 'Parthasarathy', 'Chakravarthy',
  'Vijayakumar',
];

const CITIES = [
  'RS Puram, Coimbatore', 'Saibaba Colony, Coimbatore', 'Peelamedu, Coimbatore',
  'Gandhipuram, Coimbatore', 'Singanallur, Coimbatore', 'Vadavalli, Coimbatore',
  'Saravanampatti, Coimbatore', 'Adyar, Chennai', 'Velachery, Chennai',
  'Anna Nagar, Chennai', 'Erode Town, Erode', 'Perundurai, Erode',
];

const SLOTS = [
  { start: '07:00', end: '08:00' },
  { start: '08:00', end: '09:00' },
  { start: '09:00', end: '10:00' },
  { start: '10:00', end: '11:00' },
  { start: '11:00', end: '12:00' },
  { start: '14:00', end: '15:00' },
  { start: '15:00', end: '16:00' },
  { start: '16:00', end: '17:00' },
  { start: '17:00', end: '18:00' },
];

async function seedPerTableScale() {
  const client = await pool.connect();
  const today = new Date().toISOString().slice(0, 10);
  const hash = await bcrypt.hash('FirstGear@2026', 10);

  try {
    await client.query('BEGIN');

    // Keep the 4 official courses
    const { rows: courses } = await client.query<{
      id: string;
      title: string;
      fee: string;
      lesson_package_count: number;
      vehicle_category: string;
    }>(`SELECT id, title, fee, lesson_package_count, vehicle_category FROM courses`);

    // 1. Seed Instructors up to TARGET (420)
    const { rows: insCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM instructors`);
    const insNeeded = Math.max(0, TARGET - insCnt[0].c);
    for (let i = 1; i <= insNeeded; i++) {
      const idx = insCnt[0].c + i;
      const name = `${FIRST_NAMES[idx % FIRST_NAMES.length]} ${LAST_NAMES[(idx * 3) % LAST_NAMES.length]} I${idx}`;
      const email = `instructor.fg${String(idx).padStart(4, '0')}@firstgear.com`;
      const phone = `98${String(10000000 + idx * 73).slice(0, 8)}`;
      const courseTitle = courses[idx % courses.length].title;
      const gender = idx % 2 === 0 ? 'Male' : 'Female';

      const uRes = await client.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, 'instructor', $4, 'Active')
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [name, email, hash, phone]
      );
      await client.query(
        `INSERT INTO instructors (
           user_id, name, email, phone, gender, licence_number, courses, availability_days, status, qualification
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, '{Mon,Tue,Wed,Thu,Fri}', 'Active', 'Certified Driving Instructor')
         ON CONFLICT (email) DO NOTHING`,
        [
          uRes.rows[0].id,
          name,
          email,
          phone,
          gender,
          `TN38-INS-${String(idx).padStart(5, '0')}`,
          [courseTitle],
        ]
      );
    }

    const { rows: allInstructors } = await client.query<{
      id: string;
      user_id: string | null;
      courses: string[];
    }>(`SELECT id, user_id, courses FROM instructors WHERE status = 'Active'`);

    // 2. Seed Learners up to TARGET (420)
    const { rows: lrnCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM learners`);
    const lrnNeeded = Math.max(0, TARGET - lrnCnt[0].c);
    const payMethods = ['UPI', 'Card', 'Cash', 'Bank Transfer'] as const;

    for (let i = 1; i <= lrnNeeded; i++) {
      const idx = lrnCnt[0].c + i;
      const name = `${FIRST_NAMES[(idx * 7) % FIRST_NAMES.length]} ${LAST_NAMES[(idx * 5) % LAST_NAMES.length]} L${idx}`;
      const email = `learner.fg${String(idx).padStart(4, '0')}@example.com`;
      const phone = `97${String(20000000 + idx * 97).slice(0, 8)}`;
      const course = courses[idx % courses.length];
      const fee = Number(course.fee);
      const amountPaid = idx % 10 === 0 ? 0 : idx % 4 === 0 ? Math.round(fee * 0.5) : fee;
      const payStatus = amountPaid <= 0 ? 'Pending' : amountPaid >= fee ? 'Paid' : 'Partial';
      const trainingAccess = amountPaid > 0 ? 'Allowed' : 'On Hold';
      const enrolledDate = addDays(today, -(1 + (idx % 45)));
      const primaryIns = allInstructors[idx % allInstructors.length];

      const uRes = await client.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, 'learner', $4, 'Active')
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [name, email, hash, phone]
      );

      await client.query(
        `INSERT INTO learners (
           user_id, name, email, phone, address, emergency_contact_name,
           emergency_contact_relation, emergency_contact_phone, enrolled_date,
           course_id, course_name, lessons_completed, total_lessons,
           total_fee, amount_paid, payment_status, licence_status,
           training_access, account_status, primary_instructor_id,
           transmission_preference, preferred_start_date
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, 'Parent', $7, $8::date,
           $9, $10, 0, $11, $12, $13, $14, 'Not Applied',
           $15, 'Active', $16, $17, $18::date
         )
         ON CONFLICT (email) DO NOTHING`,
        [
          uRes.rows[0].id,
          name,
          email,
          phone,
          CITIES[idx % CITIES.length],
          `Guardian ${idx}`,
          `96${String(30000000 + idx * 41).slice(0, 8)}`,
          enrolledDate,
          course.id,
          course.title,
          course.lesson_package_count,
          fee,
          amountPaid,
          payStatus,
          trainingAccess,
          primaryIns.id,
          course.vehicle_category,
          addDays(enrolledDate, 2),
        ]
      );
    }

    // 3. Seed Vehicles up to TARGET (420)
    const { rows: vehCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM vehicles`);
    const vehNeeded = Math.max(0, TARGET - vehCnt[0].c);
    const carModels = [
      ['Maruti Swift VXi', 'Maruti Suzuki'],
      ['Hyundai i20 Sportz', 'Hyundai'],
      ['Tata Tiago XT', 'Tata'],
      ['Toyota Glanza G', 'Toyota'],
    ];
    const twoWModels = [
      ['Honda Activa 6G', 'Honda'],
      ['TVS Jupiter 125', 'TVS'],
      ['Suzuki Access 125', 'Suzuki'],
    ];

    for (let i = 1; i <= vehNeeded; i++) {
      const idx = vehCnt[0].c + i;
      const isTwoW = idx % 4 === 0;
      const [model, mfg] = isTwoW
        ? twoWModels[idx % twoWModels.length]
        : carModels[idx % carModels.length];
      const reg = `TN 38 FG ${String(1000 + idx).padStart(4, '0')}`;
      const status = idx % 20 === 0 ? 'Under Maintenance' : idx % 15 === 0 ? 'In Use' : 'Available';

      await client.query(
        `INSERT INTO vehicles (
           registration_number, name, model, vehicle_type, manufacturer,
           manufacturing_year, fuel_type, transmission, odometer_reading, status,
           last_service_date, next_service_date
         )
         VALUES ($1,$2,$3,$4,$5,$6,'Petrol',$7,$8,$9,$10::date,$11::date)
         ON CONFLICT (registration_number) DO NOTHING`,
        [
          reg,
          `${model} #${idx}`,
          `${model} (${2021 + (idx % 4)})`,
          isTwoW ? 'Two-Wheeler' : 'Car',
          mfg,
          2021 + (idx % 4),
          isTwoW ? 'Automatic' : idx % 3 === 0 ? 'Automatic' : 'Manual',
          5000 + idx * 95,
          status,
          addDays(today, -(10 + (idx % 25))),
          addDays(today, 60 + (idx % 40)),
        ]
      );
    }

    const { rows: allLearners } = await client.query<{
      id: string;
      user_id: string | null;
      course_id: string | null;
      course_name: string;
      total_fee: string;
      amount_paid: string;
      payment_status: string;
      enrolled_date: string;
      primary_instructor_id: string | null;
    }>(`SELECT id, user_id, course_id, course_name, total_fee, amount_paid, payment_status, enrolled_date::text AS enrolled_date, primary_instructor_id FROM learners`);

    const { rows: allVehicles } = await client.query<{
      id: string;
      registration_number: string;
      vehicle_type: string;
      odometer_reading: number;
    }>(`SELECT id, registration_number, vehicle_type, odometer_reading FROM vehicles`);

    // 4. Seed Payments up to TARGET (420)
    const { rows: payCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM payments`);
    let payTotal = payCnt[0].c;
    for (let i = 0; i < allLearners.length && payTotal < TARGET; i++) {
      const l = allLearners[i];
      const paid = Number(l.amount_paid);
      if (paid <= 0) continue;
      const exists = await client.query(`SELECT id FROM payments WHERE learner_id = $1 LIMIT 1`, [l.id]);
      if (!exists.rows[0]) {
        await client.query(
          `INSERT INTO payments (
             learner_id, course_id, course_name, total_fee, amount_paid,
             method, status, refund_status, payment_date, notes
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,'None',$8::date,'Course fee payment in ₹')`,
          [
            l.id,
            l.course_id,
            l.course_name,
            Number(l.total_fee),
            paid,
            payMethods[i % payMethods.length],
            l.payment_status === 'Paid' ? 'Paid' : 'Partial',
            l.enrolled_date,
          ]
        );
        payTotal += 1;
      }
    }

    if (payTotal < TARGET) {
      const partialLearners = await client.query<{
        id: string;
        course_id: string | null;
        course_name: string;
        total_fee: string;
        amount_paid: string;
      }>(
        `SELECT id, course_id, course_name, total_fee, amount_paid
         FROM learners WHERE payment_status = 'Partial' LIMIT $1`,
        [TARGET - payTotal]
      );
      for (const l of partialLearners.rows) {
        const rem = Math.max(0, Number(l.total_fee) - Number(l.amount_paid));
        if (rem <= 0) continue;
        await client.query(
          `INSERT INTO payments (
             learner_id, course_id, course_name, total_fee, amount_paid,
             method, status, refund_status, payment_date, notes
           )
           VALUES ($1,$2,$3,$4,$5,'UPI','Paid','None',CURRENT_DATE,'Final balance settlement in ₹')`,
          [l.id, l.course_id, l.course_name, Number(l.total_fee), rem]
        );
        await client.query(
          `UPDATE learners SET amount_paid = total_fee, payment_status = 'Paid' WHERE id = $1`,
          [l.id]
        );
        payTotal += 1;
      }
    }

    // 5. Seed Bookings + Lesson Records + Attendance Records up to TARGET+ (440 bookings, 420+ lesson_records & attendance)
    const { rows: bkgCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM bookings`);
    const { rows: lrCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM lesson_records`);
    const { rows: attCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM attendance_records`);

    let curBkg = bkgCnt[0].c;
    let curLr = lrCnt[0].c;
    let curAtt = attCnt[0].c;

    for (let i = 0; i < Math.max(allLearners.length, 450) && (curBkg < 440 || curLr < TARGET || curAtt < TARGET); i++) {
      const lrn = allLearners[i % allLearners.length];
      const ins = allInstructors[i % allInstructors.length];
      const veh = allVehicles[i % allVehicles.length];
      const dayOffset = -((i % 28) + 1); // past 28 days so Completed is valid
      const dateStr = addDays(today, dayOffset);
      const slot = SLOTS[Math.floor(i / 45) % SLOTS.length];

      // Ensure unique (learner, date, slot) & (instructor, date, slot) & (vehicle, date, slot)
      const clash = await client.query(
        `SELECT id FROM bookings
         WHERE booking_date = $1::date AND start_time = $2::time
           AND (learner_id = $3 OR instructor_id = $4 OR vehicle_id = $5)
         LIMIT 1`,
        [dateStr, slot.start, lrn.id, ins.id, veh.id]
      );
      if (clash.rows[0]) continue;

      const bRes = await client.query<{ id: string }>(
        `INSERT INTO bookings (
           learner_id, instructor_id, vehicle_id, course_id, lesson_type,
           booking_date, start_time, end_time, status, notes
         )
         VALUES ($1,$2,$3,$4,'Practical Driving',$5::date,$6::time,$7::time,'Completed','Scheduled training session')
         RETURNING id`,
        [lrn.id, ins.id, veh.id, lrn.course_id, dateStr, slot.start, slot.end]
      );
      const bookingId = bRes.rows[0].id;
      curBkg += 1;

      if (curLr < TARGET) {
        const rating = (i % 3) + 3;
        await client.query(
          `INSERT INTO lesson_records (booking_id, instructor_id, learner_id, topics, skill_scores, remarks, rating)
           VALUES ($1,$2,$3,'City Driving & Control',$4,'Consistent progress.',$5)
           ON CONFLICT (booking_id) DO NOTHING`,
          [
            bookingId,
            ins.id,
            lrn.id,
            JSON.stringify({ vehicleFamiliarity: 82, steering: 80, gearClutch: 78, roadAwareness: 84 }),
            rating,
          ]
        );
        curLr += 1;
      }

      if (curAtt < TARGET) {
        await client.query(
          `INSERT INTO attendance_records (
             booking_id, learner_id, instructor_id, attendance_scope,
             attendance_date, status, course_name, lesson_time, remarks
           )
           VALUES ($1,$2,$3,'LEARNER',$4::date,'PRESENT',$5,$6,'Attended on time')`,
          [bookingId, lrn.id, ins.id, dateStr, lrn.course_name, `${slot.start} – ${slot.end}`]
        );
        curAtt += 1;
      }
    }

    // 6. Maintenance Records up to TARGET (420)
    const { rows: mCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM maintenance_records`);
    for (let i = 0; i < allVehicles.length && mCnt[0].c + i < TARGET; i++) {
      const v = allVehicles[i];
      await client.query(
        `INSERT INTO maintenance_records (
           vehicle_id, maintenance_type, description, service_date, next_service_date,
           cost, service_provider, odometer_at_service, status, remarks
         )
         VALUES ($1,'Periodic Service','Scheduled inspection & oil change',$2::date,$3::date,$4,'FirstGear Workshop',$5,'Completed','All checks passed')`,
        [
          v.id,
          addDays(today, -(5 + (i % 25))),
          addDays(today, 85),
          v.vehicle_type === 'Two-Wheeler' ? 1350 : 2950,
          Math.max(500, v.odometer_reading - 300),
        ]
      );
    }

    // 7. Vehicle Documents up to TARGET (420)
    const { rows: dCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM vehicle_documents`);
    for (let i = 0; i < allVehicles.length && dCnt[0].c + i < TARGET; i++) {
      const v = allVehicles[i];
      const offset = i % 30 === 0 ? -3 : i % 15 === 0 ? 5 : i % 10 === 0 ? 20 : 180;
      const status = offset < 0 ? 'Expired' : offset <= 30 ? 'Expiring Soon' : 'Valid';
      await client.query(
        `INSERT INTO vehicle_documents (
           vehicle_id, document_type, document_number, issue_date, expiry_date, is_mandatory, status, file_name
         )
         VALUES ($1,'Registration Certificate',$2,$3::date,$4::date,TRUE,$5,'rc_doc.pdf')`,
        [v.id, `RC-${v.registration_number.replace(/\s+/g, '')}`, addDays(today, -300), addDays(today, offset), status]
      );
    }

    // 8. Vehicle Expenses up to TARGET (420)
    const { rows: eCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM vehicle_expenses`);
    const expTypes = ['Fuel', 'Insurance', 'Repairs', 'Other'] as const;
    for (let i = 0; i < allVehicles.length && eCnt[0].c + i < TARGET; i++) {
      const v = allVehicles[i];
      await client.query(
        `INSERT INTO vehicle_expenses (vehicle_id, expense_type, expense_date, amount, description, is_demo)
         VALUES ($1,$2,$3::date,$4,'Fleet operating expense',TRUE)`,
        [
          v.id,
          expTypes[i % expTypes.length],
          addDays(today, -(1 + (i % 25))),
          v.vehicle_type === 'Two-Wheeler' ? 750 : 2100,
        ]
      );
    }

    // 9. Leave Requests up to TARGET (420)
    const { rows: lvCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM leave_requests`);
    let curLv = lvCnt[0].c;
    const lvStatuses = ['Pending', 'Approved', 'Rejected'] as const;
    for (let i = 0; i < allInstructors.length && curLv < TARGET; i++) {
      const ins = allInstructors[i];
      if (!ins.user_id) continue;
      const from = addDays(today, 3 + (i % 20));
      await client.query(
        `INSERT INTO leave_requests (requester_id, requester_role, from_date, to_date, reason, status)
         VALUES ($1,'instructor',$2::date,$3::date,'Scheduled personal leave',$4)`,
        [ins.user_id, from, from, lvStatuses[i % lvStatuses.length]]
      );
      curLv += 1;
    }

    // 10. Licence Records up to TARGET (420)
    const { rows: licCnt } = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM licence_records`);
    let curLic = licCnt[0].c;
    for (let i = 0; i < allLearners.length && curLic < TARGET; i++) {
      const l = allLearners[i];
      await client.query(
        `INSERT INTO licence_records (learner_id, licence_type, application_status, application_date, test_result)
         VALUES ($1,'Driving Licence','Applied',$2::date,'Pending')`,
        [l.id, l.enrolled_date]
      );
      curLic += 1;
    }

    await client.query('COMMIT');
    console.log('Per-table 400-500 scale seed completed.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await closeDatabase();
  }
}

seedPerTableScale().catch((err) => {
  console.error('Per-table seed failed:', err);
  process.exit(1);
});
