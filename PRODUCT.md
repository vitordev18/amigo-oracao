# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Ministry leaders who set up an Amigo Oração event now and then, mostly on a phone. They are not technical and want to be walked through the task.

## Product Purpose

Run the Amigo Oração draw (same format as Secret Santa, but each person prays in secret for the one drawn) and e-mail every participant individually and confidentially. Success: the list is right, the draw is sealed, every e-mail arrives, nobody learns the pairs.

## Positioning

The pairs are never shown to anyone, the organizer included. The draw is verified and fingerprinted before any e-mail leaves, and an interrupted send resumes without duplicates or a new draw.

## Operating Context

Five steps: participants, message and test, draw, send, report. The participant only ever sees the e-mail.

## Capabilities and Constraints

- Angular app (Portuguese UI), Vercel functions, Supabase.
- Sending real e-mail is irreversible; the draw cannot be redone after the first send.
- CSV import with columns nome, email, excluir.

## Brand Commitments

- Name: Amigo Oração.
- Logo: `assets/logo.png` (red and orange heart with a cross and a figure). Keep it. The panel palette is otherwise free; the e-mail stays as it is.
- Must not feel like a game or a party (no confetti, mascots, prize-draw mood).
- Decoration or animation must never slow the task down.

## Evidence on Hand

The logo and the e-mail template (`src/template.js`). No testimonials or usage numbers; do not invent any.

## Product Principles

- Secrecy is visible: the interface says what it will never show.
- One obvious next action at every step.
- Irreversible actions state their consequences before they happen.
