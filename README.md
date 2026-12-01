# FitLife API

REST API backend service for **FitLife – Smart Health & Fitness Tracker**.

The FitLife mobile app (Flutter) is in a separate repository:
**https://github.com/Fathi0778/fitlife**

This service gives authenticated access to a user's health records
(activities, workouts, water, sleep and BMI) and builds a weekly report
from them. It uses the same Firebase project and the same Firestore data
structure as the mobile app, so records created in the app appear in the
API and records created through the API appear in the app.

---

## Contents

1. [Architecture](#architecture)
2. [Technology](#technology)
3. [Project structure](#project-structure)
4. [Setup and running](#setup-and-running)
5. [Authentication](#authentication)
6. [Endpoints](#endpoints)
7. [Validation rules](#validation-rules)
8. [Error format](#error-format)
9. [Testing](#testing)
10. [Security](#security)

---

## Architecture

```
┌──────────────────┐   HTTPS + Firebase ID token   ┌──────────────────┐   Admin SDK   ┌──────────────────────┐
│  FitLife app     │ ────────────────────────────▶ │   fitlife-api    │ ────────────▶ │  Cloud Firestore     │
│  (Flutter)       │ ◀──────────── JSON ────────── │ (Node.js/Express)│ ◀──────────── │  users/{uid}/...     │
└──────────────────┘                               └──────────────────┘               └──────────────────────┘
         │                                                  │
         └────────── Firebase Authentication ───────────────┘
                     (the API verifies the app's login token)
```

Request flow:

1. The user logs in to the app with Firebase Authentication.
2. The app sends requests with the header `Authorization: Bearer <Firebase ID token>`.
3. `middleware/auth.js` verifies the token with the Firebase Admin SDK and reads the user's `uid`.
4. The route validates the input and reads or writes **only** `users/{uid}/...` in Firestore.
5. The response is returned as JSON. Errors use one consistent format.

Firestore data used by the API (the same as the app):

| Record type (URL) | Firestore collection                  | Document ID              |
|-------------------|---------------------------------------|--------------------------|
| `activities`      | `users/{uid}/activities`              | date, e.g. `2026-12-01` (one per day) |
| `workouts`        | `users/{uid}/workouts`                | auto ID                  |
| `water`           | `users/{uid}/water_records`           | auto ID                  |
| `sleep`           | `users/{uid}/sleep_records`           | wake-up date (one per night) |
| `bmi`             | `users/{uid}/bmi_records`             | auto ID                  |
| (goals)           | `users/{uid}/goals/daily_goals`       | used by the weekly report |

---

## Technology

| Purpose              | Package                    |
|----------------------|----------------------------|
| Runtime              | Node.js 18 or later        |
| Web framework        | Express                    |
| Firebase access      | firebase-admin (Auth + Firestore) |
| Configuration        | dotenv                     |
| Cross-origin access  | cors                       |
| Unit tests           | Node.js built-in test runner (`node:test`) |
| Manual API tests     | VS Code REST Client (`requests.http`) |

---

## Project structure

```
fitlife-api
├── scripts
│   └── get-token.js            Logs in and saves a test token in .env
├── src
│   ├── config
│   │   └── firebase.js         Firebase Admin SDK setup
│   ├── middleware
│   │   ├── auth.js             Verifies the Firebase ID token
│   │   └── error-handler.js    404 and JSON error responses
│   ├── routes
│   │   ├── records.js          CRUD for the 5 record types
│   │   └── reports.js          Weekly report
│   ├── services
│   │   └── weekly-report.js    Weekly totals, averages and goals (pure function)
│   ├── utils
│   │   ├── api-error.js        Error class with HTTP status
│   │   ├── async-handler.js    Passes async errors to the error handler
│   │   ├── dates.js            Date keys and time zone helpers
│   │   └── serialize.js        Firestore Timestamps → ISO strings
│   ├── validation
│   │   └── records.js          Input validation for each record type
│   ├── app.js                  Express app and routes
│   └── server.js               Starts the server
├── test
│   ├── validation.test.js      Unit tests for validation
│   └── weekly-report.test.js   Unit tests for dates and the weekly report
├── .env.example                Example settings (no secrets)
├── requests.http               Manual API tests
└── package.json
```

---

## Setup and running

### 1. Install

```bash
git clone https://github.com/Fathi0778/fitlife-api.git
cd fitlife-api
npm install
```

On Windows PowerShell, use `npm.cmd` instead of `npm` if scripts are blocked.

### 2. Firebase service account key

1. Firebase Console → **Project settings** → **Service accounts** → **Generate new private key**.
2. Save the file as `serviceAccountKey.json` in the project folder.

This file is listed in `.gitignore` and must never be committed.

### 3. Settings

Copy `.env.example` to `.env` and fill in the values:

| Variable                         | Description |
|----------------------------------|-------------|
| `PORT`                           | Port to listen on (default `3000`) |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to the key file (local development) |
| `FIREBASE_SERVICE_ACCOUNT`       | The whole key JSON on one line (hosting, instead of a file) |
| `APP_UTC_OFFSET`                 | The app's time zone offset, e.g. `+05:30` |
| `FIREBASE_WEB_API_KEY`           | Only for `scripts/get-token.js` (testing) |

### 4. Run

```bash
npm start        # start the server
npm run dev      # start and restart automatically when files change
npm test         # run the unit tests
npm run token    # log in and save a test token in .env
```

Check that it is running: open `http://localhost:3000/api/health`.

---

## Authentication

Every endpoint except `/api/health` needs a Firebase ID token:

```
Authorization: Bearer <Firebase ID token>
```

The mobile app gets this token from Firebase Authentication after login
(`FirebaseAuth.instance.currentUser.getIdToken()`). For manual testing,
`npm run token` logs in with an existing FitLife account and saves a token
(valid for 1 hour) in `.env`. The password is typed hidden and is never saved.

| Situation                    | Response |
|------------------------------|----------|
| No token or wrong format     | `401` Missing or invalid authentication token. |
| Expired or invalid token     | `401` Your session has expired. Please log in again. |

---

## Endpoints

Base URL (local): `http://localhost:3000/api`

| Method | Path                         | Auth | Description |
|--------|------------------------------|------|-------------|
| GET    | `/health`                    | No   | Service status |
| GET    | `/me`                        | Yes  | The logged-in user's uid and email |
| GET    | `/records/:type`             | Yes  | List records, newest first (`from`, `to`, `limit`) |
| GET    | `/records/:type/:id`         | Yes  | Read one record |
| POST   | `/records/:type`             | Yes  | Create a record |
| PUT    | `/records/:type/:id`         | Yes  | Update a record |
| DELETE | `/records/:type/:id`         | Yes  | Delete a record |
| GET    | `/reports/weekly`            | Yes  | Monday to Sunday summary (`weekStart`) |

`:type` is one of `activities`, `workouts`, `water`, `sleep`, `bmi`.

### List records

```
GET /api/records/water?from=2026-11-25&to=2026-12-01&limit=50
```

| Query  | Description |
|--------|-------------|
| `from` | First date to include, `YYYY-MM-DD` (optional) |
| `to`   | Last date to include, `YYYY-MM-DD` (optional) |
| `limit`| 1 to 500, default 50 |

```json
{
  "type": "water",
  "count": 1,
  "records": [
    {
      "id": "HssYyAgdJqqJ3IfeviTF",
      "dateKey": "2026-12-01",
      "amountMl": 500,
      "date": "2026-12-01T18:27:00.000Z",
      "updatedAt": "2026-12-01T18:32:51.422Z"
    }
  ]
}
```

### Create a record

Request bodies for each type:

```jsonc
// POST /api/records/activities   (one per day: saving again updates that day)
{ "date": "2026-12-01", "steps": 7500, "calories": 320, "notes": "" }

// POST /api/records/workouts
{ "date": "2026-12-01", "type": "running", "durationMinutes": 30,
  "intensity": "moderate", "calories": 250, "notes": "" }

// POST /api/records/water        ("time" is optional, default 12:00)
{ "date": "2026-12-01", "time": "09:30", "amountMl": 250 }

// POST /api/records/sleep        (date = wake-up date; overnight is handled)
{ "date": "2026-12-01", "bedtime": "23:00", "wakeTime": "06:30", "quality": "good" }

// POST /api/records/bmi          (bmi and category are calculated)
{ "date": "2026-12-01", "heightCm": 153, "weightKg": 53 }
```

Response: `201 Created` with the saved record, for example:

```json
{
  "id": "2026-10-01",
  "dateKey": "2026-10-01",
  "date": "2026-09-30T18:30:00.000Z",
  "bedtime": "2026-09-30T17:30:00.000Z",
  "wakeTime": "2026-10-01T01:00:00.000Z",
  "durationMinutes": 450,
  "quality": "good",
  "notes": "",
  "updatedAt": "2026-12-01T20:14:10.880Z"
}
```

For activities and sleep, a second POST for the same date updates the
existing record and returns `200`.

### Update a record

`PUT /api/records/:type/:id` takes the same body as POST and returns `200`.
For activities and sleep the date cannot be changed (the date is the ID).
Workouts keep their original `createdAt`.

### Delete a record

`DELETE /api/records/:type/:id` returns `204 No Content`, or `404` if the
record does not exist.

### Weekly report

```
GET /api/reports/weekly?weekStart=2026-11-30
```

`weekStart` can be any date in the week; it is moved to that week's Monday.
Without it, the current week is used.

```json
{
  "weekStart": "2026-11-30",
  "weekEnd": "2026-12-06",
  "goals": { "dailySteps": 10000, "dailyCalories": 500, "dailyWaterMl": 3000,
             "dailySleepHours": 8, "weeklyWorkoutMinutes": 30 },
  "daysLogged": 1,
  "summary": {
    "steps":    { "total": 3000, "dailyAverage": 3000, "daysGoalMet": 0 },
    "calories": { "total": 1100, "dailyAverage": 1100, "daysGoalMet": 1 },
    "water":    { "dailyAverageMl": 500, "daysGoalMet": 0 },
    "sleep":    { "averageHours": null, "nightsLogged": 0, "nightsGoalMet": 0 },
    "workouts": { "count": 3, "totalMinutes": 55, "goalMinutes": 30, "goalPercent": 100 },
    "latestBmi": { "bmi": 22.6, "category": "healthy", "dateKey": "2026-11-30" }
  },
  "days": [
    { "dateKey": "2026-11-30", "steps": null, "calories": null, "waterMl": null,
      "sleepHours": null, "workoutMinutes": 0, "workoutCount": 0 }
  ]
}
```

Rules (the same as the app):

- A day's calories = everyday activity calories + that day's workout calories, so nothing is counted twice.
- The user's own goals are used; missing goals fall back to the app defaults
  (8,000 steps, 500 kcal, 2,000 ml, 8 h sleep, 150 min of workouts per week).
- `null` means nothing was logged, which is different from `0`.

---

## Validation rules

The limits match the forms in the mobile app.

| Type        | Field             | Rule |
|-------------|-------------------|------|
| all         | `date`            | Real date, `YYYY-MM-DD`, not in the future |
| all         | `notes`           | Optional, up to 200 characters |
| activities  | `steps`           | Whole number 0 – 100,000 |
| activities  | `calories`        | Whole number 0 – 10,000 (everyday movement only) |
| workouts    | `type`            | walking, running, cycling, yoga, strength, cardio, other |
| workouts    | `durationMinutes` | Whole number 1 – 600 |
| workouts    | `intensity`       | low, moderate (default), high |
| workouts    | `calories`        | Optional whole number 0 – 5,000 |
| water       | `amountMl`        | Whole number 50 – 2,000 |
| water, bmi  | `time`            | Optional `HH:mm`, not in the future |
| sleep       | `bedtime`, `wakeTime` | `HH:mm`; total 1 – 16 hours; wake-up not in the future |
| sleep       | `quality`         | poor, fair, good (default), excellent |
| bmi         | `heightCm`        | 100 – 250 |
| bmi         | `weightKg`        | 20 – 300 |

BMI is calculated as weight (kg) ÷ height (m)², rounded to 1 decimal place.
Categories: underweight (< 18.5), healthy (18.5 – 24.9), overweight (25 – 29.9),
obese (30 and above). BMI is a general screening measure, not a diagnosis.

---

## Error format

Every error has the same shape:

```json
{
  "error": {
    "status": 400,
    "message": "Validation failed.",
    "details": [
      "date cannot be in the future.",
      "type must be one of: walking, running, cycling, yoga, strength, cardio, other.",
      "durationMinutes must be a whole number between 1 and 600."
    ]
  }
}
```

| Status | When |
|--------|------|
| 400    | Invalid input or invalid JSON |
| 401    | Missing, invalid or expired token |
| 404    | Unknown route, unknown record type or record not found |
| 500    | Unexpected server error (details are logged on the server, not sent to the client) |

---

## Testing

### Unit tests

```bash
npm test
```

The unit tests check the parts of the API that do not need Firebase:

- `test/validation.test.js`: valid and invalid input for every record type,
  future dates, overnight sleep, sleep length limits and BMI calculation.
- `test/weekly-report.test.js`: weeks starting on Monday, month boundaries,
  the app time zone, totals, averages, goals and the no-double-counting rule.

### Manual API tests

`requests.http` contains a request for every endpoint, including error cases.
With the VS Code **REST Client** extension:

1. `npm start`
2. `npm run token`
3. Open `requests.http` and click **Send Request** above each request.

The CRUD tests use 1 October 2026 and delete everything they create, so a
real account's records are not changed.

---

## Security

- **Authentication:** every data endpoint verifies a Firebase ID token.
- **Per-user access:** the `uid` comes from the verified token, never from the
  request, so a user can only read and change their own records.
- **Secrets:** `serviceAccountKey.json` and `.env` are in `.gitignore`.
  On a hosting service the key is stored as an environment variable.
- **Input validation:** every value is checked before it is saved; request
  bodies are limited to 10 KB.
- **Safe errors:** unexpected errors are logged on the server and the client
  only receives a general message.
- **No passwords stored:** the API never receives or stores user passwords;
  login is handled by Firebase Authentication.
