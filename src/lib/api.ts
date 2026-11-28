import { NextResponse } from "next/server";
import type { ZodError } from "zod";

export type ApiErrorPayload = {
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
};

export type ApiMeta = {
  cursor?: string | null;
  total?: number;
};

export type ApiSuccessBody<T> = {
  data: T;
  meta?: ApiMeta;
};

export type ApiErrorBody = {
  data: null;
  error: ApiErrorPayload;
};

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
} as const;

export function jsonOk<T>(
  data: T,
  options?: { status?: number; meta?: ApiMeta },
): NextResponse<ApiSuccessBody<T>> {
  const body: ApiSuccessBody<T> = options?.meta
    ? { data, meta: options.meta }
    : { data };

  return NextResponse.json(body, {
    status: options?.status ?? 200,
    headers: NO_STORE_HEADERS,
  });
}

export function jsonError(
  code: string,
  message: string,
  status: number,
  fieldErrors?: Record<string, string[]>,
): NextResponse<ApiErrorBody> {
  const errorPayload: ApiErrorPayload = fieldErrors
    ? { code, message, fieldErrors }
    : { code, message };

  return NextResponse.json(
    { data: null, error: errorPayload },
    {
      status,
      headers: NO_STORE_HEADERS,
    },
  );
}

export function zodFieldErrors(error: ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const key =
      issue.path.length > 0
        ? issue.path.map((segment) => String(segment)).join(".")
        : "_form";

    const existing = fieldErrors[key];
    if (existing) {
      existing.push(issue.message);
    } else {
      fieldErrors[key] = [issue.message];
    }
  }

  return fieldErrors;
}
