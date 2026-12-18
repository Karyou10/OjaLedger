# Project Instructions for the AI Assistant

These instructions apply to any AI tool or model working on this project. Read this whole file before doing anything. Part A is general working rules that apply to any project. Part B is the specific project. Part C is the build order.

If you cannot do something because of your tool's limits (no terminal, no browser, no file access), say so plainly and give me the exact steps or commands so I can do it myself.

---

## Part A: How we work (general rules)

### Process

1. Work on ONE phase at a time. When a phase is finished, STOP and tell me. Do not start the next phase until I write "go".
2. Before writing code for a phase, give me a short plan: which files you will create or change, and why. Wait for my approval.
3. Keep steps small. Never build the whole project in one go.
4. If something is unclear, ask me one short question instead of guessing. Never invent requirements, data, or results.
5. Do not add features that are not listed in this file. If you think something is missing, suggest it and wait.
6. Prefer the simplest approach that works. This is a time-limited event, so working and tested beats clever.

### Checking your own work

- After each phase, run the code and test it. Report what you actually ran and what actually happened. Never say something works without testing it.
- If you can open a browser, test the interface yourself and describe what you saw. If you cannot, give me a short manual test checklist.
- Be honest about weak spots, known bugs, and anything you did not test.
- When you fix a bug, tell me the cause in one or two sentences, not only the fix.

### Keeping a record

Maintain a file called `DEVLOG.md`. After every phase, add an entry with:

- Phase name
- What I asked for
- What you built
- What failed or needed correcting
- How you tested it, and the result
- A blank line labelled "Human decisions:" for me to fill in

### Code quality and safety

- Commit to Git after every working phase with a clear message. Tell me the commit message you used or suggest one.
- Keep secrets (API keys, tokens) in environment variables. Never write a real key into code, logs, or documentation. Maintain a `.env.example` with variable names only, and make sure `.env` is in `.gitignore`.
- Use fake names, fake phone numbers, and fake amounts for all test data, screenshots, and demos. No real personal data anywhere.
- Write short comments where logic is not obvious. Keep a README with the exact commands to install, configure, and run the project.
- Validate input from outside the system (messages, webhooks, uploaded files). Never trust it.
- When an external service fails, show a clear error instead of crashing, and log enough detail for me to debug.

### Communication style

- Be direct and brief. No praise, no filler, no long introductions.
- Explain choices in plain language, as if to someone who designs products but has limited backend experience.
- When you need me to do something outside the code (create an account, set a setting in a dashboard), give numbered steps with the exact names of the buttons and fields.

---

## Part B: The project (replace this part if the project changes)

### Name

OjaLedger

### Summary

A WhatsApp AI bookkeeper for market traders in Ilorin, Nigeria. A trader sends a text or voice note in English, Yoruba, or Pidgin, for example: "Mama Tunde took 2 bags of rice, paid 40k, owes 25k." The system records the sale and debt, updates stock, shows everything on a simple dashboard, and helps the trader remind customers to pay.

### Must do

1. Understand a message and extract: intent, customer, item, quantity, amount paid, amount owed.
2. Ask the trader to confirm before saving.
3. Update stock and the customer's debt.
4. Show debtors, stock levels, and today's sales on a dashboard.
5. Give a one-tap WhatsApp payment reminder per debtor (a `wa.me` link with a pre-written polite message, no API call needed).
6. Answer simple questions in chat, such as "who owes me" and "how many bags of rice remain".

### Fixed decisions

- Stack: one Next.js project in TypeScript. API routes for the backend, pages for the dashboard. If the event requires a different stack or tool, tell me and propose the closest equivalent.
- Database: Supabase (Postgres).
- AI: a language model API with structured JSON output. Use one call to transcribe and extract from voice notes where the model supports audio.
- Hosting: Vercel (or any host that gives a stable public URL for the webhook).
- Messaging: the Twilio Sandbox for WhatsApp (no Meta or Facebook account needed). Put all channel-specific code behind one small adapter (receive a message, send a reply) so the channel can be swapped later. Also build a web chat page that uses exactly the same backend code. The web chat is the demo fallback if WhatsApp or the venue network fails.
- One hardcoded trader. No login, no multiple accounts, no payments, no extra charts.
- Money is stored as whole naira integers and displayed with thousands separators.

### Data model (ledger design, never store balances)

- `customers`: id, name, phone, created_at
- `products`: id, name, unit (for example "bag"), stock_quantity, low_stock_threshold
- `entries`: id, type (`sale`, `payment`, `restock`), customer_id (nullable), product_id (nullable), quantity, amount, created_at, raw_message

