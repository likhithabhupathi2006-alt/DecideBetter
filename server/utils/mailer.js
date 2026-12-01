const nodemailer = require('nodemailer');

let transporter;
function getTransport() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

// Without SMTP settings (local development) the email is printed to the server console instead.
exports.sendMail = async ({ to, subject, text, html }) => {
  const t = getTransport();
  if (!t) {
    console.log(`\n=== EMAIL (SMTP not configured, printed instead) ===\nTo: ${to}\nSubject: ${subject}\n\n${text}\n====================================================\n`);
    return { dev: true };
  }
  await t.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text, html });
  return { sent: true };
};

const wrap = (title, body, cta, link) => `
<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#1a1830">
  <h2 style="margin:0 0 12px">${title}</h2>
  <p style="line-height:1.5">${body}</p>
  <p style="margin:24px 0"><a href="${link}" style="background:#6c47ff;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">${cta}</a></p>
  <p style="font-size:13px;color:#6a6783">If the button does not work, paste this link into your browser:<br>${link}</p>
</div>`;

exports.verifyEmailMessage = (name, link) => ({
  subject: 'Verify your DecideBetter email',
  text: `Hi ${name},\n\nConfirm your email to unlock shareable reports:\n${link}\n\nThis link works for 24 hours.`,
  html: wrap(`Hi ${name}, one quick tap`, 'Confirm your email so we know it is really you. This link works for 24 hours.', 'Verify my email', link),
});

exports.resetPasswordMessage = (name, link) => ({
  subject: 'Reset your DecideBetter password',
  text: `Hi ${name},\n\nReset your password here:\n${link}\n\nThis link works for 1 hour. If you did not ask for this, ignore this email.`,
  html: wrap(`Hi ${name}, forgot your password?`, 'It happens to the best decision makers. This link works for 1 hour. If you did not ask for it, you can ignore this email.', 'Choose a new password', link),
});

exports.reviewReminderMessage = (name, titles, link) => ({
  subject: `${titles.length} decision${titles.length > 1 ? 's' : ''} ready for review`,
  text: `Hi ${name},\n\nPast-you made ${titles.length > 1 ? 'some calls' : 'a call'}. Time to see how ${titles.length > 1 ? 'they' : 'it'} turned out:\n\n${titles.map((t) => `- ${t}`).join('\n')}\n\nReflect now: ${link}`,
  html: wrap(`Hi ${name}, time to look back`, `Past-you made a call. These decisions are ready for a review:<br><br>${titles.map((t) => `&bull; ${t.replace(/</g, '&lt;')}`).join('<br>')}`, 'Reflect now', link),
});
