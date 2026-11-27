# AI Usage Summary

## Tools Used

- **Antigravity coding assistant**: Used to scaffold the Django REST Framework API (`wms-api`), React + TypeScript frontend (`wms-ui`), Playwright test suite, and project documentation.
- **Modern Web Guidance CLI (`modern-web-guidance`)**: Consulted for native `<dialog>` modal focus/backdrop scroll-containment behavior, accessible form labeling/validation timing, single-tree responsive popover navigation, and `@container`-based responsive tables.

## Verification & Concrete Checks Performed

1. **Backend test suite**: Executed `python manage.py makemigrations warehouse --noinput` and `python manage.py test warehouse --verbosity 2` covering `/health/`, `seed_demo` idempotency, backend RBAC (`403` enforcement across Admin/Auditor/Technician), atomic load/unload validation (`A1` rejection, occupied conflict, duplicate pallet check, today's occupancy sync), and admin user management.
2. **Frontend typecheck & production build**: Verified TypeScript compilation (`tsc -b`) and Vite production bundle build (`vite build`).
3. **End-to-end Playwright suite (Chromium)**: Executed `npm test` against live local Django (`runserver --noreload`) and Vite (`npm start`) instances using `EVAL_*` environment variables, testing Technician load/unload & persistence, cross-session 5-second map updates, Auditor read-only restrictions & 7-day dashboard, Admin user lifecycle, and 390px mobile responsiveness.

## Remaining Uncertainty / Notes

- Production deployment to external free-tier hosting providers requires configuring `VITE_API_BASE_URL`, `DATABASE_URL`, `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, and `CORS_ALLOWED_ORIGINS` in the target hosting dashboards.
