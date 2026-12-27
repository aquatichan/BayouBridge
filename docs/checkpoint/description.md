# BayouBridge

Ana Reyes brings six papers to a city help desk. One has a date she cannot afford to overlook. The letter says she needs to prove she lived in the house, but a photo of a damaged roof tells the caseworker very little about who lived there. In this fictional case, a utility bill from before the storm connects the family to the address.

[Open Ana’s fictional case](https://bayoubridge.vercel.app/case?sample=reyes) and select the six documents. Use the drop target, then open Review. Expand the intake section to compare a quote with its source. The Programs tab explains possible matches and links to the program sources. Our example includes synthetic letters, a fictional storm and a made-up disaster number. A person at the agency makes the decision.

## How it works

A document gets an ID at intake. A rules reader or a configured model extracts a list of facts and source quotes. The pipeline checks the fields, identifies conflicts and links supporting documents to program requirements. The review screen shows where facts came from and which checks still need a person. A confidence score on an extracted fact describes that extraction. Document readiness counts the evidence categories satisfied in the example. Neither predicts the agency decision.

In the fictional Reyes scenario, the initial FEMA appeal has two of four categories covered. Add the pre-storm electric bill and the deed to complete the list. Open the appeal draft under Next steps. Review its attachments, signature fields and citations. A stale draft gets a conflict response if someone changed the packet during review. Approval records a timestamp and a copy in the practice outbox.

The same browser tab can reload the household, plan, approval and outbox. Production uses the existing shared Redis service. The update adds an encrypted probe, an explicit warning for volatile storage and repeatable restart checks. A printable sheet gives a caseworker unresolved steps, dates, missing papers, evidence and reviewed drafts. A QR code carries a shorter checklist for someone who cannot access the case. The full offline copy opens as a standalone HTML document.

## What changed this week

The original version could already read papers and draft letters. We brought that work to a city help desk, made partial plans printable, added source and uncertainty review, tied approval to the exact packet, checked persistence across deployments and connected map lookups. [Read the patch notes](patch-notes.md) or [compare the work with kickoff](https://github.com/aquatichan/BayouBridge/compare/40e85ffee91d130601075d83b9640217e90cc894...fb70a470b724d4931d2c04b402fd4f00ce6c21d3).

Aaron Qin · Checkpoint implementation. Reyansh Maheshwari · November co-author.

Codex assisted with engineering, tests, QA and demo production. Claude supports optional photo and PDF reading. The fictional households run without a model key.

## Prototype boundaries

The examples use a fixed date. Local maps and federal datasets can be incomplete. The city desk needs a human to confirm evidence and deadlines. The duplicate check flags matching text for inspection. Messages open as drafts. Practice approvals stay in the outbox. Offline files remain on the device until removed. Use fictional data throughout.
