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

export function generateAlias() {
  const color = colors[Math.floor(Math.random() * colors.length)];
  const object = objects[Math.floor(Math.random() * objects.length)];
  const number = Math.floor(Math.random() * 1000);
  return color + " " + object + " " + String(number).padStart(3, "0");
}
