import cors from 'cors';
import express from 'express';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import analyticsRouter from './routes/analytics';
import attendanceRouter from './routes/attendance';
import authRouter from './routes/auth';
import bookingsRouter from './routes/bookings';
import coursesRouter from './routes/courses';
import {
  maintenanceRouter,
  vehicleDocumentsRouter,
  vehiclesRouter,
} from './routes/fleet';
import healthRouter from './routes/health';
import instructorsRouter from './routes/instructors';
import learnersRouter from './routes/learners';
import leaveRequestsRouter from './routes/leaveRequests';
import lessonRecordsRouter from './routes/lessonRecords';
import licencesRouter from './routes/licences';
import paymentsRouter from './routes/payments';
import usersRouter from './routes/users';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/learners', learnersRouter);
  app.use('/api/instructors', instructorsRouter);
  app.use('/api/courses', coursesRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api/vehicles', vehiclesRouter);
  app.use('/api/maintenance', maintenanceRouter);
  app.use('/api/vehicle-documents', vehicleDocumentsRouter);
  app.use('/api/attendance', attendanceRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/leave-requests', leaveRequestsRouter);
  app.use('/api/lesson-records', lessonRecordsRouter);
  app.use('/api/licences', licencesRouter);
  app.use('/api/analytics', analyticsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
