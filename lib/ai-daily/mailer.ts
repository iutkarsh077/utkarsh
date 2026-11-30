import nodemailer, { type Transporter } from "nodemailer";

/**
 * SMTP mail for AI Daily (works with a Gmail app password).
 *
 * Env:
 * - SMTP_USER   full Gmail address (required)
 * - SMTP_PASS   16-character Gmail app password (required)
 * - SMTP_HOST   default smtp.gmail.com
 * - SMTP_PORT   default 465 (SSL); 587 uses STARTTLS
 * - MAIL_FROM   default "Utkarsh's AI Daily <SMTP_USER>"
 */

export function isMailConfigured(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

const globalForMail = globalThis as typeof globalThis & { __aiDailyTransport?: Transporter };

function getTransport(): Transporter {
  if (!globalForMail.__aiDailyTransport) {
    const port = Number(process.env.SMTP_PORT || 465);
    globalForMail.__aiDailyTransport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      pool: true,
      maxConnections: 2,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return globalForMail.__aiDailyTransport;
}

function fromAddress(): string {
  return process.env.MAIL_FROM || `"Utkarsh's AI Daily" <${process.env.SMTP_USER}>`;
}

export interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Absolute URL for the List-Unsubscribe header. */
  unsubscribeUrl?: string;
}

export async function sendMail(mail: OutgoingMail): Promise<void> {
  if (!isMailConfigured()) throw new Error("SMTP_USER / SMTP_PASS are not configured");
  await getTransport().sendMail({
    from: fromAddress(),
    to: mail.to,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    headers: mail.unsubscribeUrl
      ? {
          "List-Unsubscribe": `<${mail.unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }
      : undefined,
  });
}
