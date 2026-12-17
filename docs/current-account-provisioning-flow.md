# Current account & fleet provisioning flow (as-built, Sep 2026)

**Sep 27 — UI smoke test:** the backoffice (fleet-manager) side passed in the real UI; mobile driver side still in progress. Results and two findings (join-link UX, Supabase email rate limit) in `docs/ui-smoke-test-fleet-onboarding.md`.

**Updated Sep 18** — the self-serve fleet-manager door discussed below now
exists (migration `0023_fleet_self_serve_signup.sql`), built and smoke-
tested against the live project the same day. `docs/account-fleet-
routing.png`/`.svg` (linked from the Sep 15 session) still show the *old*
picture only — treat those as historical, not current; this file is now
the accurate one. Superseded content: the "no self-serve fleet flow exists
yet" line below, and the old assumption that `/support` (ticket queue,
lookup, and now also fleet review) lives inside `callusta-backoffice` — that
whole portal was pulled out Sep 18 to become its own app/line later
(archived at `docs/archive/callusta-backoffice-support-portal`, not deleted).
Until that app exists, fleet review/approve/reject/block is a manual
Supabase Studio operation using `fleets.status`/`rejection_count`, same as
every other admin-only action today.

```mermaid
graph TB
    subgraph SelfServeApp["Self-serve — callusta-app AuthScreen"]
        SIGNUP["User signs up<br/>supabase.auth.signUp()<br/>role in metadata"]
        SIGNUP -->|"role: driver"| DRV["profiles row created<br/>role = driver<br/>(handle_new_user trigger)"]
        SIGNUP -->|"role: mechanic"| MECH["profiles row + mechanic_profiles row"]
        SIGNUP -->|"role: towing_company"| TOW["profiles row + towing_company_profiles row"]
        SIGNUP -.->|"role: fleet_manager / support_agent / admin"| BLOCKED["❌ still blocked server-side<br/>allowlist in handle_new_user<br/>only driver/mechanic/towing_company"]
    end

    subgraph SelfServeFleet["Self-serve — callusta-backoffice (NEW, Sep 18)"]
        FMSIGNUP["Fleet manager signs up<br/>/signup → /create-fleet<br/>company info + payment method"]
        FMSIGNUP -->|"create_fleet_self_serve()"| NEWFLEET["fleets row created<br/>status = 'pending'<br/>caller promoted to fleet_manager,<br/>atomically, via a narrow<br/>trigger-guard bypass"]
        INVITE["Fleet manager generates<br/>a driver join-link<br/>(create_fleet_invite)"]
        NEWFLEET --> INVITE
        JOIN["Driver taps link, signs up<br/>in callusta-app, redeems it<br/>(redeem_fleet_invite)"]
        INVITE --> JOIN
        JOIN -->|"profiles.fleet_id set —<br/>works even while fleet is<br/>still 'pending', setup ≠ usage"| DRV
    end

    subgraph ManualOnly["Admin-only — no UI yet, direct SQL against Supabase"]
        YOU["You, running SQL<br/>in Supabase Studio"]
        YOU -->|"update fleets set status='approved'/'blocked'"| APPROVE["fleet reviewed —<br/>only now can its drivers<br/>actually request a job"]
        YOU -->|"update profiles set role='support_agent'/'admin'"| SA["support_agent / admin<br/>account created"]
        YOU -->|"update profiles set role='fleet_manager' (legacy path)"| FM["still possible by hand,<br/>e.g. a contract-signed fleet<br/>onboarded off-platform"]
    end

    subgraph Guard["DB-level guards (already built)"]
        G1["prevent_profiles_self_privilege_escalation<br/>(0003, extended 0023) — no client can<br/>self-elevate, except the two narrow,<br/>function-scoped RPCs above"]
        G2["prevent_fleet_gate_bypass<br/>(0015) — only fleet_manager/support_agent/admin<br/>can advance a job out of a pending-fleet gate"]
        G3["prevent_unapproved_fleet_job_request<br/>(0023, NEW) — a fleet-linked driver can't<br/>request a job while their fleet is<br/>pending/blocked; joining/setup stays open"]
    end

    NEWFLEET -.-> G3
    APPROVE -.-> G3
    FM -.-> G2

    style BLOCKED fill:#4a1420,stroke:#c0304a,color:#fff
    style ManualOnly fill:#3a2f10,stroke:#c08a20,color:#fff
    style SelfServeApp fill:#0f2f22,stroke:#2f9d6a,color:#fff
    style SelfServeFleet fill:#0f2f22,stroke:#2f9d6a,color:#fff
```

**Read on this:** the green boxes work today, hands-off, including the new
fleet-manager door. The amber box is what's still manual: promoting anyone
to `support_agent`/`admin` (an internal-staff action, deliberately not
self-service, unchanged), reviewing/approving/blocking a fleet (no UI yet
— the app that will eventually do this doesn't exist, see the Sep 18 note
above), and the legacy path of hand-granting `fleet_manager` for a fleet
onboarded off-platform (e.g. a contract-signed company support sets up
directly, rather than through self-serve signup). The red box is unchanged
— a client still can never self-elevate; the two new RPCs are narrow,
audited exceptions to that guard, not a weakening of it. `prevent_fleet_
gate_bypass` (advancing an in-flight job) and `prevent_unapproved_fleet_
job_request` (starting a new one) are two different guards for two
different moments — a `pending` fleet's driver can't do either; an
`approved` fleet's driver can do both, same as before.
