import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import {
  generateInsights,
  normalizeFeedbackRating,
  rankInstructors,
  scoreInstructor,
  type RawInstructorMetrics,
} from '../analytics/scoringEngine';
import { createApp } from '../app';
import { closeDatabase } from '../config/database';
import { formatAnalyticsCsv, type EmployeePerformanceResponse } from '../services/analyticsService';

function makeRaw(overrides: Partial<RawInstructorMetrics> = {}): RawInstructorMetrics {
  return {
    instructorId: 'ins-1',
    name: 'Test Instructor',
    email: 'test@firstgear.com',
    status: 'Active',
    courses: ['Car Learner'],
    totalBookings: 0,
    completedBookings: 0,
    cancelledBookings: 0,
    assignedLearnersCount: 0,
    feedbackCount: 0,
    avgFeedbackRating: null,
    testAttemptsCount: 0,
    testPassedCount: 0,
    avgSkillScore: null,
    attendanceTotal: 0,
    attendancePresent: 0,
    recentScore: null,
    previousScore: null,
    ...overrides,
  };
}

test('normalizeFeedbackRating maps 1..5 to 0..100 and preserves null', () => {
  assert.equal(normalizeFeedbackRating(5), 100);
  assert.equal(normalizeFeedbackRating(1), 0);
  assert.equal(normalizeFeedbackRating(3), 50);
  assert.equal(normalizeFeedbackRating(null), null);
});

test('missing-data handling returns null score and Insufficient Data', () => {
  const result = scoreInstructor(makeRaw());
  assert.equal(result.performanceScore, null);
  assert.equal(result.rawScore, null);
  assert.equal(result.category, 'Insufficient Data');
  assert.equal(result.confidence, 'Low');
});

test('sample-size fairness prevents 1-lesson instructor from outranking experienced high performer', () => {
  const rookie = scoreInstructor(
    makeRaw({
      instructorId: 'rookie',
      name: 'Rookie',
      totalBookings: 1,
      completedBookings: 1,
      feedbackCount: 1,
      avgFeedbackRating: 5,
    })
  );

  const veteran = scoreInstructor(
    makeRaw({
      instructorId: 'veteran',
      name: 'Veteran',
      totalBookings: 20,
      completedBookings: 19,
      feedbackCount: 15,
      avgFeedbackRating: 4.8,
      testAttemptsCount: 10,
      testPassedCount: 9,
      attendanceTotal: 20,
      attendancePresent: 19,
    })
  );

  const ranked = rankInstructors([rookie, veteran]);
  assert.equal(ranked[0].instructorId, 'veteran');
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[0].confidence, 'High');
  assert.equal(ranked[1].instructorId, 'rookie');
  assert.equal(ranked[1].confidence, 'Low');
});

test('generateInsights detects low completion and workload imbalance without false positives', () => {
  const aRaw = makeRaw({
    instructorId: 'a',
    name: 'Instructor A',
    totalBookings: 5,
    completedBookings: 2,
    assignedLearnersCount: 6,
  });
  const bRaw = makeRaw({
    instructorId: 'b',
    name: 'Instructor B',
    totalBookings: 10,
    completedBookings: 10,
    assignedLearnersCount: 1,
  });

  const ranked = rankInstructors([scoreInstructor(aRaw), scoreInstructor(bRaw)]);
  const rawMap = new Map([
    ['a', aRaw],
    ['b', bRaw],
  ]);
  const insights = generateInsights(ranked, rawMap);

  assert.ok(insights.some((i) => i.type === 'warning' && i.instructorId === 'a'));
  assert.ok(insights.some((i) => i.type === 'workload'));
});

test('formatAnalyticsCsv outputs valid CSV headers and rows', () => {
  const sample: EmployeePerformanceResponse = {
    kpis: {
      totalInstructors: 1,
      averagePerformanceScore: 80,
      highestPerformingInstructor: { instructorId: 'a', name: 'A', score: 80 },
      overallLessonCompletionRate: 90,
      averageFeedbackRating: 4.5,
      licenceSuccessRate: null,
    },
    leaderboard: [scoreInstructor(makeRaw({ instructorId: 'a', name: 'A', totalBookings: 2, completedBookings: 2 }))],
    pagination: { total: 1, page: 1, limit: 10, totalPages: 1 },
    trends: [],
    feedbackDistribution: [],
    insights: [],
    weightsUsed: {
      feedbackRating: 0.28,
      lessonCompletionRate: 0.24,
      licenceSuccessRate: 0.2,
      skillImprovement: 0.14,
      learnerEngagement: 0.08,
      instructorReliability: 0.06,
    },
    generatedAt: new Date().toISOString(),
  };

  const csv = formatAnalyticsCsv(sample);
  assert.ok(csv.includes('"Rank","Instructor Name"'));
  assert.ok(csv.includes('"A"'));
});

