process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.ENABLE_CRON = 'false';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.AUTH_RATE_LIMIT = process.env.AUTH_RATE_LIMIT || '1000';
