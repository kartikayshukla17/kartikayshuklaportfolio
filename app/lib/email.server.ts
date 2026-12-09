import { Resend } from "resend";

let cached: Resend | undefined;

function getResend(): Resend {
  if (!cached) {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error("RESEND_API_KEY is not set.");
    cached = new Resend(key);
  }
  return cached;
}

/** Plain-text sign-in code email, in the site's own voice. */
export async function sendOtpEmail(email: string, otp: string): Promise<void> {
  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("EMAIL_FROM is not set.");

  await getResend().emails.send({
    from,
    to: email,
    subject: `${otp} is your code`,
    text: `${otp}\n\nThis code gets you signed in to comment. It expires in 10 minutes.\n\nDidn't request this? Ignore it — nothing happens without the code.`,
  });
}
