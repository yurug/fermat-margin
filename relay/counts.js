// Daily totals: pages opened, by language, and proofs checked. No IP, no identifier, no time of day.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const KEY = /^((home|give):(fr|en|de|es|it|pt|tr|ru|ar|zh|ja)|verified|notarized)$/;

export function createCounts(file, now = Date.now) {
  let days = {};
  try { days = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  let dirty = false;
  return {
    add(key) {
      if (typeof key !== 'string' || !KEY.test(key)) return false;
      const day = (days[new Date(now()).toISOString().slice(0, 10)] ??= {});
      day[key] = (day[key] ?? 0) + 1;
      dirty = true;
      return true;
    },
    // Called at intervals, so that a flood of visits does not become a flood of writes.
    save() {
      if (!dirty) return;
      writeFileSync(file + '.tmp', JSON.stringify(days));
      renameSync(file + '.tmp', file);
      dirty = false;
    },
  };
}
