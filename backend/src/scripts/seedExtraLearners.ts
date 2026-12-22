import 'dotenv/config';
import bcrypt from 'bcrypt';
import { pool, closeDatabase } from '../config/database';

function addDays(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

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

async function seedExtraLearners() {
  const client = await pool.connect();
  const today = new Date().toISOString().slice(0, 10);
  const hash = await bcrypt.hash('FirstGear@2026', 10);

  try {
    await client.query('BEGIN');

    const { rows: courses } = await client.query<{
      id: string;
      title: string;
      fee: string;
      lesson_package_count: number;
      vehicle_category: string;
    }>(`SELECT id, title, fee, lesson_package_count, vehicle_category FROM courses`);

    const { rows: instructors } = await client.query<{ id: string }>(
      `SELECT id FROM instructors WHERE status = 'Active'`
    );

    const { rows: cntRes } = await client.query<{ c: number }>(
      `SELECT COUNT(*)::int AS c FROM learners`
    );
    const startIdx = cntRes[0].c + 1;
    let added = 0;

    for (let i = 0; i < 400; i++) {
      const idx = startIdx + i;
      const name = `${FIRST_NAMES[(idx * 11) % FIRST_NAMES.length]} ${LAST_NAMES[(idx * 7) % LAST_NAMES.length]} L${idx}`;
      const email = `learner.fg${String(idx).padStart(4, '0')}@example.com`;
      const phone = `97${String(40000000 + idx * 89).slice(0, 8)}`;
      const course = courses[idx % courses.length];
      const fee = Number(course.fee);
      const amountPaid = idx % 10 === 0 ? 0 : idx % 4 === 0 ? Math.round(fee * 0.5) : fee;
      const payStatus = amountPaid <= 0 ? 'Pending' : amountPaid >= fee ? 'Paid' : 'Partial';
      const trainingAccess = amountPaid > 0 ? 'Allowed' : 'On Hold';
      const enrolledDate = addDays(today, -(1 + (idx % 45)));
      const primaryIns = instructors[idx % instructors.length];

      const uRes = await client.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, 'learner', $4, 'Active')
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [name, email, hash, phone]
      );

      const ins = await client.query(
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
          `96${String(50000000 + idx * 53).slice(0, 8)}`,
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
      if ((ins.rowCount ?? 0) > 0) added += 1;
    }

    await client.query('COMMIT');
    const { rows: afterRes } = await client.query<{ c: number }>(
      `SELECT COUNT(*)::int AS c FROM learners`
    );
    console.log(`Added ${added} new learners. Total learners in PostgreSQL: ${afterRes[0].c}`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await closeDatabase();
  }
}

seedExtraLearners().catch((err) => {
  console.error('Extra learners seed failed:', err);
  process.exit(1);
});
