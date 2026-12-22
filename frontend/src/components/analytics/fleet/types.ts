export interface FleetOverview {
  totalVehicles: number;
  availableVehicles: number;
  inUseVehicles: number;
  underMaintenanceVehicles: number;
  documentsExpiringSoon: number;
  totalFleetRevenue: number;
  totalMaintenanceExpenditure: number;
  totalFuelAndOtherExpenses: number;
  netContribution: number;
  fleetUtilisationRate: number;
  revenueChangePct: number | null;
  maintChangePct: number | null;
}

export interface FleetVehicleMetric {
  vehicleId: string;
  registrationNumber: string;
  name: string;
  model: string;
  vehicleType: string;
  manufacturer: string;
  fuelType: string;
  transmission: string;
  odometerReading: number;
  status: string;
  totalBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  scheduledHours: number;
  utilisationRate: number;
  revenueGenerated: number;
  maintenanceExpenditure: number;
  otherExpenses: number;
  fuelExpenses: number;
  netContribution: number;
  maintEvents: number;
  scheduledMaintEvents: number;
  repairMaintEvents: number;
  overdueMaintEvents: number;
  upcomingMaintEvents: number;
  lastServiceDate: string | null;
  nextServiceDate: string | null;
  insuranceExpiry: string | null;
  healthStatus: 'Healthy' | 'Warning' | 'Attention Required';
}

export interface FleetTrendPoint {
  period: string;
  completedBookings: number;
  totalBookings: number;
  revenue: number;
  maintenanceCost: number;
  utilisationPct: number;
}

export interface ExpiryAlertItem {
  id: string;
  vehicleId: string;
  registrationNumber: string;
  vehicleName: string;
  documentType: string;
  issueDate: string | null;
  expiryDate: string;
  remainingDays: number;
  bucket: string;
  severity: 'red' | 'orange' | 'yellow' | 'green';
}

export interface FleetAnalyticsResponse {
  dateRange: { from: string; to: string; prevFrom: string; prevTo: string };
  methodologyNote: string;
  overview: FleetOverview;
  vehicles: FleetVehicleMetric[];
  trends: FleetTrendPoint[];
  expiryAlerts: ExpiryAlertItem[];
  expirySummary: {
    expired: number;
    within7Days: number;
    within30Days: number;
    within60Days: number;
    valid: number;
  };
  maintenanceIntelligence: {
    totalExpenditure: number;
    avgCostPerVehicle: number;
    totalEvents: number;
    scheduledEvents: number;
    repairEvents: number;
    overdueCount: number;
    upcomingCount: number;
    dueForServiceCount: number;
    topExpensiveVehicles: FleetVehicleMetric[];
  };
}
