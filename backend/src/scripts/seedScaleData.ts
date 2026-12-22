import 'dotenv/config';
import bcrypt from 'bcrypt';
import { pool, closeDatabase } from '../config/database';

function addDays(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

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

const LESSON_TOPICS = [
  {
    type: 'Vehicle Controls & Starting',
    topic: 'Cockpit Drill, Mirror Checks & Smooth Moving Off',
    remarks: 'Good clutch control and steady steering alignment.',
  },
  {
    type: 'City Traffic Practice',
    topic: 'Urban Intersections, Signals & Lane Discipline',
    remarks: 'Maintained safe following distance; keep checking side mirrors.',
  },
  {
    type: 'Turning & Junctions',
    topic: 'Left/Right Turns, Roundabouts & Right of Way',
    remarks: 'Smooth gear downshifts before entering junctions.',
  },
  {
    type: 'Parking & Reversing',
    topic: 'Parallel Parking, Reverse Bay & Three-Point Turn',
    remarks: 'Accurate reference-point judgement during reverse manoeuvres.',
  },
  {
    type: 'Highway & Lane Control',
    topic: 'Highway Merging, Overtaking & Speed Regulation',
    remarks: 'Confident lane changes with timely indicator usage.',
  },
  {
    type: 'Hill Starts & Defensive Driving',
    topic: 'Slope Control, Hazard Perception & Emergency Braking',
    remarks: 'Zero rollback on hill starts and calm hazard response.',
  },
];

async function seedScaleData() {
  const client = await pool.connect();
  const today = new Date().toISOString().slice(0, 10);
  const demoPasswordHash = await bcrypt.hash('FirstGear@2026', 10);

  try {
    await client.query('BEGIN');

    // 1. Fetch existing courses
    const { rows: courses } = await client.query<{
      id: string;
      title: string;
      fee: string;
      lesson_package_count: number;
      vehicle_category: string;
    }>(`SELECT id, title, fee, lesson_package_count, vehicle_category FROM courses`);

    const courseByTitle = (title: string) =>
      courses.find((c) => c.title.toLowerCase() === title.toLowerCase()) ?? courses[0];

    // 2. Add 2 realistic Staff members (if not already present)
    const newStaff = [
      { name: 'Meenakshi Sundaram', email: 'meenakshi.s@firstgear.com', phone: '9842101122' },
      { name: 'Arjun Karthik', email: 'arjun.k@firstgear.com', phone: '9842101133' },
    ];
    for (const st of newStaff) {
      await client.query(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, 'staff', $4, 'Active')
         ON CONFLICT (email) DO NOTHING`,
        [st.name, st.email, demoPasswordHash, st.phone]
      );
    }

    // 3. Add 4 realistic Instructors (total ~9 instructors)
    const newInstructors = [
      {
        name: 'Vikramaditya Rao',
        email: 'vikram.rao@firstgear.com',
        phone: '9843202201',
        gender: 'Male',
        licence: 'TN38-20160045121',
        courses: ['Car Learner', 'Car + Licence'],
        days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        qual: 'Senior LMV & Defensive Driving Instructor (9 yrs exp)',
      },
      {
        name: 'Ananya Krishnan',
        email: 'ananya.k@firstgear.com',
        phone: '9843202202',
        gender: 'Female',
        licence: 'TN37-20180088234',
        courses: ['Two-Wheeler', 'Refresher'],
        days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        qual: 'Certified Two-Wheeler & City Confidence Trainer',
      },
      {
        name: 'Prakash Narayanan',
        email: 'prakash.n@firstgear.com',
        phone: '9843202203',
        gender: 'Male',
        licence: 'TN36-20150031987',
        courses: ['Car + Licence', 'Refresher'],
        days: ['Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        qual: 'RTO Track & LMV Dual-Control Specialist',
      },
      {
        name: 'Divya Bharathi',
        email: 'divya.b@firstgear.com',
        phone: '9843202204',
        gender: 'Female',
        licence: 'TN38-20190056712',
        courses: ['Car Learner', 'Two-Wheeler'],
        days: ['Mon', 'Wed', 'Thu', 'Fri', 'Sat'],
        qual: 'Certified LMV & Two-Wheeler Instructor',
      },
    ];

    for (const ins of newInstructors) {
      const uRes = await client.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, 'instructor', $4, 'Active')
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [ins.name, ins.email, demoPasswordHash, ins.phone]
      );
      await client.query(
        `INSERT INTO instructors (
           user_id, name, email, phone, gender, licence_number, courses, availability_days, status, qualification
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Active', $9)
         ON CONFLICT (email) DO NOTHING`,
        [
          uRes.rows[0].id,
          ins.name,
          ins.email,
          ins.phone,
          ins.gender,
          ins.licence,
          ins.courses,
          ins.days,
          ins.qual,
        ]
      );
    }

    // 4. Add 5 realistic Vehicles (2 Two-Wheelers + 3 Cars, total 10 vehicles)
    const newVehicles = [
      {
        reg: 'TN 38 CM 2104',
        name: 'Activa 6G Training',
        model: 'Honda Activa 6G (2024)',
        type: 'Two-Wheeler',
        mfg: 'Honda',
        year: 2024,
        fuel: 'Petrol',
        trans: 'Automatic',
        odo: 8420,
        status: 'Available',
      },
      {
        reg: 'TN 38 CM 3319',
        name: 'Jupiter Balance Trainer',
        model: 'TVS Jupiter 125 (2023)',
        type: 'Two-Wheeler',
        mfg: 'TVS',
        year: 2023,
        fuel: 'Petrol',
        trans: 'Automatic',
        odo: 12650,
        status: 'Available',
      },
      {
        reg: 'TN 37 FG 4408',
        name: 'i20 Dual Control',
        model: 'Hyundai i20 Sportz (2024)',
        type: 'Car',
        mfg: 'Hyundai',
        year: 2024,
        fuel: 'Petrol',
        trans: 'Manual',
        odo: 14900,
        status: 'Available',
      },
      {
        reg: 'TN 36 FG 5512',
        name: 'Tiago City Trainer',
        model: 'Tata Tiago XT (2023)',
        type: 'Car',
        mfg: 'Tata',
        year: 2023,
        fuel: 'Petrol',
        trans: 'Manual',
        odo: 21340,
        status: 'Available',
      },
      {
        reg: 'TN 38 FG 7781',
        name: 'Glanza Auto Trainer',
        model: 'Toyota Glanza AMT (2024)',
        type: 'Car',
        mfg: 'Toyota',
        year: 2024,
        fuel: 'Petrol',
        trans: 'Automatic',
        odo: 9850,
        status: 'Available',
      },
    ];

    for (const v of newVehicles) {
      await client.query(
        `INSERT INTO vehicles (
           registration_number, name, model, vehicle_type, manufacturer,
           manufacturing_year, fuel_type, transmission, odometer_reading, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (registration_number) DO NOTHING`,
        [v.reg, v.name, v.model, v.type, v.mfg, v.year, v.fuel, v.trans, v.odo, v.status]
      );
    }

    // Fetch all instructors & vehicles
    const { rows: allInstructors } = await client.query<{
      id: string;
      user_id: string | null;
      name: string;
      email: string;
      courses: string[];
    }>(`SELECT id, user_id, name, email, courses FROM instructors WHERE status = 'Active'`);

    const { rows: allVehicles } = await client.query<{
      id: string;
      registration_number: string;
      model: string;
      vehicle_type: string;
      odometer_reading: number;
      status: string;
    }>(`SELECT id, registration_number, model, vehicle_type, odometer_reading, status FROM vehicles`);

    const availCars = allVehicles.filter((v) => v.status === 'Available' && v.vehicle_type === 'Car');
    const availTwoWheelers = allVehicles.filter(
      (v) => v.status === 'Available' && v.vehicle_type === 'Two-Wheeler'
    );

    // 5. Add 28 realistic Learners (total 35 learners)
    const learnerProfiles = [
      { name: 'Aarav Subramanian', city: 'RS Puram, Coimbatore', course: 'Car Learner', paidRatio: 1 },
      { name: 'Bhavya Venkatesh', city: 'Saibaba Colony, Coimbatore', course: 'Car + Licence', paidRatio: 0.6 },
      { name: 'Charan Rajagopal', city: 'Peelamedu, Coimbatore', course: 'Two-Wheeler', paidRatio: 1 },
      { name: 'Deepika Murugan', city: 'Gandhipuram, Coimbatore', course: 'Car Learner', paidRatio: 0.5 },
      { name: 'Eswar Balakrishnan', city: 'Singanallur, Coimbatore', course: 'Car + Licence', paidRatio: 1 },
      { name: 'Fathima Begum', city: 'Ukkadam, Coimbatore', course: 'Two-Wheeler', paidRatio: 1 },
      { name: 'Gokulnath Senthil', city: 'Vadavalli, Coimbatore', course: 'Car Learner', paidRatio: 0 },
      { name: 'Harini Balasubramanian', city: 'Race Course, Coimbatore', course: 'Car + Licence', paidRatio: 1 },
      { name: 'Ishaanth Kumar', city: 'Tidel Park, Coimbatore', course: 'Refresher', paidRatio: 1 },
      { name: 'Janani Palanisamy', city: 'Saravanampatti, Coimbatore', course: 'Car Learner', paidRatio: 0.7 },
      { name: 'Karthikeyan Velu', city: 'Thudiyalur, Coimbatore', course: 'Two-Wheeler', paidRatio: 1 },
      { name: 'Lavanya Natarajan', city: 'Kovaipudur, Coimbatore', course: 'Car Learner', paidRatio: 1 },
      { name: 'Madhav Krishnan', city: 'Pollachi Rd, Coimbatore', course: 'Car + Licence', paidRatio: 0.5 },
      { name: 'Nandhini Selvam', city: 'Avinashi Rd, Coimbatore', course: 'Two-Wheeler', paidRatio: 1 },
      { name: 'Omprakash Durai', city: 'Kuniyamuthur, Coimbatore', course: 'Car Learner', paidRatio: 1 },
      { name: 'Pavithra Ramasamy', city: 'Podanur, Coimbatore', course: 'Refresher', paidRatio: 1 },
      { name: 'Raghavendra Iyer', city: 'Adyar, Chennai', course: 'Car + Licence', paidRatio: 1 },
      { name: 'Sanjana Mahesh', city: 'Velachery, Chennai', course: 'Car Learner', paidRatio: 0.4 },
      { name: 'Tarun Vijayakumar', city: 'Anna Nagar, Chennai', course: 'Two-Wheeler', paidRatio: 1 },
      { name: 'Uthra Loganathan', city: 'Tambaram, Chennai', course: 'Car Learner', paidRatio: 1 },
      { name: 'Varun Chakravarthy', city: 'Guindy, Chennai', course: 'Car + Licence', paidRatio: 0 },
      { name: 'Yamini Parthasarathy', city: 'Mylapore, Chennai', course: 'Two-Wheeler', paidRatio: 1 },
      { name: 'Nikhil Deshmukh', city: 'T Nagar, Chennai', course: 'Refresher', paidRatio: 1 },
      { name: 'Shruti Narasimhan', city: 'Besant Nagar, Chennai', course: 'Car Learner', paidRatio: 1 },
      { name: 'Pranav Aravind', city: 'Nungambakkam, Chennai', course: 'Car + Licence', paidRatio: 0.8 },
      { name: 'Kavyashree Mohan', city: 'Erode Town, Erode', course: 'Two-Wheeler', paidRatio: 1 },
      { name: 'Surya Prakash', city: 'Perundurai, Erode', course: 'Car Learner', paidRatio: 0.5 },
      { name: 'Rithika Balasubramani', city: 'Gobichettipalayam, Erode', course: 'Car + Licence', paidRatio: 1 },
    ];

    const payMethods = ['UPI', 'Card', 'Cash', 'Bank Transfer'] as const;
    const slotLabels = ['08:00 – 09:00', '09:00 – 10:00', '10:00 – 11:00', '15:00 – 16:00', '16:00 – 17:00'];

    for (let idx = 0; idx < learnerProfiles.length; idx++) {
      const lp = learnerProfiles[idx];
      const slug = lp.name.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.+|\.+$/g, '');
      const email = `${slug}@example.com`;
      const phone = `9845${String(100100 + idx * 137).slice(0, 6)}`;
      const course = courseByTitle(lp.course);
      const fee = Number(course.fee);
      const amountPaid = Math.round((fee * lp.paidRatio) / 100) * 100;
      const payStatus = amountPaid <= 0 ? 'Pending' : amountPaid >= fee ? 'Paid' : 'Partial';
      const trainingAccess = amountPaid > 0 ? 'Allowed' : 'On Hold';
      const enrolledDate = addDays(today, -(15 + (idx % 35)));

      // Pick compatible instructor
      const matchingIns =
        allInstructors.find((i) => i.courses.includes(course.title)) ??
        allInstructors[idx % allInstructors.length];

      const uRes = await client.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, 'learner', $4, 'Active')
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [lp.name, email, demoPasswordHash, phone]
      );

      const lEx = await client.query<{ id: string }>(
        `SELECT id FROM learners WHERE LOWER(email) = LOWER($1) LIMIT 1`,
        [email]
      );
      if (!lEx.rows[0]) {
        const lrnIns = await client.query<{ id: string }>(
          `INSERT INTO learners (
             user_id, name, email, phone, address, emergency_contact_name,
             emergency_contact_relation, emergency_contact_phone, enrolled_date,
             course_id, course_name, lessons_completed, total_lessons,
             total_fee, amount_paid, payment_status, licence_status,
             training_access, account_status, primary_instructor_id,
             transmission_preference, preferred_start_date, training_preferences
           )
           VALUES (
             $1, $2, $3, $4, $5, $6, 'Parent', $7, $8::date,
             $9, $10, 0, $11, $12, $13, $14, $15,
             $16, 'Active', $17, $18, $19::date, $20
           )
           RETURNING id`,
          [
            uRes.rows[0].id,
            lp.name,
            email,
            phone,
            lp.city,
            `Guardian of ${lp.name.split(' ')[0]}`,
            `9840${String(200200 + idx * 113).slice(0, 6)}`,
            enrolledDate,
            course.id,
            course.title,
            course.lesson_package_count,
            fee,
            amountPaid,
            payStatus,
            course.title === 'Car + Licence' ? 'Applied' : 'Not Applied',
            trainingAccess,
            matchingIns.id,
            course.vehicle_category,
            addDays(enrolledDate, 2),
            JSON.stringify({
              preferredTimeSlot: slotLabels[idx % slotLabels.length],
              preferredDays: idx % 2 === 0 ? ['Mon', 'Wed', 'Fri'] : ['Tue', 'Thu', 'Sat'],
              preferredLessonType: 'Practical Driving',
            }),
          ]
        );

        // Insert matching payment record in Rupees if amountPaid > 0
        if (amountPaid > 0) {
          await client.query(
            `INSERT INTO payments (
               learner_id, course_id, course_name, total_fee, amount_paid,
               method, status, refund_status, payment_date, notes
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'None', $8::date, $9)`,
            [
              lrnIns.rows[0].id,
              course.id,
              course.title,
              fee,
              amountPaid,
              payMethods[idx % payMethods.length],
              payStatus,
              enrolledDate,
              `${payStatus} course fee payment in ₹`,
            ]
          );
        }
      }
    }

    // 6. Generate ~110 conflict-free Bookings + Lesson Records + Learner Attendance
    const { rows: activeLearners } = await client.query<{
      id: string;
      user_id: string | null;
      name: string;
      course_id: string | null;
      course_name: string;
      primary_instructor_id: string | null;
      training_access: string;
    }>(
      `SELECT id, user_id, name, course_id, course_name, primary_instructor_id, training_access
       FROM learners WHERE account_status = 'Active' AND training_access = 'Allowed'`
    );

    // Preload existing busy slots to strictly prevent any double booking
    const { rows: existingBookings } = await client.query<{
      learner_id: string;
      instructor_id: string;
      vehicle_id: string | null;
      booking_date: string;
      start_time: string;
    }>(
      `SELECT learner_id, instructor_id, vehicle_id, booking_date::text AS booking_date, start_time::text AS start_time
       FROM bookings WHERE status <> 'Cancelled'`
    );

    const busyLearner = new Set(
      existingBookings.map((b) => `${b.learner_id}|${b.booking_date}|${b.start_time.slice(0, 5)}`)
    );
    const busyInstructor = new Set(
      existingBookings.map((b) => `${b.instructor_id}|${b.booking_date}|${b.start_time.slice(0, 5)}`)
    );
    const busyVehicle = new Set(
      existingBookings
        .filter((b) => b.vehicle_id)
        .map((b) => `${b.vehicle_id}|${b.booking_date}|${b.start_time.slice(0, 5)}`)
    );

    let bookingsInserted = 0;
    const TARGET_NEW_BOOKINGS = 110;

    // Distribute across past 25 days (Completed), today (Scheduled), and next 7 days (Scheduled/Rescheduled)
    for (let dayOffset = -25; dayOffset <= 7 && bookingsInserted < TARGET_NEW_BOOKINGS; dayOffset++) {
      const dateStr = addDays(today, dayOffset);
      for (let slotIdx = 0; slotIdx < SLOTS.length && bookingsInserted < TARGET_NEW_BOOKINGS; slotIdx++) {
        if ((dayOffset + slotIdx) % 2 !== 0 && dayOffset !== 0) continue; // Keep schedule realistic (not 100% packed)
        const slot = SLOTS[slotIdx];
        const lrn = activeLearners[(Math.abs(dayOffset) * 5 + slotIdx * 3) % activeLearners.length];
        if (!lrn) continue;

        const ins =
          allInstructors.find((i) => i.id === lrn.primary_instructor_id) ??
          allInstructors[(slotIdx + Math.abs(dayOffset)) % allInstructors.length];
        const isTwoWheeler = lrn.course_name.toLowerCase().includes('two-wheeler');
        const vehPool = isTwoWheeler && availTwoWheelers.length > 0 ? availTwoWheelers : availCars;
        const veh = vehPool[(slotIdx + Math.abs(dayOffset)) % vehPool.length];
        if (!ins || !veh) continue;

        const lKey = `${lrn.id}|${dateStr}|${slot.start}`;
        const iKey = `${ins.id}|${dateStr}|${slot.start}`;
        const vKey = `${veh.id}|${dateStr}|${slot.start}`;
        if (busyLearner.has(lKey) || busyInstructor.has(iKey) || busyVehicle.has(vKey)) {
          continue;
        }

        const lt = LESSON_TOPICS[(Math.abs(dayOffset) + slotIdx) % LESSON_TOPICS.length];
        const status: 'Completed' | 'Scheduled' | 'Rescheduled' | 'Cancelled' =
          dayOffset < 0
            ? (slotIdx + Math.abs(dayOffset)) % 14 === 0
              ? 'Cancelled'
              : 'Completed'
            : dayOffset > 0 && slotIdx % 7 === 0
            ? 'Rescheduled'
            : 'Scheduled';

        const bIns = await client.query<{ id: string }>(
          `INSERT INTO bookings (
             learner_id, instructor_id, vehicle_id, course_id, lesson_type,
             booking_date, start_time, end_time, status, notes
           )
           VALUES ($1, $2, $3, $4, $5, $6::date, $7::time, $8::time, $9, $10)
           RETURNING id`,
          [
            lrn.id,
            ins.id,
            veh.id,
            lrn.course_id,
            lt.type,
            dateStr,
            slot.start,
            slot.end,
            status,
            `${lt.type} session`,
          ]
        );
        const bookingId = bIns.rows[0].id;
        bookingsInserted += 1;

        if (status !== 'Cancelled') {
          busyLearner.add(lKey);
          busyInstructor.add(iKey);
          busyVehicle.add(vKey);
        }

        if (status === 'Completed') {
          const rating = ((Math.abs(dayOffset) + slotIdx) % 3) + 3; // 3, 4, or 5
          const baseScore = rating === 5 ? 86 : rating === 4 ? 76 : 64;
          await client.query(
            `INSERT INTO lesson_records (
               booking_id, instructor_id, learner_id, topics, skill_scores, remarks, rating
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (booking_id) DO NOTHING`,
            [
              bookingId,
              ins.id,
              lrn.id,
              lt.topic,
              JSON.stringify({
                vehicleFamiliarity: Math.min(98, baseScore + 6),
                startingStopping: Math.min(96, baseScore + 4),
                steering: baseScore + 2,
                gearClutch: baseScore,
                roadAwareness: baseScore + 3,
                parking: Math.max(52, baseScore - 4),
              }),
              lt.remarks,
              rating,
            ]
          );

          const attStatus = (Math.abs(dayOffset) + slotIdx) % 11 === 0 ? 'LATE' : 'PRESENT';
          await client.query(
            `INSERT INTO attendance_records (
               booking_id, learner_id, instructor_id, attendance_scope,
               attendance_date, status, course_name, lesson_time, remarks
             )
             VALUES ($1, $2, $3, 'LEARNER', $4::date, $5, $6, $7, $8)`,
            [
              bookingId,
              lrn.id,
              ins.id,
              dateStr,
              attStatus,
              lrn.course_name,
              `${slot.start} – ${slot.end}`,
              attStatus === 'LATE' ? 'Arrived 10 mins late.' : 'Attended on time.',
            ]
          );
        }
      }
    }

    // 7. Sync learners.lessons_completed with actual Completed bookings
    await client.query(`
      UPDATE learners l
      SET lessons_completed = LEAST(
        l.total_lessons,
        GREATEST(
          l.lessons_completed,
          COALESCE((
            SELECT COUNT(*)::int FROM bookings b
            WHERE b.learner_id = l.id AND b.status = 'Completed'
          ), 0)
        )
      )
    `);

    // 8. Seed Employee Attendance for past 3 days (skipping duplicates)
    for (let d = -3; d <= 0; d++) {
      const dateStr = addDays(today, d);
      for (const ins of allInstructors) {
        const exists = await client.query(
          `SELECT id FROM attendance_records
           WHERE attendance_scope = 'EMPLOYEE' AND instructor_id = $1 AND attendance_date = $2::date
           LIMIT 1`,
          [ins.id, dateStr]
        );
        if (!exists.rows[0]) {
          await client.query(
            `INSERT INTO attendance_records (
               instructor_id, user_id, attendance_scope, attendance_date, status, remarks
             )
             VALUES ($1, $2, 'EMPLOYEE', $3::date, 'PRESENT', 'Full shift completed')`,
            [ins.id, ins.user_id, dateStr]
          );
        }
      }
    }

    // 9. Seed Maintenance & Vehicle Documents for all 10 vehicles (costs in ₹)
    for (let idx = 0; idx < allVehicles.length; idx++) {
      const v = allVehicles[idx];
      const mEx = await client.query(
        `SELECT id FROM maintenance_records WHERE vehicle_id = $1 LIMIT 1`,
        [v.id]
      );
      if (!mEx.rows[0]) {
        await client.query(
          `INSERT INTO maintenance_records (
             vehicle_id, maintenance_type, description, service_date, next_service_date,
             cost, service_provider, odometer_at_service, status, remarks
           )
           VALUES ($1, 'Periodic Service', $2, $3::date, $4::date, $5, 'Coimbatore Auto Care', $6, 'Completed', $7)`,
          [
            v.id,
            `Routine ${v.vehicle_type} inspection, oil & brake check`,
            addDays(today, -(10 + idx * 2)),
            addDays(today, 80),
            v.vehicle_type === 'Two-Wheeler' ? 1450 : 3200 + idx * 250,
            Math.max(1000, v.odometer_reading - 400),
            'Passed all dual-control safety checks.',
          ]
        );
      }

      const dEx = await client.query(
        `SELECT id FROM vehicle_documents WHERE vehicle_id = $1 LIMIT 1`,
        [v.id]
      );
      if (!dEx.rows[0]) {
        const expSoon = idx % 4 === 1;
        await client.query(
          `INSERT INTO vehicle_documents (
             vehicle_id, document_type, document_number, issue_date, expiry_date, is_mandatory, status, file_name
           )
           VALUES
             ($1, 'Insurance', $2, $3::date, $4::date, TRUE, $5, 'insurance.pdf'),
             ($1, 'Pollution Certificate', $6, $3::date, $7::date, TRUE, 'Valid', 'puc.pdf')`,
          [
            v.id,
            `INS-${v.registration_number.replace(/\s+/g, '')}`,
            addDays(today, -150),
            expSoon ? addDays(today, 14) : addDays(today, 210),
            expSoon ? 'Expiring Soon' : 'Valid',
            `PUC-${v.registration_number.replace(/\s+/g, '')}`,
            addDays(today, 175),
          ]
        );
      }
    }

    // 10. Seed additional Leave Requests (Instructor + Staff + Learner)
    const { rows: lrTotal } = await client.query<{ c: number }>(
      `SELECT COUNT(*)::int AS c FROM leave_requests`
    );
    if (lrTotal[0].c < 10) {
      const sampleLeaves = [
        {
          userId: allInstructors[0]?.user_id,
          role: 'instructor',
          from: addDays(today, 8),
          to: addDays(today, 9),
          reason: 'Personal family commitment',
          status: 'Pending',
        },
        {
          userId: allInstructors[1]?.user_id,
          role: 'instructor',
          from: addDays(today, -12),
          to: addDays(today, -12),
          reason: 'Medical checkup',
          status: 'Approved',
        },
        {
          userId: activeLearners[0]?.user_id,
          role: 'learner',
          from: addDays(today, 6),
          to: addDays(today, 6),
          reason: 'University semester lab',
          status: 'Pending',
        },
        {
          userId: activeLearners[1]?.user_id,
          role: 'learner',
          from: addDays(today, -8),
          to: addDays(today, -8),
          reason: 'Out of station',
          status: 'Approved',
        },
      ];
      for (const lv of sampleLeaves) {
        if (!lv.userId) continue;
        await client.query(
          `INSERT INTO leave_requests (requester_id, requester_role, from_date, to_date, reason, status)
           VALUES ($1, $2, $3::date, $4::date, $5, $6)`,
          [lv.userId, lv.role, lv.from, lv.to, lv.reason, lv.status]
        );
      }
    }

    await client.query('COMMIT');
    console.log(`Scale seed completed. Inserted ${bookingsInserted} new conflict-free bookings.`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await closeDatabase();
  }
}

seedScaleData().catch((err) => {
  console.error('Scale seed failed:', err);
  process.exit(1);
});
