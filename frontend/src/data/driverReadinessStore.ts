export type ReadinessCategory =
  | 'Ready for Instructor Review'
  | 'Almost Ready'
  | 'Needs More Practice'
  | 'Additional Training Required';

export interface DrivingSkillScores {
  vehicleControl: number; // 1..5
  steeringLane: number; // 1..5
  gearClutch: number; // 1..5
  brakingStopping: number; // 1..5
  roadAwareness: number; // 1..5
  parkingManoeuvring: number; // 1..5
}

export const SKILL_LABELS: Array<{ key: keyof DrivingSkillScores; label: string }> = [
  { key: 'vehicleControl', label: 'Vehicle control' },
  { key: 'steeringLane', label: 'Steering and lane control' },
  { key: 'gearClutch', label: 'Gear and clutch use' },
  { key: 'brakingStopping', label: 'Braking and stopping' },
  { key: 'roadAwareness', label: 'Road awareness and traffic rules' },
  { key: 'parkingManoeuvring', label: 'Parking and manoeuvring' },
];

export interface MockDrivingAssessment {
  id: string;
  learnerEmail: string;
  learnerName: string;
  courseName: string;
  instructorName: string;
  testDate: string;
  skills: DrivingSkillScores;
  totalPoints: number; // out of 30
  percentageScore: number; // 0..100
  remarks: string;
}

export interface CbtPracticeAttempt {
  id: string;
  learnerEmail: string;
  learnerName: string;
  date: string;
  correctCount: number;
  totalQuestions: number;
  percentageScore: number;
  weakTopics: string[];
}

