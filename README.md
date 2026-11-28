# ChargeSpot — EV Charging Station Discovery & Slot Booking Platform

ChargeSpot is a responsive EV charging station discovery, slot reservation, battery cost estimation, and station operator analytics platform pre-configured with 16 realistic charging hubs across Hyderabad, India.

## Project Structure

```text
src/
├── assets/images/       # High-res generated station photography
├── components/          # Reusable UI modules (Navbar, BottomNav, StationMap, QRCodeView, Toast)
├── data/                # Seed dataset (16 Hyderabad stations, chargers, bookings, reviews, vehicles)
├── hooks/               # Custom React hooks (useCountdown, useAppStore)
├── pages/               # View modules (Landing, Discover, StationDetail, BookingCheckout, Dashboards, Admin)
├── services/            # Decoupled service layer (stationService, bookingService, authService, storageService)
├── types/               # Strict TypeScript domain interfaces
└── utils/               # Pure business logic & unit tests (calculations.ts, calculations.test.ts, ics.ts)
```

## How to Swap `localStorage` Services for Firebase

All data operations are isolated inside `src/services/`:
1. **`src/services/authService.ts`**: Replace `login()`, `signup()`, and `getCurrentUser()` with Firebase Authentication (`signInWithEmailAndPassword`, `createUserWithEmailAndPassword`, `onAuthStateChanged`). Store the user's `role` (`driver` | `owner` | `admin`) in a `users/{uid}` Firestore document.
2. **`src/services/stationService.ts`**: Replace synchronous `localStorage` reads/writes with Firestore collections (`collection(db, 'stations')` and `collection(db, 'reviews')`). Use GeoHashes (`geofire-common`) for radius queries around the driver's coordinates.
3. **`src/services/bookingService.ts`**: Replace slot-hold and booking creation with a Firestore Transaction (`runTransaction(db, ...)`). Store active 5-minute slot holds with a `heldUntil` timestamp so concurrent drivers cannot double-book the same charger and time slot.

## How to Connect Razorpay for Live Payments

Currently, the checkout screen (`src/pages/BookingFlowModal.tsx`) simulates UPI, Card, and EV Wallet transactions. To enable live Razorpay payments:
1. Create an order on your backend (`POST /api/payments/create-order`) using the official `razorpay` Node SDK with the calculated `amount * 100` (in paise).
2. Load `https://checkout.razorpay.com/v1/checkout.js` and initialize `new window.Razorpay({ key: import.meta.env.VITE_RAZORPAY_KEY_ID, order_id, handler })`.
3. In the `handler(response)` callback, verify the `razorpay_signature` on the server and call `bookingService.confirmBooking(holdId, response.razorpay_payment_id)`.
