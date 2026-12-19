# One Good Morning, Twelve Departments

**The simple task:** say good morning to one village.
**The Rube Goldberg machine:** twelve durable-workflow departments must approve,
render, schedule, fan out and score that one sentence before a single neighbour
hears it.

Built for **Inngest × CodeTV — 12 Days of [weird] Workflows** (build-a-thon,
submit by 23 December 2026). The workflow is modelled on a real place:
Wates Village, Ponorogo, Indonesia, where one announcement really does travel
through 19 RT (neighbourhood) heads — and where a wrong or duplicated message
means 19 confused group chats before breakfast.

## The twelve departments

| Day | Primitive | Where it guards the greeting |
| --- | --- | --- |
| 1 | Durable steps | `step.run` checkpoints for moderate / compose / save / deliver — a flaky renderer never re-bills the writing |
| 2 | Fail fast | `NonRetriableError` on banned/empty greetings + `onFailure` notifies the sender |
| 3 | Split the work | `step.invoke` → poster renderer with its own retry policy (10) |
| 4 | Wait for a human | `step.waitForEvent` — a village officer approves within 48h or the draft expires |
| 5 | Deliver on time | `step.sleepUntil` the scheduled morning + `cancelOn` a cancellation event |
| 6 | One village, one lane | `concurrency` keys per `villageId` (2) under a global cap (5) |
| 7 | Respect rate limits | `throttle` 4 renders / 10s on the poster function |
| 8 | Wait for quiet | `debounce` 3s per greeting on editor previews |
| 9 | Send to everyone | `step.sendEvent` fan-out — one durable run per RT head (19 default) |
| 10 | Urgent first | `priority` expression — urgent announcements jump 120s ahead |
| 11 | Batch the boring | `batchEvents` — 19 read receipts become one write |
| 12 | Measure what works | `group.experiment` classic vs warm tone + `step.score` + deferred reaction scorer |

All twelve live in one connected system in [`src/functions.ts`](src/functions.ts);
the main run (`send-one-good-morning`) chains Days 1, 2, 4, 5, 6, 9, 10 and 12,
invoking Day 3/7 and deferring Day 12's scorer, while Days 8 and 11 handle the
editor and the read receipts around it.

## Run it

```sh
npm install
npm test          # unit tests + twelve-primitives audit
npm run typecheck
npm run audit     # prints PASS/FAIL per primitive
npm start         # http://localhost:3000  (demo page + /api/inngest)
```

The landing page has a **Run the morning** button that simulates the same
decisions locally (no keys needed) so you can see moderation, the experiment
variant, the poster size, the 19-recipient fan-out and the score.

For the real durable run, point the Inngest Dev Server at the app:

```sh
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
```

then send `greeting/requested`:

```json
{
  "greetingId": "wates-2026-12-24",
  "villageId": "wates",
  "villageName": "Wates Village",
  "message": "The village office opens at 08:00. Please bring your family card for data verification.",
  "deliverAt": "2026-12-24T05:30:00+07:00"
}
```

and approve it with `greeting/approved` (`{ "greetingId": "wates-2026-12-24", "approvedBy": "village-officer" }`),
or kill the sleeping run with `greeting/cancelled`. Reactions
(`greeting/reacted`) feed the deferred scorer; reads (`greeting/read`) are batched.

## Why this is not just a demo

Every primitive is load-bearing, not decorative: remove `cancelOn` and a
cancelled announcement still sends at dawn; remove fan-out and one bad RT number
resends the greeting to the other 18; remove debounce and the editor bills a
preview per keystroke; remove the experiment/scorer and the village argues about
tone forever instead of measuring it. The joke is the org chart. The reliability
is real.

## Layout

- `src/functions.ts` — the twelve departments (all Inngest functions)
- `src/core.ts` — pure logic: moderation, variants, poster SVG, fan-out, scoring
- `src/events.ts` — typed events
- `src/server.ts` — Express app, demo page, `/api/inngest`, `/demo/run`, `/health`
- `test/core.test.ts` — tests, including a source audit that all 12 primitives exist
- `scripts/audit-primitives.mjs` — the same audit as a CLI

No API keys, no paid services, no database: the ledger is in-memory so the whole
machine is observable in one sitting.
