import { handleResendWebhook } from "@/server/notifications/resend-webhook";

export const runtime = "nodejs";

export const POST = (request: Request) => handleResendWebhook(request);