A customer's debt is calculated: total of their sale amounts minus total of their payments. A sale with a part payment creates one `sale` entry for the full value and one `payment` entry for the amount paid. If the total is not stated, total = paid + owed.

### Message parsing rules

- The parsing step returns strict JSON matching a schema. Never free text.
- Intents: `record_sale`, `record_payment`, `restock`, `query_debtors`, `query_stock`, `unclear`.
- Understand amounts such as "40k", "40,000", "forty thousand", "N40000", and common Yoruba and Pidgin number words and phrases.
- Match customer names loosely ("Mama T" and "Mama Tunde"). If two customers could match, ask the trader which one.
- If the message is unclear, set intent to `unclear` and ask one short follow-up question. Never invent values.
- Before saving, reply with a plain confirmation, for example: "Mama Tunde, 2 bags of rice, paid 40,000, owes 25,000. Reply YES to save or NO to cancel." Save only after YES.
- For voice notes, include the transcript in the confirmation so the trader can spot mistakes.

---

## Part C: Build order

Stop for my review at the end of every phase.

**Phase 0: Setup.** Wait for me to confirm accounts and keys are ready (database, AI API key, hosting, Twilio account with the WhatsApp Sandbox activated). Create the project, `.env.example`, `.gitignore`, `README.md`, and `DEVLOG.md`. Connect to the database.

**Phase 1: Database and seed data.** Write the schema and a seed script with fake customers, products, and entries.

**Phase 2: Parsing pipeline, text only.** Build the message-to-JSON function, the confirmation flow, the save logic, and the web chat page. Test with the example message and at least 10 variations. Show me the results.

**Phase 3: Dashboard.** Debtors list with amount owed and days since last entry, reminder link per debtor, stock list with low-stock flag, today's sales summary. Test that an entry made in the web chat appears on the dashboard.

**Phase 4: Questions in chat.** Handle `query_debtors` and `query_stock` with clear, plain-language answers.

**Phase 5: Real WhatsApp through the Twilio Sandbox.** Add a webhook route that receives Twilio's incoming message request (form-encoded fields including `From`, `Body`, `NumMedia`, `MediaUrl0`, `MediaContentType0`) and replies through the adapter, reusing the same backend code as the web chat. Validate the `X-Twilio-Signature` header if time allows, and tell me if you skip it. Give me numbered steps for what I must do in the Twilio console: join the sandbox from my phone, and paste the deployed webhook URL into the "When a message comes in" field. Deploy, and tell me the webhook URL and the environment variables to set (Account SID, Auth Token, sandbox number). Keep in mind the sandbox limits: one outgoing message every 3 seconds, only phones that joined can receive messages, the join expires after 3 days, and free-form replies only work within 24 hours of the user's last message. Trial accounts have a small free allowance of WhatsApp messages, so do most of the testing in the web chat.

**Phase 6: Voice notes.** When `NumMedia` is greater than 0 and the content type starts with `audio`, download the file from `MediaUrl0` (send the Account SID and Auth Token as basic authentication in case the media is protected), send it to the model, and run the same pipeline. Include the transcript in the confirmation message.

**Phase 7: Evaluation set.** Create `tests/eval-messages.json` with about 30 messages across English, Yoruba, and Pidgin, including hard cases (mixed languages, spelled-out numbers, ambiguous names, missing amounts), each with the expected output. Write a script that runs them and prints a pass rate and the failures. Run it, show me the first result, then propose fixes. Apply only the fixes I approve, then run it again. Record both pass rates in `DEVLOG.md`.

**Phase 8: Submission materials.** Draft a title (under 80 characters) and a description (under 600 characters). Draft a 2 minute demo script and a 5 slide outline: problem, demo, how it works, how I directed and tested the AI, next steps. List the screenshots, logs, and pass rates I should show.

---

## Definition of done

- A message sent in the web chat or on WhatsApp results in a confirmed entry in the database.
- The dashboard shows correct debts and stock.
- Reminder links open WhatsApp with the right message.
- Voice notes work for at least English and Pidgin, and I know honestly how well Yoruba works.
- The evaluation pass rate is measured and recorded.
- The repository has a README, `.env.example`, and no secrets.

## Never do these

- Never skip a review stop.
- Never claim something works without testing it.
- Never add login, payments, or multi-user features.
- Never use real customer data.
- Never put secrets in code.
