# User Role Test Scripts

Use one dedicated test account for each role. Sign in at <https://call-usta-backoffice.callusta.workers.dev/login> with that account's own email and password. Never share passwords in the CSV or this document. These checks are intended for a test environment or dedicated test records; do not change real jobs, approvals, users, or locations.

## 1. Driver

**Account:** `driver` test account  
**Dashboard:** `/driver`

1. Sign in using the driver test account.
2. Open `/driver` directly.
3. Confirm the driver dashboard loads and only shows information assigned to this driver, such as their vehicle or job status.
4. Open `/mechanic`. Confirm access is denied or redirected.
5. Open `/towing`. Confirm access is denied or redirected.
6. Open `/fleet`. Confirm access is denied or redirected unless this test account is also explicitly assigned the fleet-manager role.
7. Open `/admin/users`. Confirm access is denied or redirected.
8. Sign out.

**Pass when:** The driver sees their own driver page and cannot access other role dashboards or the admin user directory.

## 2. Mechanic

**Account:** `mechanic` test account  
**Dashboard:** `/mechanic`

1. Sign in using the mechanic test account.
2. Open `/mechanic` directly.
3. Confirm the mechanic work area loads and shows only mechanic-appropriate requests or an understandable empty state.
4. Open `/driver`. Confirm access is denied or redirected.
5. Open `/towing`. Confirm access is denied or redirected unless the account was separately approved as a towing provider.
6. Open `/fleet`. Confirm access is denied or redirected.
7. Open `/admin/users`. Confirm access is denied or redirected.
8. Sign out.

**Pass when:** The mechanic can access the mechanic dashboard and cannot access other role dashboards or admin user management.

## 3. Towing company

**Account:** `towing_company` test account  
**Dashboard:** `/towing`

1. Sign in using the towing-company test account.
2. Open `/towing` directly.
3. Confirm the towing dashboard loads and only shows the company's permitted tow requests and vehicles, or an understandable empty state.
4. Open `/driver`. Confirm access is denied or redirected.
5. Open `/mechanic`. Confirm access is denied or redirected unless the account was separately approved as a mechanic.
6. Open `/fleet`. Confirm access is denied or redirected.
7. Open `/admin/users`. Confirm access is denied or redirected.
8. Sign out.

**Pass when:** The towing company can access its towing dashboard and cannot access other role dashboards or admin user management.

## 4. Fleet manager

**Account:** `fleet_manager` test account with a dedicated test fleet  
**Dashboard:** `/fleet`

1. Sign in using the fleet-manager test account.
2. Open `/fleet` directly.
3. Confirm the fleet dashboard loads. If the test fleet has sample data, check vehicles, map, jobs, approvals, and monthly spend. If not, confirm the page shows a clear empty state.
4. Confirm the page does not show another fleet's trucks, jobs, locations, approvals, or spending.
5. Open `/driver`, `/mechanic`, and `/towing`. Confirm each is denied or redirected unless the test account has also been deliberately assigned that role.
6. Open `/admin/users`. Confirm access is denied or redirected.
7. Sign out.

**Pass when:** The fleet manager sees only their own fleet and cannot open the admin directory. Do not approve or reject real jobs during the test.

## 5. Support agent

**Account:** `support_agent` test account  
**Dashboard:** `/admin/applications`

1. Sign in using the support-agent test account.
2. Open `/admin/applications` directly.
3. Confirm the application review page loads, or shows a clear empty state when there are no test applications.
4. Open `/admin/users`. Confirm access is denied or redirected.
5. If test applications are available, inspect one without approving or rejecting it. Confirm only the intended application details are visible.
6. Sign out.

**Pass when:** The support agent can review applications but cannot list users or manage roles and accounts.

## 6. Admin

**Account:** `admin` test account  
**Dashboard:** `/admin/users`

1. Sign in using the admin test account.
2. Open `/admin/users` directly.
3. Confirm the user directory loads and shows the available account roles and statuses. Search for a dedicated test user and try the role/status filters.
4. Confirm the admin can open `/admin/applications`.
5. On a disposable test account only, try a reversible role change. Confirm the updated role appears after refresh and an audit entry is recorded if shown by the UI.
6. On a disposable test account only, suspend the account, verify that account loses access, then restore it and verify access returns.
7. Check the UI's protection against removing your own admin access and against removing or demoting the last active admin. Do not confirm a destructive action to perform this check.
8. For a test account with linked business history, verify the interface explains that history is retained and account data is anonymized/disabled rather than business records being erased. Do not execute this action on a real user.
9. Permanent deletion is optional and irreversible. Only test it with a disposable account that has no linked business records, after reviewing the impact summary and confirmation. Otherwise skip it.
10. Sign out.

**Pass when:** Admin can list and search users and manage only disposable test accounts; role restrictions, last-admin protection, retention behavior, and audit records work as expected.

## Record the result

For every check, record `PASS`, `FAIL`, or `BLOCKED` in the CSV. Add a short note describing the page, message, or unexpected result. For `BLOCKED`, state what access or test data is missing. Do not include passwords, service-role keys, session tokens, or real customer location details.
