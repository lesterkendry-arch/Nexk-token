import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const page = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("the public game button keeps its exact label and opens the password gate without Google", () => {
  assert.match(page, /onclick="entrarJuegosProximamente\(\)">juego para ganar dinero<\/button>/);
  assert.match(page, /window\.abrirSeccionPortal = async function\(section\) \{\s*if \(!\['game', 'wallet'\]\.includes\(section\)\) return;\s*if \(section === 'game'\) return abrirVistaJuegoPrivado\(\);/);
  assert.match(page, /window\.entrarJuegosProximamente = \(\) => window\.abrirSeccionPortal\('game'\)/);
});

test("the gate has two sequential password labels and embeds the private page in a sandbox", () => {
  assert.match(page, /privateGamePasswordLabel/);
  assert.match(page, /privateGamePasswordStep = "second"/);
  assert.match(page, /id="privateGameFrame"[^>]*sandbox="allow-scripts"[^>]*referrerpolicy="no-referrer"/);
  assert.doesNotMatch(page, /id="privateGameFrame"[^>]*allow-same-origin/);
  assert.match(page, /connect-src 'none'/);
  assert.match(page, /new DOMParser\(\)\.parseFromString\(body, "text\/html"\)/);
});

test("the HTML paste instructions point to private Firestore rather than the public repo", () => {
  assert.match(page, /privateGameContent/);
  assert.match(page, /Añade el campo <strong>html<\/strong> de tipo string y pega allí el contenido/);
  assert.match(page, /sin ponerlo en el repositorio público/);
});
