import 'dotenv/config';
import { pool, closeDatabase } from '../config/database';

const KEEP_INSTRUCTOR_EMAILS = [
  'david.miller@firstgear.com',
  'hannah.brooks@firstgear.com',
  'carlos.mendez@firstgear.com',
  'vikram.rao@firstgear.com',
  'ananya.k@firstgear.com',
  'rukshana.s2024cse@sece.ac.in',
  'rukshu2007@gmail.com',
];

const UNIQUE_EXTRA_LEARNER_NAMES = [
  'Siddharth Menon',
  'Anjali Deshpande',
  'Rohan Kulkarni',
  'Meera Nair',
  'Aditya Subramaniam',
  'Pooja Srinivasan',
  'Vivek Chatterjee',
  'Sneha Joshi',
  'Karan Malhotra',
  'Shreya Banerjee',
  'Varsha Sundaram',
  'Harishankar Pillai',
  'Niharika Kapoor',
  'Sandeep Hegde',
  'Ritika Sengupta',
  'Abhishek Tiwari',
  'Tanvi Gokhale',
  'Manoj Prabhakar',
  'Swathi Narayanan',
  'Deepak Vaidya',
  'IshitaSaxena'.replace('IshitaSaxena', 'Ishita Saxena'),
  'Yashwant Reddy',
  'Neha Kulkarni',
  'Aravind Swaminathan',
  'Chaitra Bhat',
];

