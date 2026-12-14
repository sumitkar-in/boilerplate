#!/bin/sh
# Smoke test for the packaged API image: the files tenant provisioning reads at run time must exist where the
# compiled code looks for them. Usage: scripts/ci/check-api-image.sh <image>
set -eu

image="${1:?Usage: check-api-image.sh <image>}"

docker run --rm --entrypoint node "$image" -e '
const fs = require("fs");
const path = require("path");
const need = [
  "drizzle/tenant/0001_baseline.sql",
  "dist/core/tenants/tenant-provisioning.service.js",
  "apps/api/src/modules/notifications/feature.json",
  "apps/api/src/modules/notifications/migrations/0001_init.sql",
];
const missing = need.filter((f) => !fs.existsSync(path.join("/app", f)));
if (missing.length) { console.error("Missing from the image: " + missing.join(", ")); process.exit(1); }
// Same resolution the service uses, from the compiled file location.
const from = "/app/dist/core/tenants";
const dir = path.join(from, "../../../drizzle/tenant");
if (!fs.existsSync(path.join(dir, "0001_baseline.sql"))) { console.error("Provisioning cannot find baseline migrations from " + from); process.exit(1); }
console.log("API image provisioning files present.");
'
