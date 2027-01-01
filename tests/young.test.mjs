import test from "node:test"; import assert from "node:assert/strict";
import { sexualAndYoung } from "../crawler/lib/young.mjs";

test("an 18+ listing about students and their teachers at an academy counts as young unless it says college", () => {
  for (const text of ["Students at Example Academy seduce their superiors.", "The headmaster watches every student.", "An academy where each student is ranked."]) assert.ok(sexualAndYoung({ title: "X", text, tags: [], nsfw: true }), text);
  assert.ok(sexualAndYoung({ title: "X", text: "A forbidden romance.", tags: ["student-teacher"], nsfw: true }), "by its tag");
  assert.equal(sexualAndYoung({ title: "X", text: "University students at Example Academy, all over 18.", tags: [], nsfw: true }), "");
  assert.equal(sexualAndYoung({ title: "X", text: "Students at Example Academy learn magic.", tags: [], nsfw: false }), "", "not sexual");
  assert.equal(sexualAndYoung({ title: "X", text: "A student of war leads the army.", tags: [], nsfw: true }), "", "no school in it");
});
