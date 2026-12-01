const cron = require('node-cron');
const { runReviewReminders, cleanupExpiredTokens } = require('./reminders');

exports.startJobs = () => {
  if (process.env.ENABLE_CRON === 'false') return console.log('Scheduled jobs are disabled (ENABLE_CRON=false).');
  const timezone = process.env.CRON_TZ || 'UTC';
  cron.schedule('0 8 * * *', async () => {
    try { console.log('[cron] review reminders:', await runReviewReminders()); } catch (e) { console.error('[cron] reminders failed:', e.message); }
  }, { timezone });
  cron.schedule('0 3 * * *', async () => {
    try { console.log('[cron] token cleanup:', await cleanupExpiredTokens()); } catch (e) { console.error('[cron] cleanup failed:', e.message); }
  }, { timezone });
  console.log(`Scheduled jobs on (${timezone}): reminders 08:00, token cleanup 03:00`);
};
