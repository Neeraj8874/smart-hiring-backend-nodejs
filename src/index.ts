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

app.use(cors());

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
