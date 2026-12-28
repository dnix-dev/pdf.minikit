/* The home-screen cat's daily routine. Change this file to reorder what the cat does or how long it does it.

   Each line is  [behaviour, seconds]  and the cat does the lines in order, then starts again from the top
   (the landing page's routine is shuffled in groups: see CAT_ROUTINE_GROUPS).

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
     - The landing page's routine is written in groups (CAT_ROUTINE_GROUPS) and comes in a random order and with random seconds: see below.

   The first line is what the cat does when the page has loaded and it has jumped in (after it lands it sits for a moment).
   Unknown names are ignored. If nothing valid is left, the routine below is used. */
/* The landing page's routine (the cat on the home screen), in random order so it never gets repetitive.

   The lines are split into GROUPS. Inside a group the lines always run in the order written here (a group is one little scene: the grooming that ends in sleep,
   the walk that ends at the edge, a visit to the other ledge and back). The groups themselves come in a new random order every round, and never the same group
   twice in a row, not even across two rounds.

   A line is  [behaviour]  or  [behaviour, seconds]  or  [behaviour, fewest, most]: with two numbers the cat stays a random time between them, chosen again every
   round. Keep the fewest above the minimum a behaviour needs (cleaning 16, yawn 5, sleep 13, see above).
   A group with  opens: true  may be the first thing the cat does after it has landed (the others only come later).
   A group with  travels: true  takes the cat along the ledge (a walk, a run, a hop). Two of them are never dealt one after the other: between them the cat does something where it stands,
   so it never runs one way and straight back (the workspace's cat is livelier and is not held to this).
   Inside a group, { chance: 0.8, lines: [...] } is a part the cat only does some of the time: here, 80% of the rounds. The lines inside it keep their order. */
export const CAT_ROUTINE_GROUPS = [
  { name: "nap", opens: true, lines: [["lie", 6, 12]] },
  { name: "scratch", opens: true, lines: [["sit", 3, 6], ["scratch", 2.2, 4], ["sit", 3, 6]] },
  { name: "stroll", travels: true, lines: [["walk"], ["edge"], ["walk"]] },
  { name: "sprint", travels: true, lines: [["run"], ["sit", 3, 6]] },
  { name: "stretch", opens: true, lines: [["stretch", 2.2, 3.6]] },
  { name: "bedtime", lines: [["cleaning", 16.5, 22], { chance: 0.8, lines: [["yawn", 5.6, 7], ["sleep", 25, 55]] }] },
  { name: "visit", travels: true, lines: [["hop"], ["run"], ["sit", 3, 6], ["hop"]] },
];

/* The groups in the order they are written, as one flat list (the order the cat uses if nothing is shuffled). */
export const CAT_ROUTINE = flatLines(CAT_ROUTINE_GROUPS);

/* Whether a group has the cat go to sleep (in a part that only happens some of the time too). */
const sleeps = (group) => group.lines.some((line) => (Array.isArray(line) ? line[0] === "sleep" : line.lines.some((l) => l[0] === "sleep")));

/* Every line of the groups, in the order written, with the parts that only happen some of the time counted in. */
export function flatLines(groups) {
  return groups.flatMap((g) => g.lines.flatMap((line) => (Array.isArray(line) ? [line] : line.lines)));
}

/* One round of a grouped routine: the groups in a random order, with a random number of seconds for every line that has a range.
   Returns { lines: [[behaviour, seconds], ...], last }, where `last` is the name of the group that ends the round.
   `avoid` is the group that ended the round before: it is never put first. `opening` limits the first group to those marked  opens: true  (the page has just loaded).
   `random` is Math.random, or anything else that gives numbers from 0 up to (not including) 1.
   `sleepLast` puts the groups in which the cat sleeps at the end of the round (the cat has just been woken: it does not go straight back to sleep, but it still gets to).
   `apart` never puts two groups that travel (travels: true) one after the other, not even across two rounds. */
