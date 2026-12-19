import { experiment, NonRetriableError } from "inngest";
import { createScorer } from "inngest/experimental";
import { z } from "zod";
import { inngest } from "./client.js";
import {
  composeGreeting,
  fanOutDeliveries,
  moderate,
  record,
  renderPosterSvg,
  scoreGreeting,
} from "./core.js";
import {
  deliveryRequested,
  greetingApproved,
  greetingCancelled,
  greetingEdited,
  greetingReacted,
  greetingRead,
  greetingRequested,
  renderRequested,
} from "./events.js";

/**
 * ONE GOOD MORNING, TWELVE DEPARTMENTS
 * The simple task: say good morning to one village.
 * The overengineering: every one of the 12 Days primitives guards that sentence.
 *
 *  1 Durable steps      step.run checkpoints (moderate/compose/save/deliver)
 *  2 Fail fast          NonRetriableError + onFailure notification
 *  3 Split the work     step.invoke -> renderPoster (own retries)
 *  4 Wait for a human   step.waitForEvent approval, 48h timeout
 *  5 Deliver on time    step.sleepUntil + cancelOn cancellation
 *  6 One village/lane   concurrency keys per villageId
 *  7 Rate limits        throttle on the poster renderer
 *  8 Wait for quiet     debounce on preview edits
 *  9 Send to everyone   step.sendEvent fan-out, one run per RT head
 * 10 Urgent first       priority expression for urgent announcements
 * 11 Batch the boring   batchEvents for read receipts
 * 12 Measure it         group.experiment + step.score + deferred reaction scorer
 */

// Day 12 (deferred half): learn later whether neighbours loved it.
export const reactionScorer = createScorer(
  inngest,
  { id: "score-greeting-reaction", schema: z.object({ greetingId: z.string() }) },
  async ({ step }) => {
    const reaction = await step.waitForEvent("wait-for-reaction", {
      event: greetingReacted,
      timeout: process.env.REACTION_TTL ?? "7d",
      match: "data.greetingId",
    });
    if (reaction === null) return null;
    return { name: "neighbours-loved-it", value: reaction.data.loved };
  },
);

// Days 3 + 7: rendering gets its own function, retries and throttle.
export const renderPoster = inngest.createFunction(
  {
    id: "render-greeting-poster",
    retries: 10,
    triggers: [renderRequested],
    throttle: { limit: 4, period: "10s" },
  },
  async ({ event, step }) =>
    step.run("render-poster", () => ({
      svg: renderPosterSvg(event.data.text, event.data.villageName),
    })),
);

// Day 8: typing in the editor must not bill a preview per keystroke.
export const regeneratePreview = inngest.createFunction(
  {
    id: "regenerate-greeting-preview",
    triggers: [greetingEdited],
    debounce: { key: "event.data.greetingId", period: "3s" },
  },
  async ({ event, step }) =>
    step.run("write-preview", () =>
      record("preview", `${event.data.greetingId}: ${event.data.message.slice(0, 80)}`),
    ),
);

// Day 9 (receiving half): each RT delivery is its own durable run.
export const deliverToRt = inngest.createFunction(
  { id: "deliver-greeting-to-rt", retries: 5, triggers: [deliveryRequested] },
  async ({ event, step }) =>
    step.run("deliver", () =>
      record("delivered", `${event.data.greetingId} -> ${event.data.to}`),
    ),
);

// Day 11: 19 read receipts become one boring database write.
export const recordReads = inngest.createFunction(
  {
    id: "record-greeting-reads",
    triggers: [greetingRead],
    batchEvents: { maxSize: 50, timeout: "5s" },
  },
  async ({ events, step }) =>
    step.run("insert-reads", () =>
      record("reads-batched", `${events.length} read receipts in one write`),
    ),
);

