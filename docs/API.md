# REST API Documentation

Base URL: `http://localhost:5000/api`

All authenticated endpoints require header: `Authorization: Bearer <token>`

---

## Authentication

### POST /auth/register
Register a new patient account.

```json
{
  "email": "patient@example.com",
  "password": "Password@123",
  "role": "patient",
  "hospitalId": "uuid",
  "profile": {
    "firstName": "John",
    "lastName": "Doe",
    "age": 30,
    "gender": "male",
    "phone": "+91-9876543210",
    "address": "123 Main St",
    "bloodGroup": "B+",
    "medicalHistory": "None"
  }
}
```

### POST /auth/login
```json
{
  "email": "patient@demo.com",
  "password": "Password@123",
  "role": "patient"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "token": "jwt-token",
    "user": { "id": "uuid", "email": "...", "role": "patient", "profile": {} }
  }
}
```

### GET /auth/me
Get current authenticated user profile.

### POST /auth/change-password
```json
{ "currentPassword": "...", "newPassword": "..." }
```

---

## Public Endpoints

### GET /hospitals
List active hospitals.

### GET /specializations
List all medical specializations.

### GET /doctors
Query params: `search`, `specialization`, `page`, `limit`

### GET /doctors/:id
Get doctor details with schedule and reviews.

### GET /doctors/:doctorId/slots?date=2026-08-10
Get available appointment slots for a date.

---

## Appointments (Patient)

### POST /appointments
Book an appointment.
```json
{
  "doctorId": "uuid",
  "appointmentDate": "2026-08-10",
  "appointmentTime": "11:00:00",
  "type": "online",
  "notes": "Optional"
}
```

### GET /appointments/my?status=upcoming|past&page=1&limit=10

### PATCH /appointments/:id/cancel
```json
{ "reason": "Not available" }
```

### PATCH /appointments/:id/reschedule
```json
{ "appointmentDate": "2026-08-11", "appointmentTime": "14:00:00" }
```

---

## Live Queue

### GET /queue/live?date=2026-08-10
Get patient's live queue status for today.

**Response:**
```json
{
  "success": true,
  "data": {
    "doctorName": "Dr. John Smith",
    "queueNumber": 10,
    "currentServing": 8,
    "estimatedWaitMinutes": 24,
    "expectedTime": "2026-08-10T13:24:00Z",
    "progress": 80,
    "isPaused": false
  }
}
```

---

## Doctor Endpoints

### GET /doctor/dashboard
Overview stats + live queue.

### GET /doctor/queue?date=2026-08-10

### POST /doctor/queue/call-next
Advance queue to next patient.

### POST /doctor/queue/complete
```json
{ "appointmentId": "uuid" }
```

### POST /doctor/queue/skip
```json
{ "appointmentId": "uuid" }
```

### POST /doctor/queue/pause
```json
{ "reason": "Emergency break" }
```

### POST /doctor/queue/resume

### PUT /doctor/schedule
```json
{
  "schedules": [{
    "dayOfWeek": 1,
    "isWorking": true,
    "morningStart": "09:00",
    "morningEnd": "13:00",
    "lunchStart": "13:00",
    "lunchEnd": "14:00",
    "eveningStart": "14:00",
    "eveningEnd": "18:00"
  }]
}
```

### GET /doctor/patients/:patientId/history

### POST /doctor/prescriptions
```json
{
  "appointmentId": "uuid",
  "patientId": "uuid",
  "instructions": "Take with food",
  "medicines": [{
    "name": "Paracetamol",
    "dosage": "500mg",
    "morning": true,
    "afternoon": false,
    "night": true,
    "days": 5,
    "instructions": "After meals"
  }]
}
```

---

## Reception Endpoints

### POST /reception/walk-in
```json
{
  "patientId": "uuid",
  "doctorId": "uuid",
  "appointmentDate": "2026-08-10",
  "appointmentTime": "10:30:00"
}
```

### GET /reception/patients/search?q=raj

### POST /reception/payments
```json
{
  "invoiceId": "uuid",
  "amount": 500,
  "paymentMethod": "cash",
  "transactionId": "optional"
}
```

---

## Admin Endpoints

### GET /admin/dashboard
Hospital-wide statistics and chart data.

---

## Shared Endpoints

### GET /search?q=john
Global search across doctors, patients, appointments.

### GET /calendar?startDate=2026-08-01&endDate=2026-08-31

### GET /prescriptions
List prescriptions for the authenticated patient (or doctor viewing a patient).

### GET /prescriptions/:id/pdf
Download prescription as PDF. Returns `application/pdf` stream.

Roles: `patient`, `doctor`, `receptionist`

---

## WebSocket API

**Endpoint:** `ws://localhost:5000/ws?token=<JWT>`

### Connection
Connect with JWT token as query parameter. Used for real-time queue updates.

### Subscribe
```json
{
  "type": "subscribe",
  "channel": "queue",
  "doctorId": "uuid (optional for doctors)",
  "date": "2026-08-10"
}
```

### Server Messages

**Doctor queue update:**
```json
{
  "type": "queue:doctor",
  "channel": "queue:doctor:{doctorId}:{date}",
  "data": { "session": {}, "queue": [] }
}
```

**Patient queue update:**
```json
{
  "type": "queue:patient",
  "channel": "queue:patient:{patientId}:{date}",
  "data": {
    "queueNumber": 10,
    "currentServing": 8,
    "estimatedWaitMinutes": 24,
    "expectedTime": "..."
  }
}
```

Queue broadcasts are triggered automatically when doctors call next, complete, skip, pause, or resume patients.

### GET /invoices
### GET /notifications?page=1&limit=20&unreadOnly=true
### PATCH /notifications/:id/read
### PATCH /profile (Patient profile update)
### POST /reviews
```json
{ "doctorId": "uuid", "appointmentId": "uuid", "rating": 5, "comment": "Great doctor" }
```

---

## Error Responses

```json
{
  "success": false,
  "message": "Error description"
}
```

| Status | Meaning |
|--------|---------|
| 400 | Bad request / validation error |
| 401 | Unauthorized |
| 403 | Forbidden (wrong role) |
| 404 | Not found |
| 409 | Conflict (duplicate) |
| 500 | Server error |
