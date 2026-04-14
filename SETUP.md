# Prāna Health – Setup (Razorpay + Google Places)

This doc explains the missing wiring for two features:
- Real recurring subscription payments (Razorpay Subscriptions, webhook-verified)
- Exact lab location registration using Google Places (Autocomplete)

## 1) Environment variables

### Backend: `backend/.env`
Edit `backend/.env` and set (or fill) the following:

#### Database / auth
- `DATABASE_URL`: Postgres async URL (used by SQLAlchemy)
- `SECRET_KEY`: JWT signing secret

#### Razorpay (required for real payments)
- `RAZORPAY_KEY_ID`: Razorpay API key id
- `RAZORPAY_KEY_SECRET`: Razorpay API key secret
- `RAZORPAY_WEBHOOK_SECRET`: Webhook secret from Razorpay dashboard
- `RAZORPAY_PLAN_ANNUAL_ID`: Razorpay *plan id* for the annual subscription
- `RAZORPAY_PLAN_BIANNUAL_ID`: Razorpay *plan id* for the biannual subscription

Notes:
- This project creates Razorpay subscriptions by calling the Razorpay Subscriptions API with `plan_id` and `total_count=1`.
- If your Razorpay plan’s billing cycle is different (monthly/weekly), update `total_count` logic in `backend/payments/razorpay.py` / `backend/main.py` accordingly.

#### Lab matching verification (dev/local)
- `LAB_AUTO_VERIFY`: set to `true` to automatically mark newly registered labs as `is_verified=true`
  - When `false`, `/api/v1/labs/nearby` will not return newly registered labs because it filters `is_verified=true`.

#### Gemini / AI (optional)
- `GCP_PROJECT_ID`: if empty, the backend runs in mock mode.

### Frontend: `frontend/.env`
Edit `frontend/.env` and set:
- `VITE_API_URL` (optional): backend base URL (default is `http://localhost:8000`)
- `VITE_GOOGLE_MAPS_API_KEY`: Google Maps API key with Places enabled

## 2) Google Places integration (lab location)

Lab signup / lab profile settings use Google Places Autocomplete.

What gets stored:
- `labs.address` (formatted address)
- `labs.lat` and `labs.lng`
- `labs.city` (derived from Places address components; user can still override in the UI)

Which endpoint uses it:
- `/api/v1/orders` tries to assign a lab using `lat/lng` (and `/api/v1/labs/nearby` does distance search).

## 3) Razorpay subscription flow (end-to-end)

High-level flow:
1. Frontend calls `POST /api/v1/subscriptions/razorpay`
2. Backend:
   - creates an internal `subscriptions` row with `status=PENDING`
   - creates a Razorpay subscription via Razorpay API
   - returns `razorpay_subscription_id` to the frontend
3. Frontend opens Razorpay Standard Checkout using `subscription_id`
4. Razorpay sends events to:
   - `POST /api/v1/payments/razorpay/webhook`
5. Backend verifies signature using `RAZORPAY_WEBHOOK_SECRET`, then updates internal `Subscription.status`:
   - `subscription.activated` -> `ACTIVE`
   - `subscription.cancelled` / `subscription.halted` -> `CANCELLED`
   - `*failed*` -> `FAILED`

Signature verification:
- Header: `X-Razorpay-Signature`
- Backend verifies the HMAC SHA256 of the raw request body.

## 4) Database migrations

After pulling these changes, run migrations:
- Apply Alembic migrations so your DB schema includes:
  - `subscriptions.razorpay_subscription_id`
  - `subscriptions.razorpay_customer_id`
  - `SubStatus` enum values `PENDING` and `FAILED`

From the `backend/` directory:
- `alembic upgrade head`

## 5) Where credentials are used in code

### Backend
- Razorpay:
  - `backend/payments/razorpay.py` uses `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
  - `backend/main.py` reads `RAZORPAY_PLAN_*` and exposes the Razorpay subscription endpoints
- Lab auto verify:
  - `backend/main.py` uses `LAB_AUTO_VERIFY` during `POST /api/v1/auth/register` for lab users

### Frontend
- Google Places:
  - `frontend/src/components/PlacesAutocomplete.jsx` uses `VITE_GOOGLE_MAPS_API_KEY`
- Subscription checkout:
  - `frontend/src/pages/Subscribe.jsx` uses Razorpay checkout script + subscription_id returned by backend

