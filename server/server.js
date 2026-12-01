require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { startJobs } = require('./jobs');

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is missing in .env');
process.on('unhandledRejection', (e) => console.error('Unhandled rejection:', e));

const PORT = process.env.PORT || 5000;
connectDB()
  .then(() => { app.listen(PORT, () => console.log(`API running on port ${PORT}`)); startJobs(); })
  .catch((e) => { console.error(e.message); process.exit(1); });
