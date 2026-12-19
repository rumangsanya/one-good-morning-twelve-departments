export type GreetingRequest = {
  greetingId: string;
  villageId: string;
  villageName: string;
  message: string;
  urgent?: boolean;
  deliverAt?: string; // ISO timestamp; omit for "as soon as approved"
  recipients?: string[]; // RT (neighbourhood) heads; defaults to 19 RTs
};

export const DEFAULT_RECIPIENTS = Array.from({ length: 19 }, (_, i) => `RT ${i + 1}`);

const BANNED = ["spam", "casino", "free money", "password", "seed phrase"];

export function moderate(message: string): { ok: boolean; reason?: string } {
  const text = message.trim();
  if (!text) return { ok: false, reason: "empty greeting" };
  if (text.length > 280) return { ok: false, reason: "greeting longer than 280 characters" };
  const lower = text.toLowerCase();
  const hit = BANNED.find((w) => lower.includes(w));
  if (hit) return { ok: false, reason: `contains banned phrase: ${hit}` };
  return { ok: true };
}

export function composeGreeting(variant: "classic" | "warm", req: GreetingRequest): string {
  const base = req.message.trim().replace(/\s+/g, " ");
  return variant === "classic"
    ? `Good morning, ${req.villageName}. ${base}`
    : `☀️ Morning, neighbours of ${req.villageName}! ${base} — have a kind day.`;
}

export function renderPosterSvg(text: string, villageName: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0b1020"/>
  <circle cx="980" cy="130" r="86" fill="#c6f24e"/>
  <text x="70" y="150" font-family="Arial, sans-serif" font-size="42" fill="#c6f24e" font-weight="700">ONE GOOD MORNING</text>
  <text x="70" y="205" font-family="Arial, sans-serif" font-size="30" fill="#ffffff">Twelve departments · ${esc(villageName)}</text>
  <foreignObject x="70" y="250" width="980" height="260">
    <div xmlns="http://www.w3.org/1999/xhtml" style="font-family:Arial,sans-serif;font-size:44px;line-height:1.25;color:#fff">${esc(text)}</div>
  </foreignObject>
  <text x="70" y="570" font-family="Arial, sans-serif" font-size="24" fill="#9fb3c8">Approved by a human · delivered to every RT · read receipts batched</text>
</svg>`;
}

export function fanOutDeliveries(req: GreetingRequest, text: string) {
  const recipients = [...new Set(req.recipients?.length ? req.recipients : DEFAULT_RECIPIENTS)];
  return recipients.map((to) => ({
    greetingId: req.greetingId,
    villageId: req.villageId,
    to,
    text,
  }));
}

export function scoreGreeting(text: string): { name: string; value: boolean; length: number } {
  return { name: "fits-on-one-poster", value: text.length <= 280, length: text.length };
}

/** Deterministic in-memory ledger so the demo is observable without a database. */
export const ledger: Array<{ at: string; kind: string; detail: string }> = [];
export function record(kind: string, detail: string) {
  const row = { at: new Date().toISOString(), kind, detail };
  ledger.push(row);
  return row;
}
