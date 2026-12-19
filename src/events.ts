import { eventType, staticSchema } from "inngest";
import type { GreetingRequest } from "./core.js";

export const greetingRequested = eventType("greeting/requested", {
  schema: staticSchema<GreetingRequest>(),
});
export const greetingApproved = eventType("greeting/approved", {
  schema: staticSchema<{ greetingId: string; approvedBy: string }>(),
});
export const greetingCancelled = eventType("greeting/cancelled", {
  schema: staticSchema<{ greetingId: string; reason?: string }>(),
});
export const greetingEdited = eventType("greeting/edited", {
  schema: staticSchema<{ greetingId: string; message: string; villageName: string }>(),
});
export const deliveryRequested = eventType("greeting/delivery.requested", {
  schema: staticSchema<{ greetingId: string; villageId: string; to: string; text: string }>(),
});
export const greetingRead = eventType("greeting/read", {
  schema: staticSchema<{ greetingId: string; to: string }>(),
});
export const greetingReacted = eventType("greeting/reacted", {
  schema: staticSchema<{ greetingId: string; loved: boolean }>(),
});
export const renderRequested = eventType("greeting/render.requested", {
  schema: staticSchema<{ text: string; villageName: string }>(),
});
