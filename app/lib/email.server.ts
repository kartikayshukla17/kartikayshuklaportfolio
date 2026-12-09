import { Resend } from "resend";
import { SITE_URL } from "~/data/site";

const PRIVACY_LINE = `Privacy, and how to delete your account: ${SITE_URL}/privacy`;

let cached: Resend | undefined;

function getResend(): Resend {
  if (!cached) {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error("RESEND_API_KEY is not set.");
    cached = new Resend(key);
  }
  return cached;
}

function getFrom(): string {
  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("EMAIL_FROM is not set.");
  return from;
}

/** Plain-text sign-in code email, in the site's own voice. */
export async function sendOtpEmail(email: string, otp: string): Promise<void> {
  await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `${otp} is your code`,
    text: `${otp}\n\nThis code gets you signed in to comment. It expires in 10 minutes.\n\nDidn't request this? Ignore it — nothing happens without the code.\n\n${PRIVACY_LINE}`,
  });
}

/** To the commenter, when Kartikay replies to their comment. */
export async function sendReplyNotificationEmail(
  email: string,
  { postTitle, postUrl, replyText }: { postTitle: string; postUrl: string; replyText: string },
): Promise<void> {
  await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `Kartikay replied to your comment on "${postTitle}"`,
    text: `${replyText}\n\nSee it in context: ${postUrl}\n\n${PRIVACY_LINE}`,
  });
}

/** To a subscriber, when Kartikay sends a new post. `unsubscribeUrl` is a one-click link from a
 * signed token (app/lib/subscribers.ts), so it works without signing in. */
export async function sendNewPostEmail(
  email: string,
  { postTitle, postUrl, unsubscribeUrl }: { postTitle: string; postUrl: string; unsubscribeUrl: string },
): Promise<void> {
  await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `New post: ${postTitle}`,
    text: `${postTitle}\n\n${postUrl}\n\nUnsubscribe from these: ${unsubscribeUrl}\n\n${PRIVACY_LINE}`,
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` },
  });
}

/** To Kartikay (ADMIN_EMAIL), for every new reader comment. */
export async function sendNewCommentNoticeEmail(
  email: string,
  { postTitle, postUrl, handle, commentText }: { postTitle: string; postUrl: string; handle: string; commentText: string },
): Promise<void> {
  await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `New comment on "${postTitle}" from ${handle}`,
    text: `${commentText}\n\nReply or delete: ${postUrl}`,
  });
}
