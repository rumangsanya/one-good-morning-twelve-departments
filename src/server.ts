import express from "express";
import { serve } from "inngest/express";
import { inngest } from "./client.js";
import { composeGreeting, fanOutDeliveries, ledger, moderate, record, renderPosterSvg, scoreGreeting } from "./core.js";
import { functions } from "./functions.js";

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use("/api/inngest", serve({ client: inngest, functions }));

const DEPARTMENTS = [
  ["1", "Durable steps", "step.run checkpoints"],
  ["2", "Fail fast", "NonRetriableError + onFailure"],
  ["3", "Split the work", "step.invoke renderer"],
  ["4", "Wait for a human", "step.waitForEvent approval"],
  ["5", "Deliver on time", "sleepUntil + cancelOn"],
  ["6", "One village, one lane", "concurrency keys"],
  ["7", "Respect rate limits", "throttle renderer"],
  ["8", "Wait for quiet", "debounce edits"],
  ["9", "Send to everyone", "fan-out to 19 RT heads"],
  ["10", "Urgent first", "priority expression"],
  ["11", "Batch the boring", "batchEvents read receipts"],
  ["12", "Measure what works", "experiment + scores"],
];

app.get("/", (_req, res) => {
  const cards = DEPARTMENTS.map(
    ([n, title, how]) =>
      `<div class="card"><b>${n}</b><h3>${title}</h3><p>${how}</p></div>`,
  ).join("");
  res.type("html").send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>One Good Morning, Twelve Departments</title>
<style>body{margin:0;font-family:Arial,sans-serif;background:#0b1020;color:#fff}main{max-width:1080px;margin:auto;padding:48px 20px}
h1{font-size:clamp(38px,7vw,76px);line-height:.95;margin:0}.lime{color:#c6f24e}p.lead{font-size:21px;color:#c9d6e8;max-width:760px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;margin:32px 0}.card{background:#141b33;border:1px solid #26335c;border-radius:18px;padding:18px}
.card b{color:#c6f24e;font-size:28px}.card h3{margin:8px 0}.card p{color:#aebdd2;margin:0}
button{background:#c6f24e;border:0;border-radius:999px;padding:16px 24px;font-size:18px;font-weight:700;cursor:pointer}
pre{background:#050814;border:1px solid #26335c;border-radius:18px;padding:20px;overflow:auto;white-space:pre-wrap}</style></head>
<body><main><p class="lime"><b>INNGEST 12 DAYS OF [WEIRD] WORKFLOWS</b></p>
<h1>One good morning.<br><span class="lime">Twelve departments.</span></h1>
<p class="lead">Saying good morning to one Indonesian village should take one message. Ours is moderated, A/B-tested, rendered, human-approved, scheduled, cancellable, lane-limited, throttled, debounced, fanned out to 19 neighbourhood heads, prioritised, batched and scored.</p>
<div class="grid">${cards}</div>
<button id="run">Run the morning (local simulation)</button>
<pre id="out">Press the button. The real durable version runs through Inngest at /api/inngest.</pre>
<script>document.getElementById('run').onclick=async()=>{const r=await fetch('/demo/run',{method:'POST'});document.getElementById('out').textContent=JSON.stringify(await r.json(),null,2)}</script>
</main></body></html>`);
});

// Local, key-free simulation of the same decisions the durable workflow makes,
// so judges can click something before wiring Inngest Cloud / Dev Server.
app.post("/demo/run", (_req, res) => {
  const req = {
    greetingId: `demo-${Date.now()}`,
    villageId: "wates",
    villageName: "Wates Village",
    message: "The village office opens at 08:00. Please bring your family card for data verification.",
  };
  const verdict = moderate(req.message);
  const text = composeGreeting("warm", req);
  const deliveries = fanOutDeliveries(req, text);
  record("demo", `${req.greetingId} simulated`);
  res.json({
    task: "Say good morning to one village",
    moderation: verdict,
    variant: "warm (experiment also runs classic)",
    text,
    posterSvgBytes: renderPosterSvg(text, req.villageName).length,
    humanApproval: "required before send (waitForEvent, 48h)",
    scheduled: "sleepUntil deliverAt, cancellable via greeting/cancelled",
    fanOutRecipients: deliveries.length,
    recipients: deliveries.map((d) => d.to),
    score: scoreGreeting(text),
    ledgerTail: ledger.slice(-5),
  });
});

app.get("/health", (_req, res) => res.json({ ok: true, functions: functions.length }));

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`One Good Morning listening on http://localhost:${port}`));
