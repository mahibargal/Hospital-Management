# Database ER Diagram

## Entity Relationship Overview

```mermaid
erDiagram
    hospitals ||--o{ users : has
    hospitals ||--o{ departments : has
    hospitals ||--o{ doctors : employs
    hospitals ||--o{ patients : registers
    hospitals ||--o{ appointments : schedules
    hospitals ||--o{ invoices : bills
    hospitals ||--o{ loyalty_rules : defines
    hospitals ||--o{ announcements : publishes

    users ||--o| doctors : "is"
    users ||--o| patients : "is"
    users ||--o| receptionists : "is"
    users ||--o| admins : "is"
    users ||--o{ notifications : receives
    users ||--o{ audit_logs : performs

    doctors ||--o{ doctor_schedules : has
    doctors ||--o{ doctor_breaks : takes
    doctors ||--o{ appointments : attends
    doctors ||--o{ queue_sessions : manages
    doctors ||--o{ visits : conducts
    doctors ||--o{ prescriptions : writes
    doctors ||--o{ reviews : receives
    doctors ||--o{ loyalty_rules : configures
    doctors }o--|| specializations : specializes
    doctors }o--|| departments : belongs_to

    patients ||--o{ appointments : books
    patients ||--o{ visits : has
    patients ||--o{ prescriptions : receives
    patients ||--o{ invoices : pays
    patients ||--o{ reviews : writes
    patients ||--o{ favorite_doctors : favorites
    patients ||--o{ medical_documents : uploads

    appointments ||--o| visits : generates
    appointments ||--o| prescriptions : may_have
    appointments ||--o| invoices : may_have
    appointments }o--|| queue_sessions : "tracked_in"

    visits ||--o{ prescriptions : includes

    prescriptions ||--o{ prescription_medicines : contains

    invoices ||--o{ payments : has

    hospitals {
        uuid id PK
        string name
        string slug UK
        text address
        jsonb settings
        boolean is_active
    }

    users {
        uuid id PK
        uuid hospital_id FK
        string email
        string password_hash
        enum role
        boolean is_active
    }

    doctors {
        uuid id PK
        uuid user_id FK UK
        uuid hospital_id FK
        uuid specialization_id FK
        string first_name
        string last_name
        decimal consultation_fee
        int slot_duration
        int avg_consultation_minutes
        decimal rating
    }

    patients {
        uuid id PK
        uuid user_id FK UK
        uuid hospital_id FK
        string first_name
        string last_name
        int visit_count
        int loyalty_tier
    }

    appointments {
        uuid id PK
        uuid patient_id FK
        uuid doctor_id FK
        date appointment_date
        time appointment_time
        enum status
        int queue_number
        timestamptz estimated_time
        int consultation_minutes
    }

    queue_sessions {
        uuid id PK
        uuid doctor_id FK
        date session_date
        int current_serving
        boolean is_paused
        int avg_consultation_minutes
    }

    prescriptions {
        uuid id PK
        uuid patient_id FK
        uuid doctor_id FK
        uuid visit_id FK
        text instructions
    }

    prescription_medicines {
        uuid id PK
        uuid prescription_id FK
        string medicine_name
        string dosage
        boolean morning
        boolean afternoon
        boolean night
        int days
    }

    invoices {
        uuid id PK
        uuid patient_id FK
        string invoice_number UK
        decimal subtotal
        decimal discount_amount
        decimal total_amount
        enum status
    }

    loyalty_rules {
        uuid id PK
        uuid hospital_id FK
        uuid doctor_id FK
        int visit_threshold
        decimal discount_percent
    }

    notifications {
        uuid id PK
        uuid user_id FK
        string type
        string title
        enum channel
        boolean is_read
    }
```

## Core Tables (24)

| Table | Purpose |
|-------|---------|
| `hospitals` | Multi-hospital support |
| `users` | Authentication & roles |
| `admins` | Admin profiles |
| `doctors` | Doctor profiles & settings |
| `patients` | Patient profiles & visit count |
| `receptionists` | Reception staff |
| `departments` | Hospital departments |
| `specializations` | Medical specializations |
| `doctor_schedules` | Weekly working hours |
| `doctor_breaks` | Vacations, holidays, breaks |
| `appointments` | Bookings with queue numbers |
| `queue_sessions` | Daily live queue state |
| `visits` | Completed consultation records |
| `prescriptions` | Prescription headers |
| `prescription_medicines` | Medicine line items |
| `medical_documents` | Uploaded documents |
| `loyalty_rules` | Visit-based discounts |
| `invoices` | Billing records |
| `payments` | Payment transactions |
| `reviews` | Doctor ratings |
| `favorite_doctors` | Patient favorites |
| `notifications` | Multi-channel alerts |
| `announcements` | Hospital announcements |
| `audit_logs` | System audit trail |

## Queue Algorithm

1. Patient books → assigned next `queue_number` for doctor+date
2. ETA = `(queue_number - current_serving - 1) × avg_consultation_minutes`
3. Doctor completes patient → `current_serving++`, rolling average updated
4. All waiting patients' ETAs recalculated
5. Notifications sent on significant ETA changes

## Loyalty Discount Logic

```
IF patient.visit_count >= rule.visit_threshold
  APPLY highest matching discount_percent to invoice
```

Example: 5 visits → 10% off, 10 visits → 20% off

## Indexes

Optimized indexes on:
- `users(email)`, `users(role)`
- `appointments(doctor_id, appointment_date)`
- `appointments(patient_id)`, `appointments(status)`
- `queue_sessions(doctor_id, session_date)`
- `notifications(user_id, is_read)`

## Scalability Notes

- `hospital_id` on all tenant-scoped tables enables multi-hospital
- Connection pooling (max 20) for PostgreSQL
- Queue recalculation is O(n) per doctor per day — acceptable for thousands of daily patients
- Future: Redis for real-time queue pub/sub, read replicas for analytics
