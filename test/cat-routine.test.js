import test from "node:test";
import assert from "node:assert/strict";
import { CAT_ROUTINE_GROUPS, CAT_ROUTINE, CAT_WORK_ROUTINE_GROUPS, CAT_WORK_ROUTINE, flatLines, shuffleRoutine } from "../lib/cat-routine.js";

// a small repeatable random generator, so a failure can be run again
function seeded(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const names = (lines) => lines.map((l) => l[0]);

// every way a group can come out: with or without each part that only happens some of the time
function variants(group) {
  let out = [[]];
  for (const line of group.lines) {
    out = Array.isArray(line) ? out.map((o) => o.concat([line[0]])) : out.flatMap((o) => [o, o.concat(names(line.lines))]);
  }
  return out;
}

// the longest whole group that starts at lines[at], as a list of names (or null)
function groupAt(groups, lines, at) {
  let found = null;
  for (const g of groups) for (const v of variants(g)) if (v.every((n, i) => lines[at + i]?.[0] === n) && (!found || v.length > found.length)) found = { name: g.name, length: v.length };
  return found;
}

for (const [label, GROUPS, FLAT] of [["landing", CAT_ROUTINE_GROUPS, CAT_ROUTINE], ["workspace", CAT_WORK_ROUTINE_GROUPS, CAT_WORK_ROUTINE]]) {
  test(label + ": each round holds every group once, and each group keeps its own order", () => {
    const random = seeded(1);
    for (let round = 0; round < 300; round++) {
      const { lines } = shuffleRoutine(GROUPS, null, false, random);
      let at = 0, seen = 0;
      // walk the round and match whole groups, one after the other
      while (at < lines.length) {
        const found = groupAt(GROUPS, lines, at);
        assert.ok(found, "the lines at " + at + " start a whole group");
        at += found.length; seen++;
      }
      assert.equal(seen, GROUPS.length);
      assert.ok(lines.length <= FLAT.length);
    }
  });

  test(label + ": the order really changes from round to round", () => {
    const random = seeded(2), orders = new Set();
    for (let round = 0; round < 60; round++) orders.add(names(shuffleRoutine(GROUPS, null, false, random).lines).join());
    assert.ok(orders.size > 20, "got " + orders.size + " different orders");
  });

  test(label + ": a group never comes twice in a row, not even from one round to the next", () => {
    const random = seeded(3);
    let last = null;
    for (let round = 0; round < 500; round++) {
      const r = shuffleRoutine(GROUPS, last, false, random);
      const first = groupAt(GROUPS, r.lines, 0).name;
      if (last) assert.notEqual(first, last, "round " + round + " began with " + last + " again");
      last = r.last;
    }
  });

  test(label + ": when the page has just loaded the cat opens with a calm group", () => {
    const random = seeded(4), opening = new Set(GROUPS.filter((g) => g.opens).map((g) => g.name));
    for (let round = 0; round < 200; round++) {
      const { lines } = shuffleRoutine(GROUPS, null, true, random);
      const first = groupAt(GROUPS, lines, 0).name;
      assert.ok(opening.has(first), "began with " + first);
    }
  });

  test(label + ": a line with a range gets a random time inside it, and a fixed line keeps its time", () => {
    const random = seeded(5), seen = new Map(), flat = flatLines(GROUPS);
    for (let round = 0; round < 600; round++) {
      shuffleRoutine(GROUPS, null, false, random).lines.forEach(([name, sec]) => {
        if (sec === undefined) return;
        assert.ok(flat.some((l) => l[0] === name && sec >= l[1] - 0.05 && sec <= (l[2] ?? l[1]) + 0.05), name + " lasted " + sec);
        seen.set(name, (seen.get(name) || new Set()).add(sec));
      });
    }
    assert.ok(seen.get("cleaning").size > 10, "the washing time varies");
    assert.ok(seen.get("lie").size > 5, "the lying time varies");
  });

  test(label + ": the behaviours that need time to play out are never cut short", () => {
    const min = { cleaning: 16, yawn: 5, sleep: 13 }, random = seeded(6);
    for (let round = 0; round < 300; round++) {
      shuffleRoutine(GROUPS, null, false, random).lines.forEach(([name, sec]) => {
        if (min[name]) assert.ok(sec >= min[name], name + " got " + sec);
      });
    }
  });

  test(label + ": every hop to the other ledge is paired with a hop back", () => {
    const random = seeded(8);
    for (let round = 0; round < 100; round++) {
      const n = names(shuffleRoutine(GROUPS, null, false, random).lines);
      let across = false;
      n.forEach((name) => { if (name === "hop") across = !across; });
      assert.equal(across, false, "an odd number of hops");
    }
  });

  test(label + ": after the washing it yawns and sleeps about 80% of the time, and never one without the other", () => {
    const random = seeded(9);
    let washes = 0, sleeps = 0;
    for (let round = 0; round < 4000; round++) {
      const n = names(shuffleRoutine(GROUPS, null, false, random).lines), at = n.indexOf("cleaning");
      washes++;
      if (n[at + 1] === "yawn") { assert.equal(n[at + 2], "sleep"); sleeps++; }
      else assert.notEqual(n[at + 1], "sleep");
    }
    const share = sleeps / washes;
    assert.ok(share > 0.77 && share < 0.83, "slept after " + Math.round(share * 100) + "% of the washes");
  });

  test(label + ": after a wake-up the sleeping scenes come last, and are still there", () => {
    const random = seeded(10), sleepGroups = GROUPS.filter((g) => g.lines.some((l) => (Array.isArray(l) ? l[0] === "sleep" : l.lines.some((x) => x[0] === "sleep"))));
    assert.ok(sleepGroups.length > 0);
    for (let round = 0; round < 200; round++) {
      const r = shuffleRoutine(GROUPS, null, true, random, true);
      const order = [];
      for (let at = 0; at < r.lines.length;) { const g = groupAt(GROUPS, r.lines, at); order.push(g.name); at += g.length; }
      assert.equal(order.length, GROUPS.length, "no group is left out");
      const names2 = sleepGroups.map((g) => g.name), tail = order.slice(order.length - names2.length);
      assert.deepEqual(tail.slice().sort(), names2.slice().sort(), "the sleeping groups are at the end");
      assert.ok(GROUPS.find((g) => g.name === order[0]).opens, "and it opens calmly");
    }
  });

  if (label === "landing") test(label + ": two groups that travel along the ledge are never one after the other, not even across two rounds", () => {
    const random = seeded(11), travels = new Set(GROUPS.filter((g) => g.travels).map((g) => g.name));
    assert.ok(travels.size >= 2);
    let last = null;
    for (let round = 0; round < 800; round++) {
      const r = shuffleRoutine(GROUPS, last, round % 5 === 0, random, round % 7 === 0, true);
      const order = [];
      for (let at = 0; at < r.lines.length;) { const g = groupAt(GROUPS, r.lines, at); order.push(g.name); at += g.length; }
      order.forEach((name, i) => {
        const before = i === 0 ? last : order[i - 1];
        if (before) assert.ok(!(travels.has(name) && travels.has(before)), name + " came straight after " + before + " in round " + round);
      });
      last = r.last;
    }
  });

  if (label === "workspace") test(label + ": it is not held to that (it is the livelier cat)", () => {
    const random = seeded(12);
    let adjacent = false;
    for (let round = 0; round < 300 && !adjacent; round++) {
      const order = [], r = shuffleRoutine(GROUPS, null, false, random);
      for (let at = 0; at < r.lines.length;) { const g = groupAt(GROUPS, r.lines, at); order.push(GROUPS.find((x) => x.name === g.name)); at += g.length; }
      adjacent = order.some((g, i) => i && g.travels && order[i - 1].travels);
    }
    assert.ok(adjacent);
  });
}
