import { Resend } from "resend";

export type EmailDeliveryMode = "resend" | "console" | "blocked_allowlist";

export interface SendNeutralEmailParams {
  to: string;
  subject: string;
  text: string;
}

export interface SendNeutralEmailResult {
  delivered: boolean;
  mode: EmailDeliveryMode;
}

export interface NeutralEmailContent {
  subject: string;
  text: string;
}

function parseAllowlist(rawValue: string | undefined): Set<string> {
  if (!rawValue) {
    return new Set<string>();
  }

  return new Set(
    rawValue
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.length > 0),
  );
}

export async function sendNeutralEmail(
  params: SendNeutralEmailParams,
): Promise<SendNeutralEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const from = process.env.RESEND_FROM_EMAIL?.trim() ?? "";
  const isSyntheticMode = process.env.SYNTHETIC_MODE === "true";

  if (apiKey.length > 0 && from.length > 0) {
    if (isSyntheticMode) {
      const allowlist = parseAllowlist(process.env.DEMO_EMAIL_ALLOWLIST);
      if (!allowlist.has(params.to.trim().toLowerCase())) {
        console.info(
          `[MomHaven Synthetic Email Blocked] Recipient is not in DEMO_EMAIL_ALLOWLIST: ${params.to}`,
        );
        return { delivered: false, mode: "blocked_allowlist" };
      }
    }

    const resend = new Resend(apiKey);
    const result = await resend.emails.send({
      from,
      to: params.to,
      subject: params.subject,
      text: params.text,
    });

    if (result.error) {
      throw new Error(`Email delivery failed: ${result.error.message}`);
    }

    return { delivered: true, mode: "resend" };
  }

  console.info(
    `[MomHaven Dev Email] To: ${params.to} | Subject: ${params.subject} | Body: ${params.text}`,
  );
  return { delivered: true, mode: "console" };
}

export function buildVerificationEmail(verifyUrl: string): NeutralEmailContent {
  return {
    subject: "Confirm your email",
    text: `Confirm your MomHaven email address using this link: ${verifyUrl}`,
  };
}

export function buildPasswordResetEmail(resetUrl: string): NeutralEmailContent {
  return {
    subject: "Reset your password",
    text: `Use this link to reset your MomHaven password: ${resetUrl} If you did not ask for this, you can ignore this email.`,
  };
}
