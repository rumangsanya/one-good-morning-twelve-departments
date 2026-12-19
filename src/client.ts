import { Inngest } from "inngest";
import { scoreMiddleware } from "inngest/experimental";

export const inngest = new Inngest({
  id: "one-good-morning",
  middleware: [scoreMiddleware()],
  // Key-free preview/local runs use the Inngest Dev Server; setting
  // INNGEST_SIGNING_KEY (Inngest Cloud) flips the same code to cloud mode.
  isDev: !process.env.INNGEST_SIGNING_KEY,
});