export function shuffleRoutine(groups, avoid = null, opening = false, random = Math.random, sleepLast = false, apart = false) {
  const before = groups.find((g) => g.name === avoid);
  // one random order, with the sleeping scenes at the end when asked
  const deal = () => {
    let order = groups.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    /* after a wake-up the scenes that end in sleep are not left out, only held back to the end of the round */
    if (sleepLast) order = order.filter((g) => !sleeps(g)).concat(order.filter(sleeps));
    return order;
  };
  // it must not start with the group that has just ended (nor, when travelling groups are kept apart, follow a travelling one with one), and opens calmly when the page has just loaded
  const fits = (order) =>
    order[0].name !== avoid &&
    (!opening || order[0].opens) &&
    (!apart || !(before?.travels && order[0].travels)) &&
    (!apart || order.every((g, i) => i === 0 || !(g.travels && order[i - 1].travels)));
  let order = deal();
  for (let tries = 0; tries < 400 && !fits(order); tries++) order = deal();
  if (!fits(order)) {
    // no order does it (a routine with too few quiet scenes): the first group that is allowed to begin is put first
    let at = order.findIndex((g) => g.name !== avoid && (!opening || g.opens));
    if (at < 0) at = order.findIndex((g) => g.name !== avoid);
    if (at > 0) order.unshift(order.splice(at, 1)[0]);
  }
  const lines = [];
  const add = (line) => {
    const name = line[0], lo = +line[1], hi = line.length > 2 ? +line[2] : lo;
    lines.push(lo > 0 ? [name, hi > lo ? Math.round((lo + random() * (hi - lo)) * 10) / 10 : lo] : [name]);
  };
  order.forEach((g) => g.lines.forEach((line) => {
    if (Array.isArray(line)) add(line);
    else if (random() < line.chance) line.lines.forEach(add);   /* a part that is only done some of the time */
  }));
  return { lines, last: order[order.length - 1].name };
}

/* The workspace cat's routine (the cat beside the page actions once files are added): groups again, in a random order with random seconds, the same rules as above.
   This one is livelier: more walking, running and leaping between the sheet's ledge and the side panel's, and short rests; after the washing it sleeps too, but not for long.
   A "visit" is a hop to the other ledge and a hop back, so every one has two hops. */
export const CAT_WORK_ROUTINE_GROUPS = [
  { name: "sit", opens: true, lines: [["sit", 2, 4]] },
  { name: "scratch", opens: true, lines: [["scratch", 2.2, 4]] },
  { name: "stretch", opens: true, lines: [["stretch", 2.2, 3.6]] },
  { name: "stroll", travels: true, lines: [["walk"], ["edge"], ["walk"]] },
  { name: "sprint", travels: true, lines: [["run"], ["walk"]] },
  { name: "rest", lines: [["lie", 3.5, 7]] },
  { name: "visit", travels: true, lines: [["hop"], ["walk"], ["edge"], ["scratch", 2.2, 4], ["run"], ["hop"]] },
  { name: "wash", travels: true, lines: [["hop"], ["cleaning", 16.5, 22], { chance: 0.8, lines: [["yawn", 5.6, 7], ["sleep", 15, 35]] }, ["walk"], ["hop"]] },
];

/* The same groups as one flat list, in the order they are written. */
export const CAT_WORK_ROUTINE = flatLines(CAT_WORK_ROUTINE_GROUPS);

/* The phone workspace cat's routine: it has only the short gap in the row above the pages, so it stays on its own ledge. No running,
   no leaping to another box and no looking down over the edge; a short walk is as far as it goes. */
export const CAT_PHONE_ROUTINE_GROUPS = [
  { name: "sit", opens: true, lines: [["sit", 3, 6]] },
  { name: "scratch", opens: true, lines: [["scratch", 2.2, 4]] },
  { name: "stretch", opens: true, lines: [["stretch", 2.2, 3.6]] },
  { name: "stroll", travels: true, lines: [["walk"], ["sit", 2, 4]] },
  { name: "rest", lines: [["lie", 5, 10]] },
  { name: "wash", lines: [["cleaning", 16.5, 22], { chance: 0.8, lines: [["yawn", 5.6, 7], ["sleep", 15, 35]] }] },
];

export const CAT_PHONE_ROUTINE = flatLines(CAT_PHONE_ROUTINE_GROUPS);

/* How long, in seconds, the cat holds its look down over the edge of the ledge (after "edge" or the run button). */
export const CAT_LOOK_DOWN_SECONDS = 6;
