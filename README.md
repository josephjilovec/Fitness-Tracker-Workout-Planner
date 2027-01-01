# Fitness Tracker & Workout Planner

A React/Vite application with an Express API and MongoDB, for tracking workouts and exploring an exercise library.

## Install and run locally

Requirements: Git, Node.js 22 or newer LTS, and MongoDB Community Server (https://www.mongodb.com/try/download/community). Start the MongoDB service locally, or use your own MongoDB connection string. No paid API keys are needed.

```sh
git clone https://github.com/josephjilovec/Fitness-Tracker-Workout-Planner.git
cd Fitness-Tracker-Workout-Planner/backend
npm install
```

Copy `.env.example` to `.env` (PowerShell: `Copy-Item .env.example .env`; bash: `cp .env.example .env`). Set `MONGODB_URI` if needed. Generate two different secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and put them in JWT_SECRET and JWT_REFRESH_SECRET. Blank secrets generate temporary development keys, so logins expire when the server restarts. Never commit secrets.

```sh
npm run seed
npm start
```

The seed command adds five starter exercises without overwriting existing exercises. Check http://localhost:5000/health; it should return status ok and a connected database.

Open another terminal from the cloned repository:

```sh
cd frontend
npm install
npm run dev
```

Open http://localhost:3000, register a new account, log in, and browse the exercise library or create a workout. Keep both terminals open. The Vite development server proxies API requests to the local backend. For an independently hosted frontend set VITE_API_BASE_URL and configure the backend CORS_ORIGIN accordingly.

## Optional YouTube Workout V9 timing import

Re-use a local V9 workout script and renderer CSV without touching audio.
Generate a normalized timing JSON with the offline importer, then review it
and prefill an unsaved planned workout in the local Workout Planner. Select
exercise-library items manually before saving. See [routine import and timing
limitations](docs/ROUTINE_IMPORT.md) for a synthetic example and instructions.

## Verification

From backend, `npm test` performs HTTP and model validation checks without a database. With a running MongoDB instance, `npm run test:integration` checks registration, duplicate users, login and health. It uses a separate fitness-tracker-test database; never point it at valuable data. From frontend, `npm run build` creates the production bundle.

If connection fails, confirm that MongoDB is running on port 27017 and that your URI is correct. If login or workouts fail, check backend output and the browser developer console. This project is intended for local use; public deployment requires additional authentication/security review, HTTPS, persistent secrets, monitoring, and privacy safeguards. The exercise library is not personalized medical advice.

MIT license.