export interface CbtQuestion {
  id: string;
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export const CBT_QUESTION_BANK: CbtQuestion[] = [
  {
    id: 'cbt-1',
    topic: 'Traffic Rules',
    question: 'What should you do when approaching a flashing amber traffic light?',
    options: [
      'Speed up to cross before it turns red',
      'Slow down and proceed with caution, yielding to pedestrians and cross traffic',
      'Stop permanently until it turns green',
      'Sound the horn continuously and pass',
    ],
    correctIndex: 1,
  },
  {
    id: 'cbt-2',
    topic: 'Road Signs',
    question: 'An octagonal red sign with white lettering indicates:',
    options: [
      'Give Way',
      'No Entry',
      'Mandatory Stop',
      'Speed Limit Ends',
    ],
    correctIndex: 2,
  },
  {
    id: 'cbt-3',
    topic: 'Safe Following Distance',
    question: 'Under normal dry road conditions, what is the minimum safe following gap?',
    options: [
      '1-second rule',
      '2-to-3-second rule',
      'Half a car length',
      '5 meters regardless of speed',
    ],
    correctIndex: 1,
  },
  {
    id: 'cbt-4',
    topic: 'Right of Way',
    question: 'At a roundabout, who generally has the right of way?',
    options: [
      'Vehicles entering from the left',
      'Vehicles already circulating inside the roundabout',
      'The largest vehicle approaching',
      'Vehicles turning left immediately',
    ],
    correctIndex: 1,
  },
  {
    id: 'cbt-5',
    topic: 'Vehicle Control',
    question: 'Before changing lanes on a multi-lane road, what is the correct sequence?',
    options: [
      'Steer first, then check mirrors',
      'Check mirrors, signal, check blind spot, then change lane smoothly',
      'Signal and brake abruptly',
      'Flash headlights and accelerate',
    ],
    correctIndex: 1,
  },
  {
    id: 'cbt-6',
    topic: 'Road Markings',
    question: 'A continuous solid white line in the center of a two-way road means:',
    options: [
      'Overtaking is permitted anytime',
      'Parking is allowed on the center line',
      'Do not cross or overtake across the line',
      'It marks a pedestrian crossing only',
    ],
    correctIndex: 2,
  },
  {
    id: 'cbt-7',
    topic: 'Braking & Weather',
    question: 'On a wet or slippery road, how should you adjust your driving?',
    options: [
      'Increase speed to clear water faster',
      'Increase following distance and brake gently earlier',
      'Use high-beam headlights in daylight',
      'Coast in neutral while turning',
    ],
    correctIndex: 1,
  },
  {
    id: 'cbt-8',
    topic: 'Pedestrian Safety',
    question: 'When approaching an unmarked pedestrian crossing with someone waiting to cross:',
    options: [
      'Slow down and stop safely to let the pedestrian cross',
      'Flash headlights to warn them to wait',
      'Swish around them without slowing',
      'Only stop if a traffic officer is present',
    ],
    correctIndex: 0,
  },
];

const READINESS_STORAGE_KEY = 'firstgear_driver_readiness_v1';

interface ReadinessStoreState {
  cbtAttempts: CbtPracticeAttempt[];
  mockAssessments: MockDrivingAssessment[];
}

const DEFAULT_STORE: ReadinessStoreState = {
  cbtAttempts: [
    {
      id: 'CBT-101',
      learnerEmail: 'priya.sharma@firstgear.com',
      learnerName: 'Priya Sharma',
      date: '2026-12-17',
      correctCount: 7,
      totalQuestions: 8,
      percentageScore: 88,
      weakTopics: ['Road Markings'],
    },
    {
      id: 'CBT-102',
      learnerEmail: 'sophia.chen@example.com',
      learnerName: 'Sophia Chen',
      date: '2026-12-18',
      correctCount: 7,
      totalQuestions: 8,
      percentageScore: 88,
      weakTopics: ['Braking & Weather'],
    },
    {
      id: 'CBT-103',
      learnerEmail: 'liam.oconnor@example.com',
      learnerName: 'Liam O’Connor',
      date: '2026-12-16',
      correctCount: 6,
      totalQuestions: 8,
      percentageScore: 75,
      weakTopics: ['Right of Way', 'Road Signs'],
    },
    {
      id: 'CBT-104',
      learnerEmail: 'amara.patel@example.com',
      learnerName: 'Amara Patel',
      date: '2026-12-15',
      correctCount: 5,
      totalQuestions: 8,
      percentageScore: 63,
      weakTopics: ['Traffic Rules', 'Safe Following Distance', 'Road Markings'],
    },
  ],
  mockAssessments: [
    {
      id: 'MOCK-201',
      learnerEmail: 'priya.sharma@firstgear.com',
      learnerName: 'Priya Sharma',
      courseName: 'Car Learner',
      instructorName: 'David Miller',
      testDate: '2026-12-18',
      skills: {
        vehicleControl: 4,
        steeringLane: 4,
        gearClutch: 4,
        brakingStopping: 4,
        roadAwareness: 4,
        parkingManoeuvring: 3,
      },
      totalPoints: 23,
      percentageScore: 77,
      remarks: 'Good road awareness and smooth braking. Needs extra practice in reverse parking.',
    },
    {
      id: 'MOCK-202',
      learnerEmail: 'sophia.chen@example.com',
      learnerName: 'Sophia Chen',
      courseName: 'Car Learner',
      instructorName: 'David Miller',
      testDate: '2026-12-18',
      skills: {
        vehicleControl: 5,
        steeringLane: 4,
        gearClutch: 4,
        brakingStopping: 5,
        roadAwareness: 5,
        parkingManoeuvring: 4,
      },
      totalPoints: 27,
      percentageScore: 90,
      remarks: 'Strong control and confident highway merging.',
    },
    {
      id: 'MOCK-203',
      learnerEmail: 'liam.oconnor@example.com',
      learnerName: 'Liam O’Connor',
      courseName: 'Car + Licence',
      instructorName: 'Hannah Brooks',
      testDate: '2026-12-17',
      skills: {
        vehicleControl: 4,
        steeringLane: 4,
        gearClutch: 3,
        brakingStopping: 4,
        roadAwareness: 4,
        parkingManoeuvring: 3,
      },
      totalPoints: 22,
      percentageScore: 73,
      remarks: 'Steady steering; focus on clutch timing on slopes and parallel parking.',
    },
  ],
};

export function loadReadinessStore(): ReadinessStoreState {
  try {
    const raw = localStorage.getItem(READINESS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ReadinessStoreState;
      if (Array.isArray(parsed.cbtAttempts) && Array.isArray(parsed.mockAssessments)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to initial seeded state
  }
  return DEFAULT_STORE;
}

export function saveReadinessStore(state: ReadinessStoreState): void {
  try {
    localStorage.setItem(READINESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function calculateSkillTotals(skills: DrivingSkillScores): {
  totalPoints: number;
  percentageScore: number;
} {
  const totalPoints =
    skills.vehicleControl +
    skills.steeringLane +
    skills.gearClutch +
    skills.brakingStopping +
    skills.roadAwareness +
    skills.parkingManoeuvring;
  const percentageScore = Math.round((totalPoints / 30) * 100);
  return { totalPoints, percentageScore };
}

export function computeDriverReadiness(
  cbtScore: number | null,
  mockScore: number | null
): {
  readinessScore: number | null;
  category: ReadinessCategory;
} {
  if (cbtScore === null && mockScore === null) {
    return { readinessScore: null, category: 'Additional Training Required' };
  }

  let score: number;
  if (cbtScore !== null && mockScore !== null) {
    score = Math.round(cbtScore * 0.4 + mockScore * 0.6);
  } else if (cbtScore !== null) {
    score = Math.round(cbtScore * 0.4);
  } else {
    score = Math.round((mockScore as number) * 0.6);
  }

  if (score >= 85) return { readinessScore: score, category: 'Ready for Instructor Review' };
  if (score >= 70) return { readinessScore: score, category: 'Almost Ready' };
  if (score >= 50) return { readinessScore: score, category: 'Needs More Practice' };
  return { readinessScore: score, category: 'Additional Training Required' };
}
