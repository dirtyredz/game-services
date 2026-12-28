import { hash } from "../access.ts";

const colors = [
  "Amber",
  "Blue",
  "Coral",
  "Gold",
  "Green",
  "Indigo",
  "Jade",
  "Lime",
  "Mint",
  "Orange",
  "Pink",
  "Red",
  "Silver",
  "Teal",
  "Violet",
  "Yellow",
];
const objects = [
  "Comet",
  "Star",
  "Moon",
  "Orbit",
  "Planet",
  "Rocket",
  "Nova",
  "Meteor",
  "Pulsar",
  "Sun",
  "Eclipse",
  "Galaxy",
  "Nebula",
  "Quasar",
  "Asteroid",
  "Satellite",
];

// The same profile always draws the same sequence, so withdrawing cannot swap names.
async function candidate(profile: string, index: number) {
  const digest = await hash("world-alias:" + profile + ":" + index);
  const at = (from: number, length: number) => parseInt(digest.slice(from, from + length), 16);
  const color = colors[at(0, 2) % colors.length];
  const object = objects[at(2, 2) % objects.length];
  return color + " " + object + " " + String(at(4, 8) % 1000).padStart(3, "0");
}

// Draws start after a moderated alias, so no earlier one can return.
export async function aliasCandidates(profile: string, moderated: string | null) {
  let start = 0;
  for (let index = 0; moderated && index < 64; index++) {
    if ((await candidate(profile, index)) === moderated) {
      start = index + 1;
      break;
    }
  }
  return Promise.all([0, 1, 2, 3, 4].map((offset) => candidate(profile, start + offset)));
}
