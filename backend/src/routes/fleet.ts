import { Router } from 'express';
import { query, withTransaction } from '../config/database';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import {
  maintenanceSchema,
  vehicleDocumentSchema,
  vehicleSchema,
} from '../validators/schemas';

export const vehiclesRouter = Router();
vehiclesRouter.use(requireAuth);

vehiclesRouter.get('/', requireRoles('admin', 'staff', 'instructor'), async (_req, res, next) => {
  try {
    const result = await query(`SELECT * FROM vehicles ORDER BY created_at DESC`);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

vehiclesRouter.post('/', requireRoles('admin'), async (req, res, next) => {
  try {
    const parsed = vehicleSchema.parse(req.body);
    const result = await query(
      `INSERT INTO vehicles (
         registration_number, name, model, vehicle_type, manufacturer,
         manufacturing_year, fuel_type, transmission, odometer_reading,
         purchase_date, status, insurance_provider, insurance_expiry, notes
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [
        parsed.registrationNumber.toUpperCase(),
        parsed.name,
        parsed.model,
        parsed.vehicleType,
        parsed.manufacturer,
        parsed.manufacturingYear,
        parsed.fuelType,
        parsed.transmission,
        parsed.odometerReading,
        parsed.purchaseDate || null,
        parsed.status,
        parsed.insuranceProvider,
        parsed.insuranceExpiry || null,
        parsed.notes,
      ]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

vehiclesRouter.put('/:id', requireRoles('admin'), async (req, res, next) => {
  try {
    const parsed = vehicleSchema.partial().parse(req.body);
    const result = await query(
      `UPDATE vehicles
       SET name = COALESCE($1, name),
           model = COALESCE($2, model),
           status = COALESCE($3, status),
           odometer_reading = COALESCE($4, odometer_reading),
           insurance_provider = COALESCE($5, insurance_provider),
           insurance_expiry = COALESCE($6, insurance_expiry),
           notes = COALESCE($7, notes)
       WHERE id = $8
       RETURNING *`,
      [
        parsed.name ?? null,
        parsed.model ?? null,
        parsed.status ?? null,
        parsed.odometerReading ?? null,
        parsed.insuranceProvider ?? null,
        parsed.insuranceExpiry ?? null,
        parsed.notes ?? null,
        req.params.id,
      ]
    );
    if (!result.rows[0]) {
      throw new HttpError(404, 'Vehicle not found.');
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

export const maintenanceRouter = Router();
maintenanceRouter.use(requireAuth, requireRoles('admin'));

maintenanceRouter.get('/', async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT m.*, v.registration_number, v.model
       FROM maintenance_records m
       JOIN vehicles v ON v.id = m.vehicle_id
       ORDER BY m.service_date DESC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

maintenanceRouter.post('/', async (req, res, next) => {
  try {
    const parsed = maintenanceSchema.parse(req.body);
    const created = await withTransaction(async (client) => {
      const mRes = await client.query(
        `INSERT INTO maintenance_records (
           vehicle_id, maintenance_type, description, service_date,
           next_service_date, cost, service_provider, odometer_at_service, status
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         RETURNING *`,
        [
          parsed.vehicleId,
          parsed.maintenanceType,
          parsed.description,
          parsed.serviceDate,
          parsed.nextServiceDate || null,
          parsed.cost,
          parsed.serviceProvider,
          parsed.odometerAtService,
          parsed.status,
        ]
      );

      if (parsed.status === 'In Progress') {
        await client.query(
          `UPDATE vehicles SET status = 'Under Maintenance' WHERE id = $1`,
          [parsed.vehicleId]
        );
      } else if (parsed.status === 'Completed') {
        await client.query(
          `UPDATE vehicles SET status = 'Available' WHERE id = $1 AND status = 'Under Maintenance'`,
          [parsed.vehicleId]
        );
      }

      return mRes.rows[0];
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

export const vehicleDocumentsRouter = Router();
vehicleDocumentsRouter.use(requireAuth, requireRoles('admin'));

vehicleDocumentsRouter.get('/', async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT d.*, v.registration_number, v.model
       FROM vehicle_documents d
       JOIN vehicles v ON v.id = d.vehicle_id
       ORDER BY d.expiry_date ASC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

vehicleDocumentsRouter.post('/', async (req, res, next) => {
  try {
    const parsed = vehicleDocumentSchema.parse(req.body);
    const expiry = new Date(`${parsed.expiryDate}T00:00:00`);
    const now = new Date();
    const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    const status = diffDays < 0 ? 'Expired' : diffDays <= 30 ? 'Expiring Soon' : 'Valid';

    const result = await query(
      `INSERT INTO vehicle_documents (
         vehicle_id, document_type, document_number, issue_date, expiry_date, is_mandatory, status, notes
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        parsed.vehicleId,
        parsed.documentType,
        parsed.documentNumber,
        parsed.issueDate || null,
        parsed.expiryDate,
        parsed.isMandatory,
        status,
        parsed.notes,
      ]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});
