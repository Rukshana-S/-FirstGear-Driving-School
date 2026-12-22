import { query } from '../config/database';
import { HttpError } from '../middleware/errorHandler';

export interface FleetAnalyticsQuery {
  fromDate?: string;
  toDate?: string;
  vehicleType?: string;
  status?: string;
  search?: string;
  sortBy?: 'revenue' | 'maintenance' | 'netContribution' | 'utilisation' | 'bookings' | 'reg';
  sortDir?: 'asc' | 'desc';
}

function defaultRange(fromDate?: string, toDate?: string): { from: string; to: string; prevFrom: string; prevTo: string; days: number } {
  const today = new Date().toISOString().slice(0, 10);
  const to = toDate || today;
  const toObj = new Date(`${to}T00:00:00Z`);
  let fromObj: Date;
  if (fromDate) {
    fromObj = new Date(`${fromDate}T00:00:00Z`);
  } else {
    fromObj = new Date(toObj);
    fromObj.setUTCDate(fromObj.getUTCDate() - 29);
  }
  const from = fromObj.toISOString().slice(0, 10);
  const diffDays = Math.max(1, Math.round((toObj.getTime() - fromObj.getTime()) / 86400000) + 1);

  const prevToObj = new Date(fromObj);
  prevToObj.setUTCDate(prevToObj.getUTCDate() - 1);
  const prevFromObj = new Date(prevToObj);
  prevFromObj.setUTCDate(prevFromObj.getUTCDate() - (diffDays - 1));

  return {
    from,
    to,
    prevFrom: prevFromObj.toISOString().slice(0, 10),
    prevTo: prevToObj.toISOString().slice(0, 10),
    days: diffDays,
  };
}

