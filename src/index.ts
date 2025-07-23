import express from 'express';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes';
import resumeRoutes from './routes/resumeRoutes';
import jobRoutes from './routes/jobRoutes';
import jobMetaRoutes from './routes/jobMetaRoutes';
import candidateRoutes from './routes/candidateRoutes';
import path from 'path';
import adminRoutes from './routes/adminRoutes';
import cors from 'cors';

dotenv.config();
const app = express();

app.use(cors());

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/jobs/meta', jobMetaRoutes);
app.use('/api/resumes', resumeRoutes);
app.use('/api/candidates', candidateRoutes);
app.use('/api/admin', adminRoutes);

app.use("/health-check", (req, res): any => {
  return res.json("Healthy")
})

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Server started on port ${PORT}`);
});
