import assert from "node:assert/strict";
import { test } from "node:test";
import { PERSONAS_POR_DONACION, statsDeLaLanding } from "../routes/public.js";

const EJEMPLO = { donations: null, entities: null, people: null, food: 24800, clothes: 1250 };

test("donaciones y entidades salen de Donaciones; personas se estiman; el resto sigue siendo de ejemplo", () => {
  assert.equal(PERSONAS_POR_DONACION, 15);
  assert.deepEqual(statsDeLaLanding(EJEMPLO, { dias: 30, donacionesRealizadas: 42, entidadesBeneficiadas: 0 }), {
    donations: 42,
    entities: 0,
    people: 42 * 15,
    food: 24800,
    clothes: 1250,
  });
});

test("si Donaciones no respondió, donaciones, entidades y personas quedan sin datos (nunca un número inventado)", () => {
  const stats = statsDeLaLanding({ ...EJEMPLO, donations: 128, entities: 18, people: 6340 }, null);
  assert.equal(stats.donations, null);
  assert.equal(stats.entities, null);
  assert.equal(stats.people, null);
  assert.equal(stats.food, 24800);
});
