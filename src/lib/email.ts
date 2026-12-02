import { Resend } from "resend";

export type EmailDeliveryMode = "resend" | "console" | "unconfigured" | "error";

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

export type TestEmailObserver = (params: SendNeutralEmailParams) => void;

let testEmailObserver: TestEmailObserver | null = null;

export function setTestEmailObserver(observer: TestEmailObserver | null): void {
  if (process.env.NODE_ENV === "test") {
    testEmailObserver = observer;
  }
}

function redactAuthLinksForConsole(text: string): string {
  if (/https?:\/\/|token=/i.test(text)) {
    return "[redacted auth link]";
  }
  return text;
}

export async function sendNeutralEmail(
  params: SendNeutralEmailParams,
): Promise<SendNeutralEmailResult> {
  const nodeEnv = process.env.NODE_ENV;

  if (nodeEnv === "test" && testEmailObserver) {
    testEmailObserver(params);
  }

  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const from = process.env.RESEND_FROM_EMAIL?.trim() ?? "";
  const isProduction = nodeEnv === "production";
  // Automated tests never contact the email provider, even when credentials
  // are present in the local environment.
  const transportConfigured =
    apiKey.length > 0 && from.length > 0 && nodeEnv !== "test";

  if (transportConfigured) {
    try {
      const resend = new Resend(apiKey);
      const result = await resend.emails.send({
        from,
        to: params.to,
        subject: params.subject,
        text: params.text,
      });

      if (result.error) {
        console.error(
          `[MomHaven Email Error] Provider rejected message: ${result.error.name}`,
        );
        return { delivered: false, mode: "error" };
      }

      return { delivered: true, mode: "resend" };
    } catch {
      console.error("[MomHaven Email Error] Unexpected transport failure.");
      return { delivered: false, mode: "error" };
    }
  }

  if (isProduction) {
    console.error(
      "[MomHaven Email Error] Email transport is unconfigured in production.",
    );
    return { delivered: false, mode: "unconfigured" };
  }

  console.info(
    `[MomHaven Dev Email] To: ${params.to} | Subject: ${params.subject} | Body: ${redactAuthLinksForConsole(params.text)}`,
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
