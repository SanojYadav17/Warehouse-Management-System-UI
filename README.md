# BayGrid WMS — Frontend (`wms-ui`)

Warehouse Management System web client built with **React + TypeScript + Vite**, paired with the Django REST Framework backend (`wms-api`).

## Documentation & Repositories

- UI Repository: https://github.com/SanojYadav17/Warehouse-Management-System-UI
- API Repository: https://github.com/SanojYadav17/Warehouse-Management-System-API
- Backend setup & API instructions: [API README](https://github.com/SanojYadav17/Warehouse-Management-System-API/blob/main/README.md)
- Architecture, brief interpretation, and 7-day chart definition: [DESIGN.md](./DESIGN.md)
- AI workflow and verification log: [AI_USAGE.md](./AI_USAGE.md)

## Supported Runtimes

- **Frontend (`wms-ui`)**: Node.js `>= 20` (verified on Node.js `v24.18.1`, npm `12.0.1`)
- **Backend (`wms-api`)**: Python `3.12+` (verified on Python `3.14.6`)

## Local Installation & Running

### 1. Start the API (`wms-api`)

```bash
cd ../wms-api
python -m venv .venv
source .venv/bin/activate   # Windows: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

export EVAL_ADMIN_USERNAME=demo_admin
export EVAL_ADMIN_PASSWORD='<local-admin-password>'
export EVAL_AUDITOR_USERNAME=demo_auditor
export EVAL_AUDITOR_PASSWORD='<local-auditor-password>'
export EVAL_TECHNICIAN_USERNAME=demo_technician
export EVAL_TECHNICIAN_PASSWORD='<local-technician-password>'

python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

### 2. Start the UI (`wms-ui`)

```bash
npm install
npm start
```

`npm start` honours `HOST`, `PORT`, and API base URL variables (`VITE_API_BASE_URL`, `REACT_APP_API_BASE_URL`, or `API_BASE_URL`, defaulting to `http://127.0.0.1:8000`).

## Environment Variables

| Variable | Purpose | Default |
| --- | --- | --- |
| `HOST` | Dev server bind host | `127.0.0.1` |
| `PORT` | Dev server port | `5173` |
| `VITE_API_BASE_URL` / `REACT_APP_API_BASE_URL` / `API_BASE_URL` | Backend API base URL | `http://127.0.0.1:8000` |
| `UI_BASE_URL` / `BASE_URL` | Target UI URL for Playwright tests | `http://127.0.0.1:5173` |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | Output path for full Playwright JSON report | `playwright-report.json` |
| `EVAL_ADMIN_USERNAME` / `EVAL_ADMIN_PASSWORD` | Demo Admin credentials for Playwright | required by tests |
| `EVAL_AUDITOR_USERNAME` / `EVAL_AUDITOR_PASSWORD` | Demo Auditor credentials for Playwright | required by tests |
| `EVAL_TECHNICIAN_USERNAME` / `EVAL_TECHNICIAN_PASSWORD` | Demo Technician credentials for Playwright | required by tests |

## Demo Usernames

- Admin: `demo_admin`
- Auditor: `demo_auditor`
- Technician: `demo_technician`

*(Passwords are supplied out-of-band via `EVAL_*_PASSWORD` for local evaluation or the submission form for hosted demos; they are never committed to this repository.)*

## Playwright End-to-End Tests

With both the API (`127.0.0.1:<api_port>`) and UI (`127.0.0.1:<ui_port>`) running and `EVAL_*` environment variables exported:

```bash
npm test
```

### Recorded Verification Results

- **Backend (`python manage.py test warehouse --verbosity 2`)**: **5 / 5 passed** (health endpoint, idempotent `seed_demo`, backend RBAC `403` checks, load/unload validation & occupancy sync, admin user CRUD).
- **Frontend build (`npm run build`)**: **Passed** (`tsc -b && vite build`).
- **Playwright Chromium (`npm test`)**: **5 / 5 passed** in `23.1s` with full JSON report generated via `PLAYWRIGHT_JSON_OUTPUT_FILE`:
  1. Technician load, duplicate pallet validation, reload persistence, and unload.
  2. Cross-session map update within 5 seconds across separate Technician and Auditor browser contexts.
  3. Auditor read-only floor map enforcement, Shuttle Status readout, and 7-day Auditor Dashboard + table search filter.
  4. Admin user creation, role reassignment, password reset, and access removal.
  5. Mobile viewport (`390×844`) responsive grid and popover navigation without horizontal overflow.

## Known Limitations

- Cross-session synchronization uses 3-second polling while the tab is visible rather than WebSockets.
- Hosted deployment URLs and credentials are supplied separately in the submission form when deployed.
