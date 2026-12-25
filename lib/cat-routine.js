/* The home-screen cat's daily routine. Change this file to reorder what the cat does or how long it does it.

   Each line is  [behaviour, seconds]  and the cat does the lines in order, then starts again from the top.

   Behaviours:
     "lie"      lies down                      "sit"      sits and wags its tail
     "scratch"  scratches its head             "stretch"  stretches
     "crouch"   crouches low, as if stalking, the rump wiggling
     "creep"    creeps forward in a low crouch, until it gets where it is going
     "cleaning" licks a hind paw, its tummy and a front leg
     "yawn"     yawns                          "sleep"    curls up and sleeps (the "z"s float up)
     "walk"     walks along the ledge          "run"      stretches its legs and runs along the ledge
     "edge"     walks to the nearer end of the ledge and looks down over it
     "hop"      walks to the end of the ledge next to the other one and leaps across to it (skipped when the page has no other ledge in reach)

   Seconds:
     - Used by lie, sit, scratch, stretch, cleaning, yawn and sleep: how long the cat stays in it.
     - Ignored by walk, run and edge: they last until the cat gets where it is going. Leave it out: ["walk"].
     - Some behaviours have a sequence of their own that needs about this long, and are cut short below it:
       cleaning about 16, yawn about 5, sleep about 13 (it is fully asleep after that).
     - The same behaviour can appear more than once, each time with its own seconds.

   The first line is what the cat does when the page has loaded and it has jumped in (after it lands it sits for a moment).
   Unknown names are ignored. If nothing valid is left, the routine below is used. */
export const CAT_ROUTINE = [
  ["lie", 8],
  ["sit", 4],
  ["scratch", 2.6],
  ["sit", 4],
  ["walk"],
  ["edge"],
  ["walk"],
  ["lie", 8],
  ["hop"],
  ["run"],
  ["sit", 4],
  ["creep"],
  ["stretch", 2.4],
  ["cleaning", 16.5],
  ["yawn", 5.6],
  ["sleep", 40],
  ["hop"],
];

/* How long, in seconds, the cat holds its look down over the edge of the ledge (after "edge" or the run button). */
export const CAT_LOOK_DOWN_SECONDS = 6;
