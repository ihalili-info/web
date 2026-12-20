// Receives the website contact form and emails it to Inforoot through Amazon SES.
// Runs as an AWS Lambda function behind a function URL. Settings come from environment variables:
//   MAIL_FROM, MAIL_TO, ALLOWED_ORIGINS (comma separated)

const TOPICS = ['Managed IT', 'SecOps', 'Software', 'Telecom', 'Hiring', 'Joining the team', 'Something else'];
const LIMITS = { name: 100, email: 200, message: 5000 };
const MAX_BODY = 20000;
const EMAIL = /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[a-z0-9-]{2,}$/i;

const reply = (statusCode, body) => ({
  statusCode,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  body: JSON.stringify(body),
});
const oneLine = (text) => text.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim();

export const createHandler = (send) => async (event) => {
  if (event.requestContext?.http?.method !== 'POST') return reply(405, { error: 'method' });

  const allowed = (process.env.ALLOWED_ORIGINS ?? '').split(',');
  if (!allowed.includes(event.headers?.origin)) return reply(403, { error: 'origin' });

  const raw = event.isBase64Encoded
    ? Buffer.from(event.body ?? '', 'base64').toString('utf8')
    : event.body ?? '';
  if (raw.length > MAX_BODY) return reply(413, { error: 'too long' });

  const form = new URLSearchParams(raw);
  // Hidden field that people never see. Anything in it means a bot filled in the form.
  if (form.get('fax')) return reply(400, { error: 'rejected' });

  const name = oneLine(form.get('name') ?? '');
  const email = (form.get('email') ?? '').trim();
  const topic = form.get('topic') ?? '';
  const message = (form.get('message') ?? '').trim();

  if (!name || name.length > LIMITS.name) return reply(400, { error: 'name' });
  if (email.length > LIMITS.email || !EMAIL.test(email)) return reply(400, { error: 'email' });
  if (!TOPICS.includes(topic)) return reply(400, { error: 'topic' });
  if (!message || message.length > LIMITS.message) return reply(400, { error: 'message' });

  try {
    await send({
      FromEmailAddress: `Inforoot website <${process.env.MAIL_FROM}>`,
      Destination: { ToAddresses: [process.env.MAIL_TO] },
      ReplyToAddresses: [email],
      Content: {
        Simple: {
          Subject: { Data: `Website enquiry: ${topic}, from ${name}`, Charset: 'UTF-8' },
          Body: {
            Text: {
              Data: `Name: ${name}\nEmail: ${email}\nAbout: ${topic}\n\n${message}\n`,
              Charset: 'UTF-8',
            },
          },
        },
      },
    });
  } catch (error) {
    // Log the cause only, never what the visitor wrote.
    console.error('Send failed:', error.name);
    return reply(502, { error: 'send' });
  }
  return reply(200, { ok: true });
};

let client;
export const handler = createHandler(async (input) => {
  const { SESv2Client, SendEmailCommand } = await import('@aws-sdk/client-sesv2');
  client ??= new SESv2Client();
  await client.send(new SendEmailCommand(input));
});
