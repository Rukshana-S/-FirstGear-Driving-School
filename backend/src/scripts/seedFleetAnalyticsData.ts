import 'dotenv/config';
import { pool, closeDatabase } from '../config/database';

function addDays(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function seedFleetAnalyticsData() {
  const client = await pool.connect();
  const today = new Date().toISOString().slice(0, 10);

  try {
    await client.query('BEGIN');

    // 1. Add 5 more realistic vehicles (bringing fleet to 15 vehicles)
    const extraVehicles = [
      { reg: 'TN 38 FG 8101', name: 'Swift Dzire LMV', model: 'Maruti Dzire VXi (2024)', type: 'Car', mfg: 'Maruti Suzuki', year: 2024, fuel: 'Petrol', trans: 'Manual', odo: 11200, status: 'Available' },
      { reg: 'TN 37 FG 8204', name: 'Baleno Dual-Control', model: 'Maruti Baleno Delta (2023)', type: 'Car', mfg: 'Maruti Suzuki', year: 2023, fuel: 'Petrol', trans: 'Manual', odo: 19400, status: 'In Use' },
      { reg: 'TN 36 FG 8309', name: 'Access 125 Trainer', model: 'Suzuki Access 125 (2024)', type: 'Two-Wheeler', mfg: 'Suzuki', year: 2024, fuel: 'Petrol', trans: 'Automatic', odo: 6300, status: 'Available' },
      { reg: 'TN 38 FG 8412', name: 'i10 Grand Learner', model: 'Hyundai Grand i10 Nios (2023)', type: 'Car', mfg: 'Hyundai', year: 2023, fuel: 'CNG', trans: 'Manual', odo: 27800, status: 'Available' },
      { reg: 'TN 37 FG 8518', name: 'Splendor Balance', model: 'Hero Splendor Plus (2022)', type: 'Two-Wheeler', mfg: 'Hero', year: 2022, fuel: 'Petrol', trans: 'Manual', odo: 18500, status: 'Available' },
    ];

    for (const v of extraVehicles) {
      await client.query(
        `INSERT INTO vehicles (
           registration_number, name, model, vehicle_type, manufacturer,
           manufacturing_year, fuel_type, transmission, odometer_reading, status,
           last_service_date, next_service_date
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::date,$12::date)
         ON CONFLICT (registration_number) DO NOTHING`,
        [
          v.reg, v.name, v.model, v.type, v.mfg, v.year, v.fuel, v.trans, v.odo, v.status,
          addDays(today, -20), addDays(today, 70),
        ]
      );
    }

    const { rows: vehicles } = await client.query<{
      id: string;
      registration_number: string;
      vehicle_type: string;
      odometer_reading: number;
      status: string;
    }>(`SELECT id, registration_number, vehicle_type, odometer_reading, status FROM vehicles ORDER BY created_at ASC`);

    // Ensure all vehicles have last_service_date / next_service_date
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      await client.query(
        `UPDATE vehicles
         SET last_service_date = COALESCE(last_service_date, $1::date),
             next_service_date = COALESCE(next_service_date, $2::date)
         WHERE id = $3`,
        [addDays(today, -(15 + (i % 20))), i % 7 === 0 ? addDays(today, -2) : addDays(today, 45 + i * 3), v.id]
      );
    }

    // 2. Ensure rich Maintenance history (scheduled + unexpected repair events) per vehicle
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const { rows: mCount } = await client.query<{ c: number }>(
        `SELECT COUNT(*)::int AS c FROM maintenance_records WHERE vehicle_id = $1`,
        [v.id]
      );
      if (mCount[0].c < 2) {
        await client.query(
          `INSERT INTO maintenance_records (
             vehicle_id, maintenance_type, description, service_date, next_service_date,
             cost, service_provider, odometer_at_service, status, remarks
           )
           VALUES
             ($1, 'Brake Pad & Clutch Repair', $2, $3::date, $4::date, $5, 'Coimbatore Auto Care', $6, 'Completed', 'Replaced worn dual-control pads.'),
             ($1, 'Periodic Service', $7, $8::date, $9::date, $10, 'FirstGear Workshop', $11, $12, 'Scheduled preventive check.')`,
          [
            v.id,
            `Unexpected ${v.vehicle_type} brake/clutch calibration`,
            addDays(today, -(24 - (i % 10))),
            addDays(today, 65),
            v.vehicle_type === 'Two-Wheeler' ? 1850 : 4200 + (i % 4) * 650,
            Math.max(500, v.odometer_reading - 900),
            `Periodic ${v.vehicle_type} oil & safety inspection`,
            i % 5 === 0 ? addDays(today, 5) : addDays(today, -(5 + (i % 8))),
            addDays(today, 90),
            v.vehicle_type === 'Two-Wheeler' ? 1150 : 2600 + (i % 3) * 350,
            Math.max(500, v.odometer_reading - 250),
            i % 5 === 0 ? 'Scheduled' : 'Completed',
          ]
        );
      }
    }

    // 3. Ensure Document Expiry coverage (Expired, <=7d, <=30d, <=60d, Valid)
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const { rows: dRows } = await client.query<{ document_type: string }>(
        `SELECT document_type FROM vehicle_documents WHERE vehicle_id = $1`,
        [v.id]
      );
      const existingTypes = new Set(dRows.map((d) => d.document_type));

      if (!existingTypes.has('Fitness Certificate')) {
        let offset = 140;
        if (i === 0) offset = -5;        // Red: Expired
        else if (i === 1 || i === 2) offset = 4;  // Orange: <= 7 days
        else if (i === 3 || i === 4) offset = 19; // Yellow: <= 30 days
        else if (i === 5) offset = 45;            // <= 60 days

        const status = offset < 0 ? 'Expired' : offset <= 30 ? 'Expiring Soon' : 'Valid';
        await client.query(
          `INSERT INTO vehicle_documents (
             vehicle_id, document_type, document_number, issue_date, expiry_date, is_mandatory, status, file_name
           )
           VALUES ($1, 'Fitness Certificate', $2, $3::date, $4::date, TRUE, $5, 'fitness_cert.pdf')`,
          [
            v.id,
            `FC-${v.registration_number.replace(/\s+/g, '')}`,
            addDays(today, -365),
            addDays(today, offset),
            status,
          ]
        );
      }
    }

    // 4. Seed Vehicle Expenses (Fuel, Insurance, Other) - idempotent via is_demo check
    const { rows: expCount } = await client.query<{ c: number }>(
      `SELECT COUNT(*)::int AS c FROM vehicle_expenses WHERE is_demo = TRUE`
    );
    if (expCount[0].c === 0) {
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        const fuelCost = v.vehicle_type === 'Two-Wheeler' ? 950 + i * 40 : 3400 + i * 180;
        const insCost = v.vehicle_type === 'Two-Wheeler' ? 1800 : 4800;
        await client.query(
          `INSERT INTO vehicle_expenses (vehicle_id, expense_type, expense_date, amount, description, is_demo)
           VALUES
             ($1, 'Fuel', $2::date, $3, 'Monthly training fuel log', TRUE),
             ($1, 'Fuel', $4::date, $5, 'Mid-month fuel refill', TRUE),
             ($1, 'Insurance', $6::date, $7, 'Comprehensive training policy', TRUE)`,
          [
            v.id,
            addDays(today, -4),
            Math.round(fuelCost * 0.55),
            addDays(today, -16),
            Math.round(fuelCost * 0.45),
            addDays(today, -25),
            insCost,
          ]
        );
      }
    }

    await client.query('COMMIT');
    console.log('Fleet analytics seed data populated successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await closeDatabase();
  }
}

seedFleetAnalyticsData().catch((err) => {
  console.error('Fleet analytics seed failed:', err);
  process.exit(1);
});