export async function getFleetAnalytics(params: FleetAnalyticsQuery) {
  const { from, to, prevFrom, prevTo, days } = defaultRange(params.fromDate, params.toDate);
  const today = new Date().toISOString().slice(0, 10);

  // 1. Fetch vehicles
  const vehiclesRes = await query<{
    id: string;
    registration_number: string;
    name: string;
    model: string;
    vehicle_type: string;
    manufacturer: string;
    manufacturing_year: number;
    fuel_type: string;
    transmission: string;
    odometer_reading: number;
    status: string;
    last_service_date: string | null;
    next_service_date: string | null;
  }>(
    `SELECT id, registration_number, name, model, vehicle_type, manufacturer,
            manufacturing_year, fuel_type, transmission, odometer_reading, status,
            last_service_date::text AS last_service_date,
            next_service_date::text AS next_service_date
     FROM vehicles
     ORDER BY registration_number ASC`
  );

  // 2. Aggregated bookings & attributed completed-booking revenue in current & previous periods
  // Revenue rule: Completed bookings attributed to vehicle = course.fee / GREATEST(course.lesson_package_count, 1)
  // Cancelled bookings generate 0 recognized revenue and 0 utilisation hours.
  const [bookingStatsRes, prevBookingStatsRes, maintStatsRes, prevMaintStatsRes, expenseStatsRes, docsRes, trendsRes, maintDetailRes] =
    await Promise.all([
      query<{
        vehicle_id: string;
        total_bookings: number;
        completed_bookings: number;
        cancelled_bookings: number;
        scheduled_hours: number;
        revenue_generated: string;
      }>(
        `SELECT b.vehicle_id,
                COUNT(*) FILTER (WHERE b.status <> 'Cancelled')::int AS total_bookings,
                COUNT(*) FILTER (WHERE b.status = 'Completed')::int AS completed_bookings,
                COUNT(*) FILTER (WHERE b.status = 'Cancelled')::int AS cancelled_bookings,
                COALESCE(SUM(
                  CASE WHEN b.status <> 'Cancelled'
                    THEN EXTRACT(EPOCH FROM (b.end_time - b.start_time)) / 3600.0
                    ELSE 0
                  END
                ), 0)::float AS scheduled_hours,
                COALESCE(SUM(
                  CASE WHEN b.status = 'Completed'
                    THEN COALESCE(c.fee / NULLIF(c.lesson_package_count, 0), 0)
                    ELSE 0
                  END
                ), 0)::numeric(12,2) AS revenue_generated
         FROM bookings b
         LEFT JOIN courses c ON c.id = b.course_id
         WHERE b.vehicle_id IS NOT NULL
           AND b.booking_date BETWEEN $1::date AND $2::date
         GROUP BY b.vehicle_id`,
        [from, to]
      ),
      query<{
        revenue_generated: string;
        completed_bookings: number;
        scheduled_hours: number;
      }>(
        `SELECT COALESCE(SUM(
                  CASE WHEN b.status = 'Completed'
                    THEN COALESCE(c.fee / NULLIF(c.lesson_package_count, 0), 0)
                    ELSE 0
                  END
                ), 0)::numeric(12,2) AS revenue_generated,
                COUNT(*) FILTER (WHERE b.status = 'Completed')::int AS completed_bookings,
                COALESCE(SUM(
                  CASE WHEN b.status <> 'Cancelled'
                    THEN EXTRACT(EPOCH FROM (b.end_time - b.start_time)) / 3600.0
                    ELSE 0
                  END
                ), 0)::float AS scheduled_hours
         FROM bookings b
         LEFT JOIN courses c ON c.id = b.course_id
         WHERE b.vehicle_id IS NOT NULL
           AND b.booking_date BETWEEN $1::date AND $2::date`,
        [prevFrom, prevTo]
      ),
      query<{
        vehicle_id: string;
        maint_cost: string;
        maint_events: number;
        scheduled_events: number;
        repair_events: number;
        overdue_events: number;
        upcoming_events: number;
        latest_service: string | null;
      }>(
        `SELECT vehicle_id,
                COALESCE(SUM(cost), 0)::numeric(12,2) AS maint_cost,
                COUNT(*)::int AS maint_events,
                COUNT(*) FILTER (WHERE LOWER(maintenance_type) LIKE '%periodic%' OR LOWER(maintenance_type) LIKE '%routine%' OR LOWER(maintenance_type) LIKE '%service%')::int AS scheduled_events,
                COUNT(*) FILTER (WHERE LOWER(maintenance_type) NOT LIKE '%periodic%' AND LOWER(maintenance_type) NOT LIKE '%routine%' AND LOWER(maintenance_type) NOT LIKE '%service%')::int AS repair_events,
                COUNT(*) FILTER (WHERE status IN ('Scheduled', 'In Progress') AND service_date < $3::date)::int AS overdue_events,
                COUNT(*) FILTER (WHERE status IN ('Scheduled', 'In Progress') AND service_date >= $3::date)::int AS upcoming_events,
                MAX(service_date)::text AS latest_service
         FROM maintenance_records
         WHERE service_date BETWEEN $1::date AND $2::date
           AND status <> 'Cancelled'
         GROUP BY vehicle_id`,
        [from, to, today]
      ),
      query<{ maint_cost: string }>(
        `SELECT COALESCE(SUM(cost), 0)::numeric(12,2) AS maint_cost
         FROM maintenance_records
         WHERE service_date BETWEEN $1::date AND $2::date
           AND status <> 'Cancelled'`,
        [prevFrom, prevTo]
      ),
      query<{
        vehicle_id: string;
        other_expenses: string;
        fuel_expenses: string;
      }>(
        `SELECT vehicle_id,
                COALESCE(SUM(amount), 0)::numeric(12,2) AS other_expenses,
                COALESCE(SUM(amount) FILTER (WHERE expense_type = 'Fuel'), 0)::numeric(12,2) AS fuel_expenses
         FROM vehicle_expenses
         WHERE expense_date BETWEEN $1::date AND $2::date
         GROUP BY vehicle_id`,
        [from, to]
      ),
      // Document expiry is always calculated dynamically against CURRENT_DATE
      query<{
        id: string;
        vehicle_id: string;
        registration_number: string;
        vehicle_name: string;
        document_type: string;
        issue_date: string | null;
        expiry_date: string;
        remaining_days: number;
      }>(
        `SELECT d.id, d.vehicle_id, v.registration_number, v.name AS vehicle_name,
                d.document_type, d.issue_date::text AS issue_date, d.expiry_date::text AS expiry_date,
                (d.expiry_date - CURRENT_DATE)::int AS remaining_days
         FROM vehicle_documents d
         JOIN vehicles v ON v.id = d.vehicle_id
         ORDER BY d.expiry_date ASC`
      ),
      // Period trends
      query<{
        period: string;
        completed_bookings: number;
        total_bookings: number;
        revenue: string;
        scheduled_hours: number;
      }>(
        `SELECT b.booking_date::text AS period,
                COUNT(*) FILTER (WHERE b.status = 'Completed')::int AS completed_bookings,
                COUNT(*) FILTER (WHERE b.status <> 'Cancelled')::int AS total_bookings,
                COALESCE(SUM(
                  CASE WHEN b.status = 'Completed'
                    THEN COALESCE(c.fee / NULLIF(c.lesson_package_count, 0), 0)
                    ELSE 0
                  END
                ), 0)::numeric(12,2) AS revenue,
                COALESCE(SUM(
                  CASE WHEN b.status <> 'Cancelled'
                    THEN EXTRACT(EPOCH FROM (b.end_time - b.start_time)) / 3600.0
                    ELSE 0
                  END
                ), 0)::float AS scheduled_hours
         FROM bookings b
         LEFT JOIN courses c ON c.id = b.course_id
         WHERE b.vehicle_id IS NOT NULL
           AND b.booking_date BETWEEN $1::date AND $2::date
         GROUP BY b.booking_date
         ORDER BY b.booking_date ASC`,
        [from, to]
      ),
      query<{
        period: string;
        cost: string;
      }>(
        `SELECT service_date::text AS period,
                COALESCE(SUM(cost), 0)::numeric(12,2) AS cost
         FROM maintenance_records
         WHERE service_date BETWEEN $1::date AND $2::date AND status <> 'Cancelled'
         GROUP BY service_date
         ORDER BY service_date ASC`,
        [from, to]
      ),
    ]);

  const bMap = new Map(bookingStatsRes.rows.map((r) => [r.vehicle_id, r]));
  const mMap = new Map(maintStatsRes.rows.map((r) => [r.vehicle_id, r]));
  const eMap = new Map(expenseStatsRes.rows.map((r) => [r.vehicle_id, r]));

  const insuranceByVehicle = new Map<string, string>();
  const expiryAlerts = docsRes.rows.map((d) => {
    if (d.document_type.toLowerCase().includes('insurance')) {
      insuranceByVehicle.set(d.vehicle_id, d.expiry_date);
    }
    const rem = d.remaining_days;
    const bucket =
      rem < 0
        ? 'Expired'
        : rem <= 7
        ? 'Expiring within 7 days'
        : rem <= 30
        ? 'Expiring within 30 days'
        : rem <= 60
        ? 'Expiring within 60 days'
        : 'Valid';
    const severity: 'red' | 'orange' | 'yellow' | 'green' =
      rem < 0 ? 'red' : rem <= 7 ? 'orange' : rem <= 30 ? 'yellow' : 'green';
    return {
      id: d.id,
      vehicleId: d.vehicle_id,
      registrationNumber: d.registration_number,
      vehicleName: d.vehicle_name,
      documentType: d.document_type,
      issueDate: d.issue_date,
      expiryDate: d.expiry_date,
      remainingDays: rem,
      bucket,
      severity,
    };
  });

  // Available operating hours per active vehicle = 8 hrs/day * days in window
  const availHoursPerVehicle = Math.max(8, days * 8);

  const allVehicleRows = vehiclesRes.rows.map((v) => {
    const b = bMap.get(v.id);
    const m = mMap.get(v.id);
    const e = eMap.get(v.id);

    const revenueGenerated = Number(b?.revenue_generated ?? 0);
    const maintenanceExpenditure = Number(m?.maint_cost ?? 0);
    const otherExpenses = Number(e?.other_expenses ?? 0);
    const fuelExpenses = Number(e?.fuel_expenses ?? 0);
    const netContribution = Number((revenueGenerated - maintenanceExpenditure).toFixed(2));
    const scheduledHours = Number(b?.scheduled_hours ?? 0);
    const isMaint = v.status === 'Under Maintenance' || v.status === 'Retired' || v.status === 'Out of Service';
    const utilisationRate = isMaint
      ? 0
      : Math.min(100, Math.round((scheduledHours / availHoursPerVehicle) * 100));

    const vAlerts = expiryAlerts.filter((a) => a.vehicleId === v.id);
    const hasExpired = vAlerts.some((a) => a.severity === 'red');
    const hasUrgent = vAlerts.some((a) => a.severity === 'orange' || a.severity === 'yellow');
    const healthStatus =
      v.status === 'Under Maintenance' || hasExpired
        ? 'Attention Required'
        : hasUrgent
        ? 'Warning'
        : 'Healthy';

    return {
      vehicleId: v.id,
      registrationNumber: v.registration_number,
      name: v.name,
      model: v.model,
      vehicleType: v.vehicle_type,
      manufacturer: v.manufacturer,
      fuelType: v.fuel_type,
      transmission: v.transmission,
      odometerReading: v.odometer_reading,
      status: v.status,
      totalBookings: Number(b?.total_bookings ?? 0),
      completedBookings: Number(b?.completed_bookings ?? 0),
      cancelledBookings: Number(b?.cancelled_bookings ?? 0),
      scheduledHours: Number(scheduledHours.toFixed(1)),
      utilisationRate,
      revenueGenerated,
      maintenanceExpenditure,
      otherExpenses,
      fuelExpenses,
      netContribution,
      maintEvents: Number(m?.maint_events ?? 0),
      scheduledMaintEvents: Number(m?.scheduled_events ?? 0),
      repairMaintEvents: Number(m?.repair_events ?? 0),
      overdueMaintEvents: Number(m?.overdue_events ?? 0),
      upcomingMaintEvents: Number(m?.upcoming_events ?? 0),
      lastServiceDate: m?.latest_service || v.last_service_date,
      nextServiceDate: v.next_service_date,
      insuranceExpiry: insuranceByVehicle.get(v.id) ?? null,
      healthStatus,
    };
  });

  // Apply filters
  const qSearch = (params.search || '').trim().toLowerCase();
  let filteredVehicles = allVehicleRows.filter((v) => {
    if (params.vehicleType && params.vehicleType !== 'all' && v.vehicleType !== params.vehicleType) {
      return false;
    }
    if (params.status && params.status !== 'all' && v.status !== params.status) {
      return false;
    }
    if (
      qSearch &&
      !v.registrationNumber.toLowerCase().includes(qSearch) &&
      !v.name.toLowerCase().includes(qSearch) &&
      !v.model.toLowerCase().includes(qSearch)
    ) {
      return false;
    }
    return true;
  });

  const sortBy = params.sortBy || 'revenue';
  const dir = params.sortDir === 'asc' ? 1 : -1;
  filteredVehicles = [...filteredVehicles].sort((a, b) => {
    switch (sortBy) {
      case 'maintenance':
        return (a.maintenanceExpenditure - b.maintenanceExpenditure) * dir;
      case 'netContribution':
        return (a.netContribution - b.netContribution) * dir;
      case 'utilisation':
        return (a.utilisationRate - b.utilisationRate) * dir;
      case 'bookings':
        return (a.completedBookings - b.completedBookings) * dir;
      case 'reg':
        return a.registrationNumber.localeCompare(b.registrationNumber) * dir;
      case 'revenue':
      default:
        return (a.revenueGenerated - b.revenueGenerated) * dir;
    }
  });

  // Overview KPIs (across full fleet / filtered window)
  const totalVehicles = allVehicleRows.length;
  const availableVehicles = allVehicleRows.filter((v) => v.status === 'Available').length;
  const inUseVehicles = allVehicleRows.filter((v) => v.status === 'In Use').length;
  const underMaintenanceVehicles = allVehicleRows.filter((v) => v.status === 'Under Maintenance').length;
  const documentsExpiringSoon = expiryAlerts.filter((a) => a.remainingDays <= 30).length;

  const totalFleetRevenue = Number(
    allVehicleRows.reduce((s, v) => s + v.revenueGenerated, 0).toFixed(2)
  );
  const totalMaintenanceExpenditure = Number(
    allVehicleRows.reduce((s, v) => s + v.maintenanceExpenditure, 0).toFixed(2)
  );
  const totalFuelAndOtherExpenses = Number(
    allVehicleRows.reduce((s, v) => s + v.otherExpenses, 0).toFixed(2)
  );
  const netContribution = Number((totalFleetRevenue - totalMaintenanceExpenditure).toFixed(2));

  const activeForUtil = allVehicleRows.filter(
    (v) => v.status !== 'Under Maintenance' && v.status !== 'Retired' && v.status !== 'Out of Service'
  );
  const fleetUtilisationRate =
    activeForUtil.length > 0
      ? Math.round(
          activeForUtil.reduce((s, v) => s + v.utilisationRate, 0) / activeForUtil.length
        )
      : 0;

  const prevRevenue = Number(prevBookingStatsRes.rows[0]?.revenue_generated ?? 0);
  const prevMaint = Number(prevMaintStatsRes.rows[0]?.maint_cost ?? 0);
  const revenueChangePct =
    prevRevenue > 0 ? Math.round(((totalFleetRevenue - prevRevenue) / prevRevenue) * 100) : null;
  const maintChangePct =
    prevMaint > 0 ? Math.round(((totalMaintenanceExpenditure - prevMaint) / prevMaint) * 100) : null;

  // Merge trends
  const maintTrendMap = new Map(maintDetailRes.rows.map((r) => [r.period, Number(r.cost)]));
  const activeCount = Math.max(1, activeForUtil.length);
  const trends = trendsRes.rows.map((t) => ({
    period: t.period,
    completedBookings: t.completed_bookings,
    totalBookings: t.total_bookings,
    revenue: Number(t.revenue),
    maintenanceCost: maintTrendMap.get(t.period) ?? 0,
    utilisationPct: Math.min(100, Math.round((t.scheduled_hours / (activeCount * 8)) * 100)),
  }));

  const maintenanceIntelligence = {
    totalExpenditure: totalMaintenanceExpenditure,
    avgCostPerVehicle:
      totalVehicles > 0 ? Number((totalMaintenanceExpenditure / totalVehicles).toFixed(2)) : 0,
    totalEvents: allVehicleRows.reduce((s, v) => s + v.maintEvents, 0),
    scheduledEvents: allVehicleRows.reduce((s, v) => s + v.scheduledMaintEvents, 0),
    repairEvents: allVehicleRows.reduce((s, v) => s + v.repairMaintEvents, 0),
    overdueCount: allVehicleRows.reduce((s, v) => s + v.overdueMaintEvents, 0),
    upcomingCount: allVehicleRows.reduce((s, v) => s + v.upcomingMaintEvents, 0),
    dueForServiceCount: allVehicleRows.filter(
      (v) => v.nextServiceDate && v.nextServiceDate <= today
    ).length,
    topExpensiveVehicles: [...allVehicleRows]
      .sort((a, b) => b.maintenanceExpenditure - a.maintenanceExpenditure)
      .slice(0, 5),
  };

  return {
    dateRange: { from, to, prevFrom, prevTo },
    methodologyNote:
      'Vehicle revenue is attributed from Completed bookings (course fee / lesson package count). Cancelled bookings are excluded. Fuel & other expenses are tracked separately from maintenance expenditure.',
    overview: {
      totalVehicles,
      availableVehicles,
      inUseVehicles,
      underMaintenanceVehicles,
      documentsExpiringSoon,
      totalFleetRevenue,
      totalMaintenanceExpenditure,
      totalFuelAndOtherExpenses,
      netContribution,
      fleetUtilisationRate,
      revenueChangePct,
      maintChangePct,
    },
    vehicles: filteredVehicles,
    trends,
    expiryAlerts,
    expirySummary: {
      expired: expiryAlerts.filter((a) => a.remainingDays < 0).length,
      within7Days: expiryAlerts.filter((a) => a.remainingDays >= 0 && a.remainingDays <= 7).length,
      within30Days: expiryAlerts.filter((a) => a.remainingDays > 7 && a.remainingDays <= 30).length,
      within60Days: expiryAlerts.filter((a) => a.remainingDays > 30 && a.remainingDays <= 60).length,
      valid: expiryAlerts.filter((a) => a.remainingDays > 60).length,
    },
    maintenanceIntelligence,
  };
}

