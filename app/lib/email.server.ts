import * as Sentry from "@sentry/react-router";
import nodemailer, { type Transporter } from "nodemailer";
import { Resend } from "resend";
import { SITE_URL } from "~/data/site";
import { captureAndRethrow } from "~/lib/observability/failure";

const PRIVACY_LINE = `Privacy, and how to delete your account: ${SITE_URL}/privacy`;

type Mail = { to: string; subject: string; text: string; headers?: Record<string, string> };

/** Which email this is, for the Sentry tags on a failed send. */
export type EmailKind = "otp" | "reply" | "new-post" | "new-comment";

/**
 * Sends `mail`, and reports a failed send to Sentry (tagged with the provider and the kind of email)
 * before rethrowing it unchanged. A sign-in code that never arrives is otherwise silent: the reader
 * just leaves.
 */
async function sendMail(mail: Mail, kind: EmailKind): Promise<void> {
  await captureAndRethrow(
    () => deliver(mail),
    { area: "email", email_provider: getGmail() ? "gmail" : "resend", email_kind: kind },
    (err, tags) => Sentry.captureException(err, { tags }),
  );
}

/**
 * Sends through Kartikay's Gmail when GMAIL_USER and GMAIL_APP_PASSWORD are set (free, about 500
 * emails a day, no domain needed), otherwise through Resend (RESEND_API_KEY + EMAIL_FROM, which needs
 * a verified domain). Throws when neither is configured or the send fails, so callers' logs show it.
 */
async function deliver(mail: Mail): Promise<void> {
  const gmail = getGmail();
  if (gmail) {
    await gmail.transport.sendMail({ from: gmail.from, ...mail });
    return;
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("No email sender: set GMAIL_USER and GMAIL_APP_PASSWORD, or RESEND_API_KEY.");
  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("EMAIL_FROM is not set.");
  resend ??= new Resend(key);
  // Resend reports API failures in the result instead of throwing.
  const { error } = await resend.emails.send({ from, ...mail });
  if (error) throw new Error(`Resend: ${error.message}`);
}

let resend: Resend | undefined;
let gmailCache: { transport: Transporter; from: string } | undefined;

function getGmail(): { transport: Transporter; from: string } | null {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) return null;
  gmailCache ??= {
    transport: nodemailer.createTransport({ service: "gmail", auth: { user, pass: pass.replace(/\s+/g, "") } }),
    // Gmail sends as the account itself; only the display name is ours to choose.
    from: `"Kartikay Shukla" <${user}>`,
  };
  return gmailCache;
}

/** Plain-text sign-in code email, in the site's own voice. */
export async function sendOtpEmail(email: string, otp: string): Promise<void> {
  await sendMail({
    to: email,
    subject: `${otp} is your code`,
    text: `${otp}\n\nThis code gets you signed in to comment. It expires in 10 minutes.\n\nDidn't request this? Ignore it — nothing happens without the code.\n\n${PRIVACY_LINE}`,
  }, "otp");
}

/** To the commenter, when Kartikay replies to their comment. */
export async function sendReplyNotificationEmail(
  email: string,
  { postTitle, postUrl, replyText }: { postTitle: string; postUrl: string; replyText: string },
): Promise<void> {
  await sendMail({
    to: email,
    subject: `Kartikay replied to your comment on "${postTitle}"`,
    text: `${replyText}\n\nSee it in context: ${postUrl}\n\n${PRIVACY_LINE}`,
  }, "reply");
}

/** To a subscriber, when Kartikay sends a new post. `unsubscribeUrl` is a one-click link from a
 * signed token (app/lib/subscribers.ts), so it works without signing in. */
export async function sendNewPostEmail(
  email: string,
  { postTitle, postUrl, unsubscribeUrl }: { postTitle: string; postUrl: string; unsubscribeUrl: string },
): Promise<void> {
  await sendMail({
    to: email,
    subject: `New post: ${postTitle}`,
    text: `${postTitle}\n\n${postUrl}\n\nUnsubscribe from these: ${unsubscribeUrl}\n\n${PRIVACY_LINE}`,
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` },
  }, "new-post");
}

/** To Kartikay (ADMIN_EMAIL), for every new reader comment. */
export async function sendNewCommentNoticeEmail(
  email: string,
  { postTitle, postUrl, handle, commentText }: { postTitle: string; postUrl: string; handle: string; commentText: string },
): Promise<void> {
  await sendMail({
    to: email,
    subject: `New comment on "${postTitle}" from ${handle}`,
    text: `${commentText}\n\nReply or delete: ${postUrl}`,
  }, "new-comment");
}
