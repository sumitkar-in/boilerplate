# Attendance terminals

Fingerprint, face and card terminals that record who was read. The terminal does the matching; no fingerprint or face
data is sent to or kept by the application.

**Not tested on real hardware.** It follows the ZKTeco/eSSL push ("ADMS") log format and has been run against a
simulated terminal. Try one terminal before relying on it. Legal review is needed before enabling biometrics (ADR 0118).

## Set up

1. Attendance > Shifts > Punch rules: turn on "Accept punches from terminals".
2. Attendance > Devices: add each terminal with its serial number and the time zone of its clock.
3. Enrol each user or card number against a person, with the date they agreed. A number that is handed on gets a new
   enrolment from the date it changed hands.
4. Send the log, either way below.

Everyone must still have a way to punch without biometrics (web or mobile).

## Upload a file

Export the attendance log from the terminal or its software (`attlog.dat`, or a CSV of number and `YYYY-MM-DD HH:MM`)
and upload it beside the terminal. The worker process must be running. Uploading the same file twice adds nothing.

## Push from the terminal

1. Under Settings, create an API key with only the permission `attendance:devices:create`.
2. On a computer on the same network as the terminals, with Node 20 or later:

   ```sh
   COLLECTOR_API_URL=https://your-api.example \
   COLLECTOR_TENANT=your-tenant-slug \
   COLLECTOR_API_KEY=... \
   COLLECTOR_SERIALS=SERIAL1,SERIAL2 \
   node device-collector.js
   ```

   `COLLECTOR_PORT` defaults to 8081. Keep that port closed to everything but the terminals.
3. On each terminal, set the cloud or ADMS server to that computer's address and port.

The collector keeps nothing on disk. A terminal that is not told "OK" should keep its records and send them again;
that has not been confirmed on hardware. If punches are missing, export the log and upload it: nothing counts twice.
Lines the API cannot read are printed by the collector.

## What waits for a person

- A read from a number nobody holds is listed under "Read but not matched". Enrol it, then "Add their punches".
- Reads in a locked month stay waiting until the month is reopened.
- A repeat read within the configured seconds (60 by default) does not count.
