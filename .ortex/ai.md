# AI across Ortex

Four assistants and six one-shot helpers. Details per feature (model, tools, files, guards) are in `ai.json`; this page is the shape and the rules.

## Names

| People see | Where | Name in code | Talks to |
|---|---|---|---|
| **Alisha** | Both websites (bizgift and ortexindustries.in) | Anu, `live-orty` | Visitors, by voice |
| **Orty** | Console and phone, the assistant button | Anu, `components/anu`, `features/anu` | Staff, by voice or text |
| **Orty** | Team chat, in every app | Anu, `anu_bot_tick` | Staff, in chat |
| **Sneha** (changeable per company) | Phone calls from the AI telecaller | `telecaller` | Leads and customers, by phone |

People only ever see the display name. Code, files, database objects and the lead source `"Voice assistant (Anu)"` keep **Anu**: RLS, `push-notify` and the console's Voice calls match on it, so it is never renamed.

## Shape

```
                       Gemini Live (voice)                 Gemini (text)        Vapi (phone)   Cloudflare AI
                        ^           ^                        ^                     ^               ^
     single-use token   |           |  single-use token      |                     |               |
  orty-live-token ------+           +------ anu-staff-token   |                     |               |
  (Turnstile, per-IP     |           |      (staff only,      |                     |               |
   and per-site limits)  |           |       per-user quota)  |                     |               |
                         |           |                        |                     |               |
  Websites: Alisha ------+     Console + phone: Orty     ai-writer, copywriters,  telecaller-     product-image-
  (lookup_product,             (11 tools: read from the   read-payment-screenshot  engine/dial/    studio
   capture_lead,               person's own RLS rows;     (one request, logged     webhook:
   find_past_work)             writes only on Confirm)    to ai_usage)             Sneha
        |                                                                             |
        v                                                                             v
  enquiries via save_voice_lead,                                           telecaller_calls, transcripts,
  recording in voice-recordings                                            outcome rolled up to the lead

  Team chat: Orty = rules in SQL (pg_cron anu-bot-tick every 5 min) + anuIntent/anuReply. No model.
```

## Rules every AI feature follows

1. **The model key never leaves the server.** Voice clients get a single-use, short-lived token from an edge function, locked to one model; text helpers run entirely in edge functions.
2. **The AI sees only what the person may see.** Staff Orty answers from rows the signed-in person already holds under RLS; website Alisha reads only public views.
3. **The page owns the rules, not the model.** Leads are validated by the page and the database; staff write tools only propose, and nothing is saved until the person taps Confirm.
4. **Every public entry point is limited.** Turnstile and per-IP/per-site limits on the website token, per-user quotas on staff tokens, `rate_limit_hit()` for public functions.
5. **Usage is logged.** Text helpers write `ai_usage`; voice calls that produce a lead keep the recording and the call record on the enquiry.
6. **One name per audience.** Visitors meet Alisha, staff meet Orty, phone contacts meet the telecaller's agent name. Do not introduce a new display name without the owner's decision.

## Adding an AI feature

Add it to `ai.json` (display name, code name, model, files, guards), follow the six rules, put the model choice in its own secret if it should differ from `GEMINI_MODEL`, and add it to `infra/deployables.json` if it is a new edge function.