// Nightly cleanup (cron trigger, from Day 5's lesson).
export const cleanupDrafts = inngest.createFunction(
  { id: "cleanup-greeting-drafts", triggers: [{ cron: "TZ=Asia/Jakarta 0 3 * * *" }] },
  async ({ step }) => step.run("delete-stale-drafts", () => record("cleanup", "stale drafts swept")),
);

// The main Rube Goldberg machine: Days 1, 2, 4, 5, 6, 9, 10, 12 in one run.
export const sendGoodMorning = inngest.createFunction(
  {
    id: "send-one-good-morning",
    retries: 3,
    triggers: [greetingRequested],
    // Day 6: one busy village cannot starve every other village.
    concurrency: [{ limit: 5 }, { key: "event.data.villageId", limit: 2 }],
    // Day 10: an urgent announcement jumps up to 2 minutes ahead.
    priority: { run: "event.data.urgent == true ? 120 : 0" },
    // Day 5: a cancelled greeting must never send, even while sleeping.
    cancelOn: [{ event: greetingCancelled, match: "data.greetingId" }],
    // Day 2: tell the sender when it fails for good.
    onFailure: async ({ event, error, step }) => {
      const greetingId = (event.data as { event?: { data?: { greetingId?: string } } }).event?.data
        ?.greetingId;
      await step.run("notify-sender", () =>
        record("failed", `${greetingId ?? "unknown"}: ${error.message}`),
      );
    },
  },
  async ({ event, step, group, defer }) => {
    const req = event.data;

    // Day 2: moderation that can never pass must not retry for days.
    await step.run("moderate", () => {
      const verdict = moderate(req.message);
      if (!verdict.ok) throw new NonRetriableError(`Rejected: ${verdict.reason}`);
      return verdict;
    });

    // Day 12: classic vs warm tone, measured instead of argued about.
    const { result: text, variant, experimentRef } = await group.experiment("greeting-tone", {
      variants: {
        classic: () => step.run("write-classic", () => composeGreeting("classic", req)),
        warm: () => step.run("write-warm", () => composeGreeting("warm", req)),
      },
      select: experiment.weighted({ classic: 50, warm: 50 }),
    });

    // Day 3: invoke the throttled renderer and wait for the poster.
    const poster = await step.invoke("render-poster", {
      function: renderPoster,
      data: { text, villageName: req.villageName },
    });

    await step.run("save-draft", () => record("draft", `${req.greetingId} (${variant})`));

    // Day 4: a human village officer approves before anything is sent.
    const approval = await step.waitForEvent("wait-for-approval", {
      event: greetingApproved,
      match: "data.greetingId",
      timeout: process.env.APPROVAL_TTL ?? "48h",
    });
    if (approval === null) {
      await step.run("expire-draft", () => record("expired", req.greetingId));
      return { status: "expired", greetingId: req.greetingId };
    }

    // Day 5: sleep until the scheduled morning; cancelOn can still kill it.
    if (req.deliverAt && new Date(req.deliverAt).getTime() > Date.now()) {
      await step.sleepUntil("wait-for-morning", req.deliverAt);
    }

    // Day 12: score what we know now, defer what we learn later.
    const score = scoreGreeting(text);
    await step.score("score-length", { name: score.name, value: score.value });
    defer("score-reaction", {
      function: reactionScorer,
      data: { greetingId: req.greetingId },
      experiment: experimentRef,
    });

    // Day 9: fan out — one durable delivery run per RT head (19 by default).
    const deliveries = fanOutDeliveries(req, text).map((d) => deliveryRequested.create(d));
    await step.sendEvent("fan-out-to-rts", deliveries);

    return {
      status: "queued",
      greetingId: req.greetingId,
      variant,
      recipients: deliveries.length,
      posterBytes: poster.svg.length,
      text,
    };
  },
);

export const functions = [
  sendGoodMorning,
  renderPoster,
  regeneratePreview,
  deliverToRt,
  recordReads,
  cleanupDrafts,
  reactionScorer,
];
