import 'dotenv/config';
import { pool, closeDatabase } from '../config/database';

function addDays(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function seedReviewData() {
  const client = await pool.connect();
  const today = new Date().toISOString().slice(0, 10);

  try {
    await client.query('BEGIN');

    // Fetch existing reference rows
    const { rows: courses } = await client.query<{ id: string; title: string }>(
      `SELECT id, title FROM courses`
    );
    const { rows: instructors } = await client.query<{
      id: string;
      user_id: string | null;
      name: string;
      email: string;
    }>(`SELECT id, user_id, name, email FROM instructors`);
    const { rows: learners } = await client.query<{
      id: string;
      user_id: string | null;
      name: string;
      email: string;
      course_id: string | null;
      course_name: string;
      total_fee: string;
      amount_paid: string;
    }>(`SELECT id, user_id, name, email, course_id, course_name, total_fee, amount_paid FROM learners`);
    const { rows: vehicles } = await client.query<{
      id: string;
      registration_number: string;
      model: string;
      status: string;
    }>(`SELECT id, registration_number, model, status FROM vehicles`);
    const { rows: staffUsers } = await client.query<{
      id: string;
      name: string;
      email: string;
    }>(`SELECT id, name, email FROM users WHERE role = 'staff'`);
    const { rows: adminUsers } = await client.query<{ id: string }>(
      `SELECT id FROM users WHERE role = 'admin' LIMIT 1`
    );

    const byInsEmail = (email: string) =>
      instructors.find((i) => i.email.toLowerCase() === email.toLowerCase()) ?? instructors[0];
    const byLrnEmail = (email: string) =>
      learners.find((l) => l.email.toLowerCase() === email.toLowerCase());
    const byCourseTitle = (title: string) =>
      courses.find((c) => c.title.toLowerCase() === title.toLowerCase()) ?? courses[0];

    const david = byInsEmail('david.miller@firstgear.com');
    const hannah = byInsEmail('hannah.brooks@firstgear.com');
    const carlos = byInsEmail('carlos.mendez@firstgear.com');
    const rukshana = byInsEmail('rukshana.s2024cse@sece.ac.in');

    const availVehicles = vehicles.filter((v) => v.status === 'Available');
    const v1 = availVehicles[0] ?? vehicles[0];
    const v2 = availVehicles[1] ?? v1;
    const v3 = availVehicles[2] ?? v1;

    // 1. Link primary_instructor_id on learners + ensure qualifications on instructors
    const primaryLinks: Array<[string, string | undefined]> = [
      ['priya.sharma@firstgear.com', david?.id],
      ['sophia.chen@example.com', david?.id],
      ['amara.patel@example.com', david?.id],
      ['liam.oconnor@example.com', hannah?.id],
      ['ethan.alvarez@example.com', hannah?.id],
      ['noah.takahashi@example.com', carlos?.id],
      ['keerthiaanand77@gmail.com', rukshana?.id ?? david?.id],
    ];
    for (const [email, insId] of primaryLinks) {
      if (!insId) continue;
      await client.query(
        `UPDATE learners SET primary_instructor_id = COALESCE(primary_instructor_id, $1)
         WHERE LOWER(email) = LOWER($2)`,
        [insId, email]
      );
    }

    await client.query(
      `UPDATE instructors
       SET qualification = COALESCE(NULLIF(qualification, ''), 'Certified Driving Instructor (LMV & 2W)')`
    );

    // 2. Seed rich Bookings (Completed past + Today + Upcoming)
    interface SeedBooking {
      learnerEmail: string;
      instructorId: string;
      vehicleId: string;
      courseTitle: string;
      lessonType: string;
      date: string;
      startTime: string;
      endTime: string;
      status: 'Scheduled' | 'Rescheduled' | 'Completed' | 'Cancelled';
      notes: string;
      topics?: string;
      rating?: number;
      remarks?: string;
      skillScores?: Record<string, number>;
    }

    const seedBookings: SeedBooking[] = [
      // Priya Sharma (Learner demo account) - Completed + Today + Upcoming
      {
        learnerEmail: 'priya.sharma@firstgear.com',
        instructorId: david.id,
        vehicleId: v1.id,
        courseTitle: 'Car Learner',
        lessonType: 'Vehicle Controls & Starting',
        date: addDays(today, -6),
        startTime: '08:00',
        endTime: '09:00',
        status: 'Completed',
        notes: 'Completed cockpit drill and clutch biting point.',
        topics: 'Vehicle Controls, Mirror Adjustment & Smooth Moving Off',
        rating: 5,
        remarks: 'Excellent posture and smooth clutch release on first session.',
        skillScores: {
          vehicleFamiliarity: 90,
          vehicleControls: 88,
          startingStopping: 84,
          steering: 80,
          gearClutch: 78,
        },
      },
      {
        learnerEmail: 'priya.sharma@firstgear.com',
        instructorId: david.id,
        vehicleId: v1.id,
        courseTitle: 'Car Learner',
        lessonType: 'City Traffic Practice',
        date: addDays(today, -3),
        startTime: '09:00',
        endTime: '10:00',
        status: 'Completed',
        notes: 'Practised urban intersections and lane discipline.',
        topics: 'Urban Junctions, Lane Discipline & Traffic Signs',
        rating: 4,
        remarks: 'Good awareness of traffic signs; keep checking blind spots before lane changes.',
        skillScores: {
          roadPositioning: 82,
          trafficSigns: 86,
          laneChanging: 68,
          junctionHandling: 76,
          turning: 80,
        },
      },
      {
        learnerEmail: 'priya.sharma@firstgear.com',
        instructorId: david.id,
        vehicleId: v1.id,
        courseTitle: 'Car Learner',
        lessonType: 'Parking & Reversing',
        date: addDays(today, -1),
        startTime: '10:00',
        endTime: '11:00',
        status: 'Completed',
        notes: 'Parallel parking and hill start practice.',
        topics: 'Parallel Parking, Reverse Bay & Hill Starts',
        rating: 4,
        remarks: 'Solid hill starts; practise parallel parking alignment once more.',
        skillScores: {
          parking: 66,
          reversing: 72,
          hillStarts: 85,
          defensiveDriving: 80,
          emergencyAwareness: 84,
        },
      },
      {
        learnerEmail: 'priya.sharma@firstgear.com',
        instructorId: david.id,
        vehicleId: v1.id,
        courseTitle: 'Car Learner',
        lessonType: 'Highway & Lane Control',
        date: today,
        startTime: '15:00',
        endTime: '16:00',
        status: 'Scheduled',
        notes: 'Scheduled afternoon highway merging session.',
      },
      {
        learnerEmail: 'priya.sharma@firstgear.com',
        instructorId: david.id,
        vehicleId: v1.id,
        courseTitle: 'Car Learner',
        lessonType: 'Mock Test Preparation',
        date: addDays(today, 2),
        startTime: '09:00',
        endTime: '10:00',
        status: 'Scheduled',
        notes: 'Pre-assessment mock route.',
      },
      // Sophia Chen (David Miller)
      {
        learnerEmail: 'sophia.chen@example.com',
        instructorId: david.id,
        vehicleId: v2.id,
        courseTitle: 'Car Learner',
        lessonType: 'Practical Driving',
        date: addDays(today, -2),
        startTime: '11:00',
        endTime: '12:00',
        status: 'Completed',
        notes: 'Steady city driving.',
        topics: 'Roundabouts & Pedestrian Crossings',
        rating: 5,
        remarks: 'Very confident observation and braking control.',
        skillScores: {
          vehicleFamiliarity: 92,
          startingStopping: 88,
          steering: 86,
          roadPositioning: 84,
        },
      },
      {
        learnerEmail: 'sophia.chen@example.com',
        instructorId: david.id,
        vehicleId: v2.id,
        courseTitle: 'Car Learner',
        lessonType: 'City Traffic Practice',
        date: today,
        startTime: '10:00',
        endTime: '11:00',
        status: 'Scheduled',
        notes: 'Morning city slot.',
      },
      // Amara Patel (David Miller)
      {
        learnerEmail: 'amara.patel@example.com',
        instructorId: david.id,
        vehicleId: v1.id,
        courseTitle: 'Car Learner',
        lessonType: 'Practical Driving',
        date: addDays(today, 1),
        startTime: '14:00',
        endTime: '15:00',
        status: 'Rescheduled',
        notes: 'Rescheduled to afternoon slot.',
      },
      // Liam O'Connor (Hannah Brooks)
      {
        learnerEmail: 'liam.oconnor@example.com',
        instructorId: hannah.id,
        vehicleId: v2.id,
        courseTitle: 'Car + Licence',
        lessonType: 'RTO Track Practice',
        date: addDays(today, -4),
        startTime: '08:00',
        endTime: '09:00',
        status: 'Completed',
        notes: '8-track and H-track reverse practice.',
        topics: 'RTO Test Track & Reverse Manoeuvres',
        rating: 5,
        remarks: 'Ready for RTO test booking.',
        skillScores: {
          parking: 90,
          reversing: 88,
          turning: 86,
          gearClutch: 90,
        },
      },
      {
        learnerEmail: 'liam.oconnor@example.com',
        instructorId: hannah.id,
        vehicleId: v2.id,
        courseTitle: 'Car + Licence',
        lessonType: 'Mock Test Preparation',
        date: today,
        startTime: '11:00',
        endTime: '12:00',
        status: 'Scheduled',
        notes: 'Final mock test before RTO day.',
      },
      // Ethan Alvarez (Hannah Brooks)
      {
        learnerEmail: 'ethan.alvarez@example.com',
        instructorId: hannah.id,
        vehicleId: v3.id,
        courseTitle: 'Refresher',
        lessonType: 'Confidence Refresher',
        date: addDays(today, -1),
        startTime: '16:00',
        endTime: '17:00',
        status: 'Completed',
        notes: 'Evening traffic confidence session.',
        topics: 'Defensive Driving & Tight Lane Navigation',
        rating: 4,
        remarks: 'Great improvement in mirror checks.',
        skillScores: {
          defensiveDriving: 82,
          laneChanging: 78,
          steering: 84,
        },
      },
      // Keerthi Aanand (Rukshana / David)
      {
        learnerEmail: 'keerthiaanand77@gmail.com',
        instructorId: (rukshana ?? david).id,
        vehicleId: v3.id,
        courseTitle: 'Car Learner',
        lessonType: 'Practical Driving',
        date: today,
        startTime: '16:00',
        endTime: '17:00',
        status: 'Scheduled',
        notes: 'Basic controls and steering practice.',
      },
    ];

    for (const sb of seedBookings) {
      const lrn = byLrnEmail(sb.learnerEmail);
      const crs = byCourseTitle(sb.courseTitle);
      if (!lrn || !crs) continue;

      const existing = await client.query<{ id: string }>(
        `SELECT id FROM bookings
         WHERE learner_id = $1 AND booking_date = $2::date AND start_time = $3::time
         LIMIT 1`,
        [lrn.id, sb.date, sb.startTime]
      );

      let bookingId = existing.rows[0]?.id;
      if (!bookingId) {
        const ins = await client.query<{ id: string }>(
          `INSERT INTO bookings (
             learner_id, instructor_id, vehicle_id, course_id, lesson_type,
             booking_date, start_time, end_time, status, notes
           )
           VALUES ($1, $2, $3, $4, $5, $6::date, $7::time, $8::time, $9, $10)
           RETURNING id`,
          [
            lrn.id,
            sb.instructorId,
            sb.vehicleId,
            crs.id,
            sb.lessonType,
            sb.date,
            sb.startTime,
            sb.endTime,
            sb.status,
            sb.notes,
          ]
        );
        bookingId = ins.rows[0].id;
      }

      if (sb.status === 'Completed' && bookingId) {
        await client.query(
          `INSERT INTO lesson_records (
             booking_id, instructor_id, learner_id, topics, skill_scores, remarks, rating
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (booking_id) DO NOTHING`,
          [
            bookingId,
            sb.instructorId,
            lrn.id,
            sb.topics ?? sb.lessonType,
            JSON.stringify(sb.skillScores ?? {}),
            sb.remarks ?? sb.notes,
            sb.rating ?? 4,
          ]
        );

        const attExists = await client.query(
          `SELECT id FROM attendance_records WHERE booking_id = $1 LIMIT 1`,
          [bookingId]
        );
        if (!attExists.rows[0]) {
          await client.query(
            `INSERT INTO attendance_records (
               booking_id, learner_id, instructor_id, attendance_scope, attendance_date,
               status, remarks
             )
             VALUES ($1, $2, $3, 'LEARNER', $4::date, 'PRESENT', $5)`,
            [
              bookingId,
              lrn.id,
              sb.instructorId,
              sb.date,
              `${sb.courseTitle} — ${sb.lessonType}: Attended lesson on time.`,
            ]
          );
        }
      }
    }

    // 3. Seed Today's Employee Attendance (Instructors + Staff)
    for (const ins of instructors) {
      const exists = await client.query(
        `SELECT id FROM attendance_records
         WHERE attendance_scope = 'EMPLOYEE' AND instructor_id = $1 AND attendance_date = $2::date
         LIMIT 1`,
        [ins.id, today]
      );
      if (!exists.rows[0]) {
        await client.query(
          `INSERT INTO attendance_records (
             instructor_id, user_id, attendance_scope, attendance_date, status, remarks
           )
           VALUES ($1, $2, 'EMPLOYEE', $3::date, 'PRESENT', 'On duty')`,
          [ins.id, ins.user_id, today]
        );
      }
    }
    for (const st of staffUsers) {
      const exists = await client.query(
        `SELECT id FROM attendance_records
         WHERE attendance_scope = 'EMPLOYEE' AND user_id = $1 AND attendance_date = $2::date
         LIMIT 1`,
        [st.id, today]
      );
      if (!exists.rows[0]) {
        await client.query(
          `INSERT INTO attendance_records (
             user_id, attendance_scope, attendance_date, status, remarks
           )
           VALUES ($1, 'EMPLOYEE', $2::date, 'PRESENT', 'Front desk shift')`,
          [st.id, today]
        );
      }
    }

    // 4. Seed Payment record for Priya Sharma (matching her amount_paid = 7500)
    const priya = byLrnEmail('priya.sharma@firstgear.com');
    const carLearnerCourse = byCourseTitle('Car Learner');
    if (priya && carLearnerCourse) {
      const priyaPay = await client.query(
        `SELECT id FROM payments WHERE learner_id = $1 LIMIT 1`,
        [priya.id]
      );
      if (!priyaPay.rows[0]) {
        await client.query(
          `INSERT INTO payments (
             learner_id, course_id, course_name, total_fee, amount_paid, method, status, refund_status, payment_date, notes
           )
           VALUES ($1, $2, $3, 7500, 7500, 'UPI', 'Paid', 'None', $4::date, 'Full course fee settled via UPI')`,
          [priya.id, carLearnerCourse.id, carLearnerCourse.title, addDays(today, -7)]
        );
      }
    }

    // 5. Sync learners.lessons_completed with actual Completed bookings count (keep >= current)
    await client.query(`
      UPDATE learners l
      SET lessons_completed = GREATEST(
        l.lessons_completed,
        COALESCE((
          SELECT COUNT(*)::int FROM bookings b
          WHERE b.learner_id = l.id AND b.status = 'Completed'
        ), 0)
      )
    `);

    // 6. Seed Leave Requests (Instructor + Learner) if sparse
    const { rows: lrCount } = await client.query<{ c: number }>(
      `SELECT COUNT(*)::int AS c FROM leave_requests`
    );
    if (lrCount[0].c < 4) {
      if (carlos?.user_id) {
        await client.query(
          `INSERT INTO leave_requests (requester_id, requester_role, from_date, to_date, reason, status)
           VALUES ($1, 'instructor', $2::date, $3::date, 'Family function out of town', 'Pending')`,
          [carlos.user_id, addDays(today, 5), addDays(today, 6)]
        );
      }
      if (priya?.user_id) {
        await client.query(
          `INSERT INTO leave_requests (requester_id, requester_role, from_date, to_date, reason, status)
           VALUES ($1, 'learner', $2::date, $3::date, 'College exam schedule', 'Pending')`,
          [priya.user_id, addDays(today, 4), addDays(today, 4)]
        );
      }
    }

    // 7. Seed Maintenance & Vehicle Documents across all vehicles
    const adminId = adminUsers[0]?.id ?? null;
    for (const v of vehicles) {
      const mEx = await client.query(
        `SELECT id FROM maintenance_records WHERE vehicle_id = $1 LIMIT 1`,
        [v.id]
      );
      if (!mEx.rows[0]) {
        const isMaint = v.status === 'Under Maintenance';
        await client.query(
          `INSERT INTO maintenance_records (
             vehicle_id, maintenance_type, description, service_date, next_service_date,
             cost, service_provider, status, remarks
           )
           VALUES ($1, $2, $3, $4::date, $5::date, $6, 'FirstGear Authorized Garage', $7, $8)`,
          [
            v.id,
            isMaint ? 'Brake & Clutch Overhaul' : 'Periodic 10,000 km Service',
            isMaint ? 'Dual-control brake cable & clutch plate replacement' : 'Engine oil, filter, and dual-control inspection',
            isMaint ? today : addDays(today, -15),
            addDays(today, 90),
            isMaint ? 6500 : 2800,
            isMaint ? 'In Progress' : 'Completed',
            isMaint ? 'Vehicle held in bay until road test passes.' : 'All safety checks passed.',
          ]
        );
      }

      const dEx = await client.query(
        `SELECT id FROM vehicle_documents WHERE vehicle_id = $1 LIMIT 1`,
        [v.id]
      );
      if (!dEx.rows[0]) {
        await client.query(
          `INSERT INTO vehicle_documents (
             vehicle_id, document_type, document_number, issue_date, expiry_date, is_mandatory, status, file_name
           )
           VALUES
             ($1, 'Insurance', $2, $3::date, $4::date, TRUE, $5, 'insurance_policy.pdf'),
             ($1, 'Pollution Certificate', $6, $3::date, $7::date, TRUE, 'Valid', 'puc_cert.pdf')`,
          [
            v.id,
            `INS-${v.registration_number.replace(/\s+/g, '')}`,
            addDays(today, -180),
            v.id === v2.id ? addDays(today, 12) : addDays(today, 180),
            v.id === v2.id ? 'Expiring Soon' : 'Valid',
            `PUC-${v.registration_number.replace(/\s+/g, '')}`,
            addDays(today, 150),
          ]
        );
      }
    }

    await client.query('COMMIT');
    console.log('Review seed data populated successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await closeDatabase();
  }
}

seedReviewData().catch((err) => {
  console.error('Review seed failed:', err);
  process.exit(1);
});