export async function getFleetVehicleDetails(vehicleId: string) {
  const vRes = await query(
    `SELECT * FROM vehicles WHERE id = $1 LIMIT 1`,
    [vehicleId]
  );
  const vehicle = vRes.rows[0];
  if (!vehicle) {
    throw new HttpError(404, 'Vehicle not found.');
  }

  const [docsRes, maintRes, bookingsRes, expensesRes] = await Promise.all([
    query(
      `SELECT *, (expiry_date - CURRENT_DATE)::int AS remaining_days
       FROM vehicle_documents WHERE vehicle_id = $1 ORDER BY expiry_date ASC`,
      [vehicleId]
    ),
    query(
      `SELECT * FROM maintenance_records WHERE vehicle_id = $1 ORDER BY service_date DESC`,
      [vehicleId]
    ),
    query(
      `SELECT b.*, l.name AS learner_name, i.name AS instructor_name, c.title AS course_title,
              CASE WHEN b.status = 'Completed'
                THEN ROUND(COALESCE(c.fee / NULLIF(c.lesson_package_count, 0), 0), 2)
                ELSE 0
              END AS attributed_revenue
       FROM bookings b
       JOIN learners l ON l.id = b.learner_id
       JOIN instructors i ON i.id = b.instructor_id
       LEFT JOIN courses c ON c.id = b.course_id
       WHERE b.vehicle_id = $1
       ORDER BY b.booking_date DESC, b.start_time DESC`,
      [vehicleId]
    ),
    query(
      `SELECT * FROM vehicle_expenses WHERE vehicle_id = $1 ORDER BY expense_date DESC`,
      [vehicleId]
    ),
  ]);

  const totalRevenue = bookingsRes.rows.reduce(
    (sum, b) => sum + Number(b.attributed_revenue ?? 0),
    0
  );
  const totalMaintenance = maintRes.rows.reduce(
    (sum, m) => sum + (m.status !== 'Cancelled' ? Number(m.cost ?? 0) : 0),
    0
  );
  const totalExpenses = expensesRes.rows.reduce(
    (sum, e) => sum + Number(e.amount ?? 0),
    0
  );

  // Build chronological timeline
  const timeline: Array<{ id: string; date: string; type: string; title: string; detail: string }> = [];
  for (const b of bookingsRes.rows) {
    timeline.push({
      id: `bk-${b.id}`,
      date: String(b.booking_date).slice(0, 10),
      type: 'Booking',
      title: `${b.lesson_type} (${b.status})`,
      detail: `Learner: ${b.learner_name} · Instructor: ${b.instructor_name} · ₹${Number(b.attributed_revenue).toLocaleString()}`,
    });
  }
  for (const m of maintRes.rows) {
    timeline.push({
      id: `mt-${m.id}`,
      date: String(m.service_date).slice(0, 10),
      type: 'Maintenance',
      title: `${m.maintenance_type} (${m.status})`,
      detail: `₹${Number(m.cost).toLocaleString()} · ${m.service_provider || 'Service Center'}`,
    });
  }
  for (const e of expensesRes.rows) {
    timeline.push({
      id: `ex-${e.id}`,
      date: String(e.expense_date).slice(0, 10),
      type: e.expense_type,
      title: `${e.expense_type} Expense`,
      detail: `₹${Number(e.amount).toLocaleString()} · ${e.description}`,
    });
  }
  timeline.sort((a, b) => b.date.localeCompare(a.date));

  return {
    vehicle,
    summary: {
      totalBookings: bookingsRes.rows.filter((b) => b.status !== 'Cancelled').length,
      completedBookings: bookingsRes.rows.filter((b) => b.status === 'Completed').length,
      totalRevenue: Number(totalRevenue.toFixed(2)),
      totalMaintenance: Number(totalMaintenance.toFixed(2)),
      totalExpenses: Number(totalExpenses.toFixed(2)),
      netContribution: Number((totalRevenue - totalMaintenance).toFixed(2)),
    },
    documents: docsRes.rows,
    maintenance: maintRes.rows,
    bookings: bookingsRes.rows,
    expenses: expensesRes.rows,
    timeline: timeline.slice(0, 30),
  };
}
