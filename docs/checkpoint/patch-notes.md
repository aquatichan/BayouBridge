# BayouBridge · The caseworker’s copy

[Try the Reyes household](https://bayoubridge.vercel.app/case?sample=reyes) · [Starting point](https://github.com/aquatichan/BayouBridge/commit/40e85ffee91d130601075d83b9640217e90cc894) · [Product changes](https://github.com/aquatichan/BayouBridge/compare/40e85ffee91d130601075d83b9640217e90cc894...fb70a470b724d4931d2c04b402fd4f00ce6c21d3)

## At kickoff

We built a November storm recovery prototype for CSC Winter Sparkathon. A family could sort papers, check possible programs, explain conflicting facts and review drafts in English or Spanish. We stopped at the practice outbox. To pass a partial case to another shift, someone still had to copy the outstanding requests and dates by hand.

The Nov 24 merge already contained an encrypted Redis REST backend and a memory fallback. Earlier notes described a local encrypted file. We checked the actual store and documented the distinction. The app already supported voice dictation, camera uploads, sample households, letter generation and a deadline strip. We used those as the starting point.

## December 26 · From paperwork to a handoff

1. **Review a specific draft.** A stable task ID used to carry an approval onto a revised document. The server now compares the reviewed draft under the case lock and rejects a stale browser request. Each approval follows an individual preview. The practice outbox preserves earlier versions. The handoff filters them against the current case.
2. **Find the missing papers earlier.** Open Review before completing the plan. It groups documents by possible program and date, explains the deadline basis and lays out source quotes, low-confidence facts and unresolved discrepancies. Eight review sections draw from the same case record. Exact duplicate text prompts a human check. Only the agency can decide eligibility.
3. **Carry the result out of the browser.** Print a summary, download an offline HTML copy, scan the missing-paper list and dates, or import a calendar with a one-day reminder. The QR content stays visible for inspection. The SMS draft resets consent on every edit. The household selects the recipient in its messaging app.
4. **Check a place before using it.** Optional street suggestions and a map let the household check a pin. The lookup shows FEMA flood mapping, a congressional district and nearby Medicare hospitals. The first service directory rejected the request. We switched to a Medicare hospital directory and tested a public Houston location. Each provider can fail independently.
5. **Pick up where the last shift left off.** Search the current tab’s households, filter for gaps and see run, answer and approval times. The status line distinguishes encrypted Redis, volatile memory, missing key and connection failure. We tested separate server processes, then recovered the same reviewed packet on a second Vercel deployment.
6. **Keep the 3D office.** The first pass replaced the storm video and full-screen office with a checklist and a single case file. That hid the helpers and the way they followed the work. We restored the original video, scroll story, office, camera controls and resizable sidebar. Review now opens inside that sidebar. The directory lives in the menu.
7. **Check the details.** Practice appeals can recover a disaster number from the supplied evidence. Chicago local midnight now controls intake dates. Fictional cases keep their own simulation date.

## Verification

The release passed 90 tests, ESLint and a production Next.js build. In the Reyes sample, the six opening documents leave the appeal at 50% evidence readiness. The earlier electric bill and deed bring it to 100%. Those percentages measure paperwork in a fictional scenario.

## Scope and credits

Use fictional data only. The app drafts materials for discussion with a person. The agency decides and the practice outbox records approval locally. Duplicate screening is a prototype. Only the text on file and outstanding conflicts are checked. Voice depends on the browser. Image reading depends on Claude. SMS currently opens a manual draft. A pilot would require an agency partner, rule review, language review and a privacy review.

Aaron Qin built this update. Reyansh Maheshwari contributed to the November version on Nov 20 and agreed to reuse. The project uses QRCode.react for QR rendering. Optional lookups use Esri, OpenStreetMap, FEMA, the U.S. Census Bureau and the Medicare hospital directory.

**AI disclosure** — Codex helped inspect the baseline, design and implement the changes, debug the flows and produce tests, copy and demo materials. The three fictional examples run on rules. Configured uploads can use Anthropic Claude.