async function trimToReviewCounts() {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Identify kept instructors (7 unique)
    const { rows: keptIns } = await client.query<{ id: string; user_id: string | null; email: string }>(
      `SELECT id, user_id, email FROM instructors WHERE LOWER(email) = ANY($1::text[])`,
      [KEEP_INSTRUCTOR_EMAILS]
    );
    const keptInsIds = keptIns.map((i) => i.id);

    const { rows: dropIns } = await client.query<{ id: string; user_id: string | null }>(
      `SELECT id, user_id FROM instructors WHERE NOT (id = ANY($1::uuid[]))`,
      [keptInsIds]
    );
    const dropInsIds = dropIns.map((i) => i.id);
    const dropInsUserIds = dropIns.map((i) => i.user_id).filter(Boolean) as string[];

    // 2. Identify kept learners (up to 60 total):
    // Prefer all non-fgXXXX learners first, then enough fgXXXX learners to reach 60
    const { rows: coreLearners } = await client.query<{ id: string; user_id: string | null; name: string }>(
      `SELECT id, user_id, name FROM learners WHERE email NOT LIKE 'learner.fg%@example.com' ORDER BY created_at ASC`
    );
    const neededExtra = Math.max(0, 60 - coreLearners.length);
    const { rows: extraLearners } = await client.query<{ id: string; user_id: string | null }>(
      `SELECT id, user_id FROM learners WHERE email LIKE 'learner.fg%@example.com' ORDER BY email ASC LIMIT $1`,
      [neededExtra]
    );

    // Rename those extra kept learners to 100% unique natural names (no L123 suffixes)
    const usedNames = new Set(coreLearners.map((l) => l.name.toLowerCase()));
    let nameIdx = 0;
    for (const el of extraLearners) {
      let nextName = UNIQUE_EXTRA_LEARNER_NAMES[nameIdx] ?? `Student ${nameIdx + 1}`;
      while (usedNames.has(nextName.toLowerCase()) && nameIdx < UNIQUE_EXTRA_LEARNER_NAMES.length - 1) {
        nameIdx += 1;
        nextName = UNIQUE_EXTRA_LEARNER_NAMES[nameIdx];
      }
      usedNames.add(nextName.toLowerCase());
      nameIdx += 1;
      await client.query(`UPDATE learners SET name = $1 WHERE id = $2`, [nextName, el.id]);
      if (el.user_id) {
        await client.query(`UPDATE users SET name = $1 WHERE id = $2`, [nextName, el.user_id]);
      }
    }

    const keptLearnerIds = [...coreLearners.map((l) => l.id), ...extraLearners.map((l) => l.id)];

    const { rows: dropLearners } = await client.query<{ id: string; user_id: string | null }>(
      `SELECT id, user_id FROM learners WHERE NOT (id = ANY($1::uuid[]))`,
      [keptLearnerIds]
    );
    const dropLearnerIds = dropLearners.map((l) => l.id);
    const dropLearnerUserIds = dropLearners.map((l) => l.user_id).filter(Boolean) as string[];

    // 3. Reassign kept learners' primary_instructor_id away from dropped instructors
    if (dropInsIds.length > 0 && keptInsIds.length > 0) {
      for (let i = 0; i < keptLearnerIds.length; i++) {
        await client.query(
          `UPDATE learners
           SET primary_instructor_id = $1
           WHERE id = $2 AND (primary_instructor_id IS NULL OR primary_instructor_id = ANY($3::uuid[]))`,
          [keptInsIds[i % keptInsIds.length], keptLearnerIds[i], dropInsIds]
        );
      }
    }

    // 4. Clean up dependent records referencing dropped learners or dropped instructors
    if (dropLearnerIds.length > 0 || dropInsIds.length > 0) {
      await client.query(
        `DELETE FROM lesson_records WHERE learner_id = ANY($1::uuid[]) OR instructor_id = ANY($2::uuid[])`,
        [dropLearnerIds, dropInsIds]
      );
      await client.query(
        `DELETE FROM attendance_records WHERE learner_id = ANY($1::uuid[]) OR instructor_id = ANY($2::uuid[])`,
        [dropLearnerIds, dropInsIds]
      );
      await client.query(
        `DELETE FROM bookings WHERE learner_id = ANY($1::uuid[]) OR instructor_id = ANY($2::uuid[])`,
        [dropLearnerIds, dropInsIds]
      );
      await client.query(
        `DELETE FROM payments WHERE learner_id = ANY($1::uuid[])`,
        [dropLearnerIds]
      );
      await client.query(
        `DELETE FROM licence_records WHERE learner_id = ANY($1::uuid[])`,
        [dropLearnerIds]
      );
    }

    const dropAllUserIds = [...dropInsUserIds, ...dropLearnerUserIds];
    if (dropAllUserIds.length > 0) {
      await client.query(
        `DELETE FROM leave_requests WHERE requester_id = ANY($1::uuid[])`,
        [dropAllUserIds]
      );
      await client.query(
        `DELETE FROM attendance_records WHERE user_id = ANY($1::uuid[])`,
        [dropAllUserIds]
      );
    }

    if (dropLearnerIds.length > 0) {
      await client.query(`DELETE FROM learners WHERE id = ANY($1::uuid[])`, [dropLearnerIds]);
    }
    if (dropInsIds.length > 0) {
      await client.query(`DELETE FROM instructors WHERE id = ANY($1::uuid[])`, [dropInsIds]);
    }
    if (dropAllUserIds.length > 0) {
      await client.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [dropAllUserIds]);
    }

    // 5. Ensure all kept learners have complete training_preferences (Course, Preferred Days, Preferred Time, Lessons per Week, Current Instructor)
    const { rows: allKept } = await client.query<{ id: string }>(
      `SELECT id FROM learners ORDER BY created_at ASC`
    );
    const daysOpts = [
      ['Monday', 'Wednesday', 'Friday'],
      ['Tuesday', 'Thursday', 'Saturday'],
      ['Monday', 'Tuesday', 'Thursday'],
      ['Wednesday', 'Friday', 'Saturday'],
    ];
    const periodOpts = ['Morning', 'Afternoon', 'Evening'];
    const lpwOpts = [2, 3, 4];
    for (let i = 0; i < allKept.length; i++) {
      const prefs = {
        preferredDays: daysOpts[i % daysOpts.length],
        preferredTimePeriods: [periodOpts[i % periodOpts.length]],
        lessonsPerWeek: lpwOpts[i % lpwOpts.length],
      };
      await client.query(
        `UPDATE learners SET training_preferences = $1::jsonb WHERE id = $2`,
        [JSON.stringify(prefs), allKept[i].id]
      );
    }

    await client.query('COMMIT');

    const [lrnCount, insCount, distinctLrn, distinctIns, prefsCount] = await Promise.all([
      pool.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM learners`),
      pool.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM instructors`),
      pool.query<{ c: number }>(`SELECT COUNT(DISTINCT name)::int AS c FROM learners`),
      pool.query<{ c: number }>(`SELECT COUNT(DISTINCT name)::int AS c FROM instructors`),
      pool.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM learners WHERE training_preferences IS NOT NULL AND primary_instructor_id IS NOT NULL`),
    ]);

    console.log({
      learners: lrnCount.rows[0].c,
      uniqueLearnerNames: distinctLrn.rows[0].c,
      instructors: insCount.rows[0].c,
      uniqueInstructorNames: distinctIns.rows[0].c,
      learnersWithPrefsAndInstructor: prefsCount.rows[0].c,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await closeDatabase();
  }
}

trimToReviewCounts().catch((err) => {
  console.error('Trim failed:', err);
  process.exit(1);
});
