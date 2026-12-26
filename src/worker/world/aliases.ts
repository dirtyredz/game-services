import type { Body } from "../accounts/eligibility.ts";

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

export function alias({ color, object, number }: Body) {
  if (
    typeof color !== "number" ||
    !Number.isInteger(color) ||
    !colors[color] ||
    typeof object !== "number" ||
    !Number.isInteger(object) ||
    !objects[object] ||
    typeof number !== "number" ||
    !Number.isInteger(number) ||
    number < 0 ||
    number > 999
  )
    return;
  return colors[color] + " " + objects[object] + " " + String(number).padStart(3, "0");
}

export function preview(body: Body) {
  const choice = Object.keys(body).length
    ? body
    : {
        color: Math.floor(Math.random() * colors.length),
        object: Math.floor(Math.random() * objects.length),
        number: Math.floor(Math.random() * 1000),
      };
  const name = alias(choice);
  if (!name || Object.keys(choice).length !== 3) return 422;
  return { colors, objects, choice, alias: name };
}
