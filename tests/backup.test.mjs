import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init, plan } from "../live/collect.mjs";
import { saveSnapshot } from "../live/backup.mjs";

test("Une sauvegarde reprend la branche en cours sans copier le verrou du processus", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lignees-backup-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const live = init(join(dir, "active.sqlite"));
  const file = join(dir, "backup.sqlite");
  try {
    const a = plan(live, "initial");
    const task = a.next();
    a.advance(task, ["Q42"]);
    const next = a.next();
    await saveSnapshot(live, file);
    assert.throws(() => plan(live, "autre").next(), /réservée/);
    const restored = init(file);
    try {
      const b = plan(restored, "restauration");
      assert.deepEqual(b.next(), next);
      assert.throws(() => plan(restored, "autre").next(), /réservée/);
      assert.equal(
        restored.prepare("select count(*) n from visited").get().n,
        1,
      );
    } finally {
      restored.close();
    }
  } finally {
    live.close();
  }
});