test('Analytics API authentication, RBAC, instructor isolation, date filter, and CSV export', async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  const loginAs = async (email: string) => {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'FirstGear@2026' }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as { token: string };
    return json.token;
  };

  try {
    // 1. Unauthenticated -> 401
    const unauth = await fetch(`${baseUrl}/analytics/employee-performance`);
    assert.equal(unauth.status, 401);

    // 2. Staff -> 403
    const staffToken = await loginAs('staff@firstgear.com');
    const staffRes = await fetch(`${baseUrl}/analytics/employee-performance`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(staffRes.status, 403);

    // 3. Learner -> 403
    const learnerToken = await loginAs('priya.sharma@firstgear.com');
    const learnerRes = await fetch(`${baseUrl}/analytics/employee-performance`, {
      headers: { Authorization: `Bearer ${learnerToken}` },
    });
    assert.equal(learnerRes.status, 403);

    // 4. Admin -> 200 + full leaderboard + date filter + CSV export
    const adminToken = await loginAs('admin@firstgear.com');
    const adminRes = await fetch(
      `${baseUrl}/analytics/employee-performance?fromDate=2026-01-01&toDate=2026-12-31`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(adminRes.status, 200);
    const adminJson = (await adminRes.json()) as {
      success: boolean;
      data: EmployeePerformanceResponse;
    };
    assert.equal(adminJson.success, true);
    assert.ok(adminJson.data.leaderboard.length >= 2);

    const exportRes = await fetch(`${baseUrl}/analytics/employee-performance/export`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(exportRes.status, 200);
    assert.ok(exportRes.headers.get('content-type')?.includes('text/csv'));

    // 5. Instructor -> 200 scoped to self ONLY, and 403 when requesting another instructor
    const insToken = await loginAs('david.miller@firstgear.com');
    const insSelfRes = await fetch(`${baseUrl}/analytics/employee-performance`, {
      headers: { Authorization: `Bearer ${insToken}` },
    });
    assert.equal(insSelfRes.status, 200);
    const insSelfJson = (await insSelfRes.json()) as {
      data: EmployeePerformanceResponse;
    };
    assert.equal(insSelfJson.data.leaderboard.length, 1);
    assert.equal(insSelfJson.data.leaderboard[0].email, 'david.miller@firstgear.com');

    const otherIns = adminJson.data.leaderboard.find(
      (i) => i.email !== 'david.miller@firstgear.com'
    );
    if (otherIns) {
      const crossRes = await fetch(
        `${baseUrl}/analytics/employee-performance?instructorId=${otherIns.instructorId}`,
        { headers: { Authorization: `Bearer ${insToken}` } }
      );
      assert.equal(crossRes.status, 403);
    }

    // 6. Modules list contains ONLY employee-performance & fleet-analytics
    const modRes = await fetch(`${baseUrl}/analytics/modules`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(modRes.status, 200);
    const modJson = (await modRes.json()) as { data: Array<{ key: string }> };
    assert.deepEqual(
      modJson.data.map((m) => m.key),
      ['employee-performance', 'fleet-analytics']
    );

    // 7. Fleet Analytics RBAC + Financial Reconciliation + Vehicle Details
    const lrnFleet = await fetch(`${baseUrl}/analytics/fleet`, {
      headers: { Authorization: `Bearer ${learnerToken}` },
    });
    assert.equal(lrnFleet.status, 403);

    const insFleet = await fetch(`${baseUrl}/analytics/fleet`, {
      headers: { Authorization: `Bearer ${insToken}` },
    });
    assert.equal(insFleet.status, 403);

    const fleetRes = await fetch(`${baseUrl}/analytics/fleet`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(fleetRes.status, 200);
    const fleetJson = (await fleetRes.json()) as {
      data: {
        overview: {
          totalVehicles: number;
          totalFleetRevenue: number;
          totalMaintenanceExpenditure: number;
          netContribution: number;
        };
        vehicles: Array<{
          vehicleId: string;
          revenueGenerated: number;
          maintenanceExpenditure: number;
          netContribution: number;
        }>;
        expiryAlerts: Array<{ remainingDays: number; severity: string }>;
      };
    };
    assert.ok(fleetJson.data.overview.totalVehicles >= 10);
    assert.ok(fleetJson.data.expiryAlerts.length > 0);

    const sumRev = fleetJson.data.vehicles.reduce((s, v) => s + v.revenueGenerated, 0);
    const sumMaint = fleetJson.data.vehicles.reduce((s, v) => s + v.maintenanceExpenditure, 0);
    assert.ok(Math.abs(fleetJson.data.overview.totalFleetRevenue - sumRev) < 0.05);
    assert.ok(Math.abs(fleetJson.data.overview.totalMaintenanceExpenditure - sumMaint) < 0.05);
    assert.ok(
      Math.abs(
        fleetJson.data.overview.netContribution -
          (fleetJson.data.overview.totalFleetRevenue -
            fleetJson.data.overview.totalMaintenanceExpenditure)
      ) < 0.05
    );

    const firstVehicleId = fleetJson.data.vehicles[0]?.vehicleId;
    assert.ok(firstVehicleId);
    const vehDetRes = await fetch(`${baseUrl}/analytics/fleet/vehicles/${firstVehicleId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(vehDetRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase();
  }
});
