import express from 'express';
import dotenv from 'dotenv';
import { jobRoutes, jobMetaRoutes } from './modules/jobs';
import { candidateRoutes } from './modules/candidates';
import path from 'path';
import cors from 'cors';
import cookieParser from "cookie-parser";
import { permisissionRoutes, roleRoutes, adminUserRoutes, resourceRoutes } from './modules/admin';
import { authUserRoutes } from './modules/auth';

dotenv.config();
const app = express();

const allowedOrigins = [
  'http://13.221.109.161',
  'http://localhost:3000',
  'http://44.222.228.28',
  process.env.FRONTEND_URL || ''
].filter(Boolean);

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'ngrok-skip-browser-warning'
    ],
    optionsSuccessStatus: 204
  })
);

app.options(/.*/, cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'ngrok-skip-browser-warning'
  ],
  optionsSuccessStatus: 204
}));

app.use(cookieParser());
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use(express.json());
app.use('/api/auth', authUserRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/jobs/meta', jobMetaRoutes);
app.use('/api/candidates', candidateRoutes);
app.use('/api/admin/roles', roleRoutes);
app.use('/api/admin/users', adminUserRoutes);
app.use('/api/admin/permissions', permisissionRoutes);
app.use('/api/admin/resources', resourceRoutes);

app.use("/health-check", (req, res): any => {
  return res.json("Healthy")
})

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Server started on port ${PORT}`);
});
