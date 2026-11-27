# gta6-checker

Scheduled check for [gta6.veax.tr](https://gta6.veax.tr): every 15 to 30 minutes (random), it asks GitHub whether each tracked repository still exists and when it last received code, and writes the result to `status.json` on the `status` branch.

It never changes the site's data, stages, frame rates or texts.
