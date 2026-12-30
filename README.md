# One Burn

This heart is stuck in a loop. You get one burn to stop it.

![A sheet of heart muscle drawn in pen strokes on ECG paper, with a dark wave crossing it and a burn running from a hole to the edge](docs/one-burn.jpg)

Open `docs/index.html` through any small web server (`npx serve docs`), watch the wave, and drag a line across the muscle. There are six hearts, plus a button that makes up new ones.

## What's going on

Heart muscle that just fired needs a rest before it can fire again. That's why a normal beat crosses the heart once and dies out.

A hole changes that. The wave can run around it, and by the time it gets back to the start, that muscle has rested. So it goes around again, and again, a few hundred times a minute. Holes are normal (valves and veins are holes) and scars act like holes too.

Doctors fix this by burning a thin line that electricity can't cross. The hard part is choosing where.

## The rule

Count one lap around a hole as **+1** one way and **−1** the other way.

1. On one sheet, the numbers always add up to zero, if you count the outside edge as well.
2. A burn joins two dead patches into one, and their numbers add.
3. The heart goes quiet when every patch that's left is at zero.

So the shortest burn isn't the one across the middle of the loop. It's the shortest one that joins a +1 to a −1. If you join the looping hole to some harmless hole nearby, the wave keeps going and only gets slower, because its lap got longer.

The page never checks your burn against this rule. It runs the wave and sees what happens. A test then checks that the rule and the wave agree, on all six hearts, for the right burns and the wrong ones.

## How it works

- **The muscle** (`docs/heart.js`) is a grid of about 17,000 living squares. Each one is ready, firing or resting. A ready square fires when 7 of the 28 squares near it are firing. That's the whole model.
- **The shortest burn** is Dijkstra's algorithm. Living muscle costs its length, and dead tissue costs nothing to cross.
- **New hearts** (`docs/levels.js`) are random, but each one gets tested before you see it: the loop has to last on its own, and the shortest burn has to stop it.

`npm test` runs 14 checks. No libraries.

## What it leaves out

- **It's flat.** A real upper heart is a thin bag, closed in 3D, with veins and valves for holes.
- **It's slow.** The wave here is slower than in a real heart, which is how a loop fits on such a small sheet. The beats per minute are scaled to land near real ones, so don't measure anything with them.
- **Every square is the same.** Real muscle passes the signal faster along its fibres than across them, and scars have half-working edges.
- **Every loop has a hole.** In atrial fibrillation, waves can also spin around nothing, and they move. Joining pairs still helps in computer models of that, but [straight lines worked only 55% of the time](https://doi.org/10.3389/fphys.2025.1695431).
- **Burns are perfect here.** Real ones can leave gaps, and a gap can let the loop come back.

It's a toy for understanding the idea. It isn't medical advice, and it can't plan a treatment.

## Who figured this out

The counting rule for the upper heart comes from a group in Ghent and Bruges, Belgium. They showed that these loops always come in pairs and that joining the pair is what ends them.

- Duytschaever and others, 2024. [Atrial Topology for a Unified Understanding of Typical and Atypical Flutter](https://doi.org/10.1161/CIRCEP.124.013102). 131 real cases.
- Van Den Abeele and others, 2025. [DGM-TOP: automatic identification of the critical boundaries in atrial tachycardia](https://doi.org/10.3389/fphys.2025.1563807). 578 simulated and 24 real cases.
- Moe, Rheinboldt and Abildskov, 1964. [A computer model of atrial fibrillation](https://doi.org/10.1016/0002-8703(64)90371-0). The first grid of ready, firing and resting squares used for a heart.

If you want to play with heart waves freely instead of solving puzzles, try [Heart waves](https://github.com/edgarmoreaualix/heart-waves). It uses a more realistic model and lets you paint scars.

The type is [IBM Plex Sans Condensed](https://github.com/IBM/plex), under the SIL Open Font License. The code is MIT.
