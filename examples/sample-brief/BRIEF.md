# Sample brief: a 75-second explainer

A brief to try the skill on. The company and product are made up.

## The ask (as the director would say it)

> Make a 75-second explainer for Acme Robotics. They make Pick, a robot arm that packs online orders in small warehouses. The people watching run a warehouse of 5 to 20 staff and think robots are only for Amazon-sized companies. I want them to finish the film thinking "that would fit on my floor, and it pays for itself". Paper look, our blue as the only accent, a calm narrator, a beat that moves. End on "Book a floor visit".

## What you give the skill

| Field | Value |
|---|---|
| Film type | Explainer, ending in one ask |
| Length | About 75 s (length follows content) |
| Viewer | Owner or manager of a small warehouse (5 to 20 staff) |
| What "yes" means | The viewer books a floor visit |
| Look | Paper (`reference/vox/look.md`), accent `#1F5BFF` |
| Narrator | Gemini Iapetus, tempo 1.2 |
| Music | Calm cinematic hip-hop, about 96 BPM, fewer drums |
| Call to action (spoken) | "Book a floor visit, and we will measure your floor for free." |

## Sources (all fictional, for the sample)

| Fact | Value | Source |
|---|---|---|
| Footprint | 1.2 m x 1.2 m, fits beside a packing bench | Acme spec sheet |
| Speed | 600 orders a shift | Acme spec sheet |
| Setup | 2 days, no new racking | Acme spec sheet |
| Price | $2,400 a month, cancel with 30 days' notice | Acme price list |
| Typical saving | 1 packer's shifts moved to receiving | Acme pilot, 3 sites, method on the spec sheet |

## Canonical table (write it before the script)

| Item | Value |
|---|---|
| Product name | Pick |
| Orders per shift | 600 |
| Setup time | 2 days |
| Price | $2,400 a month |
| Notice | 30 days |
| Ask | Book a floor visit |

## Storyboard shape (the director approves this as text first)

| # | Section | Said (joined sentences) | Seen | Heard |
|---|---|---|---|---|
| A1 | Hook | You run a small warehouse, and every peak week the packing bench is where the orders pile up, | A paper warehouse floor from above; order slips land in 12 fps steps and stack on the bench | Beat in; a paper drop on each slip |
| A2 | Problem | but robots look like something only the giants can buy, | A huge paper robot cut-out casts a shadow over the small floor; label "only for giants?" | Low hit on "giants" |
| A3 | Reveal | so we built Pick, an arm that fits beside the bench you already have, | Torn-paper wipe; Pick slides in beside the bench; a pen ring around its 1.2 m footprint | Wipe sound; pen scratch on the ring |
| B1 | How | it packs 600 orders a shift, it sets up in 2 days, and it needs no new racking, | Three hard cuts on the three clauses: counter card "600", calendar "2 days", rack with a pen cross | Tick on each clause |
| B2 | Turn | because the packer it frees moves to receiving, where you were short anyway, | A paper figure walks from the bench to the dock; label "moved, not cut" | Music turns on "because" |
| C1 | Price | and it costs $2,400 a month, with 30 days' notice to stop, | The price card lands on its word (no count-up); fine print "cancel with 30 days' notice" | Soft hit |
| C2 | Ask | so book a floor visit, and we will measure your floor for free. | The floor plan with a tape measure; button "Book a floor visit" | Final hit on "free" |

The first 30 seconds (A1 to A3) are section A. Build them, render at 60 fps, and stop for the director's notes before B and C.

## Try it

```text
Use the stopframe skill. Here is my brief: examples/sample-brief/BRIEF.md.
Start with the script and the storyboard as text, and show me before you voice anything.
```
