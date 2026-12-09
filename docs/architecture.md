# Employee Management System Architecture

## System overview

EMS is a full-stack employee management application with separate frontend and backend processes.

```mermaid
flowchart LR
    Browser["Web browser"]

    subgraph Client["React client (Vite)"]
        Routes["App routes and role guards"]
        Features["Feature pages and components"]
        Auth["Auth context"]
        API["Axios API service"]
    end

    subgraph Server["Express API"]
        Middleware["Security and auth middleware"]
        Routes["HTTP routes"]
        Controllers["Controllers"]
        Services["Domain services"]
        Models["Mongoose models"]
    end

    MongoDB[("MongoDB")]

    Browser --> Routes
    Routes --> Features
    Features --> Auth
    Features --> API
    Auth --> API
    API -->|"HTTP JSON + cookies"| Middleware
    Middleware --> Routes
    Routes --> Controllers
    Controllers --> Services
    Controllers --> Models
    Services --> Models
    Models --> MongoDB
```

## Runtime containers

| Container | Technology | Responsibility |
| --- | --- | --- |
| Web client | React 19, Vite, React Router, Axios | User interface, client-side routing, role guards, session state, and API calls |
| API | Node.js, Express | HTTP endpoints, validation, authentication, authorization, and domain operations |
| Database | MongoDB, Mongoose | Persistent users, employees, departments, leave, attendance, payroll, and settings |

The client runs on port `5173` by default. The API runs on port `5000` by default and exposes routes under `/api`. MongoDB is configured with `MONGODB_URI`.

## Complete workspace file map

```text
EMS/
|-- README.md                         Project setup, configuration, and API usage
|-- docs/
|   `-- architecture.md               System and source-code architecture
|-- .postman/
|   `-- resources.yaml               Postman workspace resource metadata
|-- postman/
|   |-- collections/
|   |   `-- EMS API/
|   |       |-- .resources/
|   |       |   `-- definition.yaml  Collection definition metadata
|   |       |-- Auth/                 Authentication request definitions
|   |       `-- Health/               Health request definition
|   |-- environments/
|   |   `-- EMS Local.environment.yaml Local API environment variables
|   `-- globals/
|       `-- workspace.globals.yaml   Shared Postman variables
|-- client/
|   |-- index.html                   HTML entry document
|   |-- package.json                 Client dependencies and npm scripts
|   |-- package-lock.json            Reproducible client dependency versions
|   |-- vite.config.js               Vite and Tailwind plugin configuration
|   |-- eslint.config.js             ESLint rules for JavaScript and JSX
|   |-- .env.example                Example client environment variables
|   |-- .env                        Local client environment variables
|   `-- src/
|       |-- main.jsx                 React DOM bootstrap
|       |-- app/
|       |   |-- App.jsx              Browser router and auth provider shell
|       |   `-- routes/
|       |       `-- AppRoutes.jsx    Page routes and role guards
|       |-- features/
|       |   |-- auth/                Authentication screens
|       |   |-- attendance/          Attendance pages, components, and API client
|       |   |-- dashboard/           Admin, HR, and employee dashboards
|       |   |-- departments/         Department pages, forms, and API client
|       |   |-- employees/           Employee pages, forms, and API client
|       |   |-- leaves/              Leave pages, components, and API client
|       |   |-- salary/              Salary and payroll screens and API client
|       |   `-- settings/            Profile and organization settings
|       |-- shared/
|       |   |-- components/          Reusable UI and route guards
|       |   |-- context/             Authentication React context
|       |   |-- hooks/               Shared React hooks
|       |   |-- layouts/             Shared dashboard layout
|       |   `-- services/
|       |       `-- api.js           Axios configuration, cookies, and CSRF
|       `-- styles/
|           `-- index.css            Tailwind/global application styles
`-- server/
    |-- server.js                    Express startup and route registration
    |-- package.json                 Server dependencies and npm scripts
    |-- package-lock.json            Reproducible server dependency versions
    |-- .env.example                 Example server environment variables
    |-- .env                         Local server secrets and configuration
    |-- config/
    |   `-- database.js             MongoDB connection
    |-- routes/                     HTTP route definitions
    |-- controllers/                HTTP use-case and response logic
    |-- middleware/                 Security and request middleware
    |-- models/                     Mongoose domain schemas
    |-- services/                   Attendance and payroll calculations
    |-- scripts/                    Account seeding scripts
    |-- utils/                      Auth, HTTP, and validation helpers
    `-- tests/                      Server unit and route tests
```

Dependency directories (`node_modules/`) and generated client output (`dist/`) are local/build artifacts and are not source modules. Environment files contain local secrets and should not be committed.

### Root and development files

| File or directory | Purpose |
| --- | --- |
| `README.md` | Project overview, installation, environment setup, running, testing, authentication, and API examples |
| `docs/architecture.md` | Technical representation of the system, source structure, models, security, and data flow |
| `.postman/resources.yaml` | Links local project resources to the Postman workspace |
| `postman/` | Versioned Postman collection, environment, and global variable definitions |
| `client/.env.example` | Template for the API URL and optional demo credentials |
| `client/.env` | Local client overrides; not required unless customization is needed |
| `server/.env.example` | Template for database, JWT, recovery, demo, organization, and CORS configuration |
| `server/.env` | Local server secrets and runtime configuration |

## Client architecture

The client follows a feature-oriented structure:

```text
client/src/
  app/          Application shell and route composition
  features/     Domain screens, components, and feature API clients
  shared/       Reusable layouts, guards, context, hooks, and HTTP configuration
  styles/       Global and application styles
```

### Feature modules

| Module | Main responsibility |
| --- | --- |
| `auth` | Login, password change, recovery, and authorization pages |
| `dashboard` | Admin, HR, and employee dashboards |
| `employees` | Employee listing, details, and administration |
| `departments` | Department management |
| `leaves` | Leave application, balances, cancellation, and review |
| `attendance` | Attendance entry, reports, policies, and employee records |
| `salary` | Salary structures, payroll, salary slips, and employee salary views |
| `settings` | Profile and organization settings |

The client uses `ProtectedRoute` and `RoleBasedRoute` to prevent unauthorized navigation. These guards complement, and do not replace, API authorization.

### Important client files

| File | Purpose |
| --- | --- |
| `client/index.html` | Browser HTML shell containing the React mount point |
| `client/src/main.jsx` | Enables React Strict Mode and mounts `App` |
| `client/src/app/App.jsx` | Installs `AuthProvider` and `BrowserRouter` |
| `client/src/app/routes/AppRoutes.jsx` | Defines public, protected, and role-specific routes |
| `client/src/shared/services/api.js` | Creates the Axios client, initializes CSRF, sends mutation headers, and handles unauthorized responses |
| `client/src/shared/context/AuthContext.jsx` | Loads/restores the session and exposes login, logout, password, profile, and recovery actions |
| `client/src/shared/context/authContext.js` | Defines and exports the React authentication context |
| `client/src/shared/hooks/useAuth.js` | Provides components with the authentication context |
| `client/src/shared/components/ProtectedRoute.jsx` | Redirects unauthenticated users to login |
| `client/src/shared/components/RoleBasedRoute.jsx` | Restricts a route to configured roles |
| `client/src/shared/layouts/AdminDashboardLayout.jsx` | Provides the authenticated navigation shell and sidebar |
| `client/src/shared/components/DashboardStatCard.jsx` | Reusable summary-card UI |
| `client/src/shared/components/LoadingState.jsx` | Shared loading display |
| `client/src/styles/index.css` | Tailwind and global visual styles |
| `client/vite.config.js` | Enables React and Tailwind in Vite |
| `client/eslint.config.js` | Configures JavaScript/JSX lint rules |
| `client/package.json` | Defines React, Vite, Axios, Tailwind, and lint/build scripts |

### Client feature files

| Area | Files and purpose |
| --- | --- |
| Auth | `LoginPage`, `ChangePasswordPage`, `AdminPasswordRecoveryPage`, and `UnauthorizedPage` implement account entry, password changes, recovery, and denied access |
| Dashboard | `AdminDashboardPage`, `HRDashboardPage`, and `EmployeeDashboardPage` provide role-specific dashboard views |
| Departments | `DepartmentsPage` and `DepartmentForm` list, filter, create, edit, and delete departments; `departmentApi.js` calls the department endpoints |
| Employees | `EmployeeManagementPage` and `EmployeeDetailsPage` list and manage employees; `EmployeeForm` creates or edits records; `employeeApi.js` handles the API calls |
| Leaves | Apply/list pages and management pages use `LeaveApplicationForm`, balance cards, details modal, status badge, and `leaveApi.js` |
| Attendance | Management, reporting, settings, and self-service pages use tables, status badges, summary cards, check-in/out, manual entry, and `attendanceApi.js` |
| Salary | Management, payroll, and self-service pages use salary structure and payroll forms, tables, details/modals, salary-slip rendering, and `salaryApi.js` |
| Settings | `SettingsPage`/`AccountPage` compose profile, security, organization, leave-policy, notification, preference, and feedback settings |

## Server architecture

The API uses a conventional layered request path:

```mermaid
flowchart LR
    Request["HTTP request"]
    Security["Helmet, CORS, JSON parser, cookies"]
    Auth["authenticate"]
    Password["requirePasswordChangeComplete"]
    Role["authorizeRoles"]
    CSRF["verifyCsrf for mutations"]
    Route["Route handler"]
    Controller["Controller"]
    Service["Domain service"]
    Model["Mongoose model"]
    Response["HTTP response envelope"]

    Request --> Security --> Auth --> Password --> Role --> CSRF --> Route --> Controller
    Controller --> Service
    Controller --> Model
    Service --> Model
    Controller --> Response
```

The directories separate each server concern:

| Directory | Responsibility |
| --- | --- |
| `config/` | MongoDB connection setup |
| `routes/` | Route registration and middleware composition |
| `controllers/` | Request validation, use-case orchestration, and response construction |
| `services/` | Reusable attendance and salary calculations |
| `models/` | Mongoose schemas and persistence behavior |
| `middleware/` | Authentication, role checks, password-change enforcement, CSRF, and errors |
| `utils/` | Shared auth, HTTP, validation, and formatting helpers |
| `scripts/` | Admin and demo account seeding |
| `tests/` | Node test suite for controllers, middleware, routes, and calculations |

### Important server files

| File | Purpose |
| --- | --- |
| `server/server.js` | Loads environment variables, configures Express middleware, registers API routers, connects to MongoDB, and starts the listener |
| `server/config/database.js` | Disables retryable writes for MongoDB compatibility and opens the Mongoose connection |
| `server/middleware/authMiddleware.js` | Verifies JWT cookies, active accounts, token versions, demo restrictions, roles, password-change state, and CSRF |
| `server/middleware/errorHandler.js` | Converts unknown routes and thrown application errors into standard API errors |
| `server/utils/auth.js` | JWT creation/verification, auth and CSRF cookies, password helpers, and public-user conversion |
| `server/utils/http.js` | Standard success and error response helpers |
| `server/utils/validation.js` | Shared roles and input-validation rules |
| `server/services/attendanceCalculator.js` | Calculates attendance totals and attendance-policy outcomes |
| `server/services/salaryCalculator.js` | Calculates salary and payroll values |
| `server/scripts/seedAdmin.js` | Creates the initial configured Admin account safely |
| `server/scripts/seedDemo.js` | Creates or refreshes the local demo Employee account |
| `server/package.json` | Defines Express, Mongoose, JWT, security, PDF, test, and development scripts |

### Server routes and controllers

| Route file | Controller file | Purpose |
| --- | --- | --- |
| `routes/healthRoutes.js` | `controllers/healthController.js` | Reports API and database health |
| `routes/authRoutes.js` | `controllers/authController.js` | CSRF, login, logout, current user, password change, and Admin recovery |
| `routes/adminRoutes.js` | `controllers/adminDashboardController.js` | Admin dashboard aggregates |
| `routes/departmentRoutes.js` | `controllers/departmentController.js` | Department CRUD, filtering, counts, and department heads |
| `routes/employeeRoutes.js` | `controllers/employeeController.js` | Employee CRUD and employee statistics |
| `routes/leaveRoutes.js` | `controllers/leaveController.js` | Employee leave requests, balances, cancellation, and HR/Admin review |
| `routes/leavePolicyRoutes.js` | `controllers/leaveController.js` | Leave-policy management when exposed through the leave module |
| `routes/attendanceRoutes.js` | `controllers/attendanceController.js` | Attendance records, reports, check-in/out, and policy operations |
| `routes/salaryRoutes.js` | `controllers/salaryController.js` | Salary structures, payroll, self-service salary views, and salary slips |
| `routes/settingsRoutes.js` | `controllers/settingsController.js` | Profile and organization settings |

### Server models

| Model | Purpose |
| --- | --- |
| `User.js` | Login credentials, role, account status, password-change flag, demo identity, and session token version |
| `Employee.js` | Employment information and the relationship to a User and Department |
| `Department.js` | Department identity and organizational metadata |
| `Attendance.js` | Individual attendance records |
| `AttendancePolicy.js` | Working-time, overtime, or attendance policy configuration |
| `Leave.js` | Employee leave applications and review state |
| `LeavePolicy.js` | Leave eligibility and balance policy configuration |
| `SalaryStructure.js` | Employee recurring pay and deductions structure |
| `MonthlyPayroll.js` | A calculated payroll period for an employee |
| `OrganizationSettings.js` | Organization-wide system and display configuration |

### Server tests

| Test file | Coverage |
| --- | --- |
| `authController.test.js` | Login, logout, password change, and auth responses |
| `authMiddleware.test.js` | JWT, role, password-change, demo, and CSRF middleware |
| `adminDashboard.test.js` | Admin dashboard aggregation |
| `adminRecovery.test.js` | Configured Admin password recovery |
| `departmentRoutes.test.js` | Department route behavior |
| `employeeRoutes.test.js` | Employee route behavior |
| `leaveRoutes.test.js` | Leave application and review behavior |
| `attendanceRoutes.test.js` | Attendance route behavior |
| `salaryRoutes.test.js` | Salary and payroll route behavior |
| `settingsRoutes.test.js` | Profile and settings route behavior |
| `attendanceCalculator.test.js` | Attendance calculation edge cases |
| `salaryCalculator.test.js` | Payroll calculation edge cases |

### Postman files

| File or directory | Purpose |
| --- | --- |
| `.postman/resources.yaml` | Postman workspace metadata |
| `postman/collections/EMS API/.resources/definition.yaml` | Collection definition metadata |
| `postman/collections/EMS API/Auth/*.request.yaml` | CSRF, login, current-user, logout, and password-change requests |
| `postman/collections/EMS API/Health/Get Health.request.yaml` | API health request |
| `postman/environments/EMS Local.environment.yaml` | Local API URL and environment values |
| `postman/globals/workspace.globals.yaml` | Shared workspace variables |

## Authentication and security

Authentication uses a signed JWT stored in an `HttpOnly` cookie scoped to `/api`. The client does not store the JWT in browser local storage.

```mermaid
sequenceDiagram
    participant B as Browser
    participant C as React client
    participant A as Express API
    participant M as MongoDB

    C->>A: GET /api/auth/csrf
    A-->>C: CSRF cookie and in-memory token
    B->>C: Submit login
    C->>A: POST /api/auth/login with CSRF header
    A->>M: Find and validate user
    M-->>A: User
    A-->>C: HttpOnly session cookie + public user

    C->>A: Protected request with cookies
    A->>A: Verify JWT and CSRF for mutations
    A->>M: Read or write domain data
    M-->>A: Data
    A-->>C: Standard success or error envelope
```

Additional security rules:

- Mutating requests use CSRF validation in addition to authentication.
- Protected routes require an active user and a matching token version.
- Role middleware allows only `Admin`, `HR`, or `Employee` as required by the endpoint.
- Users with `mustChangePassword` cannot use protected resources until the password is changed.
- The demo account is explicitly blocked from create, update, delete, and password-change mutations.
- Error and success responses use the shared API envelope formats.

## Domain model

```mermaid
erDiagram
    USER ||--o| EMPLOYEE : "may have profile"
    DEPARTMENT ||--o{ EMPLOYEE : "contains"
    EMPLOYEE ||--o{ ATTENDANCE : "records"
    EMPLOYEE ||--o{ LEAVE : "requests"
    EMPLOYEE ||--o{ MONTHLY_PAYROLL : "receives"
    EMPLOYEE ||--o| SALARY_STRUCTURE : "assigned"
    ORGANIZATION_SETTINGS ||--|| ORGANIZATION_SETTINGS : "single configuration"
```

Core persistence models:

- `User`: credentials, role, status, password-change state, and token version
- `Employee`: employment profile and department relationship
- `Department`: organizational grouping and department metadata
- `Attendance` and `AttendancePolicy`: daily records and working-time rules
- `Leave` and `LeavePolicy`: requests, balances, and approval rules
- `SalaryStructure` and `MonthlyPayroll`: compensation and monthly payroll records
- `OrganizationSettings`: organization-wide configuration

## API and role boundaries

| Area | Primary API prefix | Typical access |
| --- | --- | --- |
| Health | `/api/health` | Public |
| Authentication | `/api/auth` | Public auth; protected session operations |
| Admin dashboard | `/api/admin` | Admin |
| Departments | `/api/departments` | Authenticated reads; Admin writes |
| Employees | `/api/employees` | Admin |
| Leaves | `/api/leaves`, `/api/leave-policies` | Employee self-service; Admin/HR review and administration |
| Attendance | `/api/attendance` | Admin/HR management; Employee own records where supported |
| Salaries/payroll | `/api/salaries` | Admin/HR management; Employee own salary where supported |
| Settings | `/api/settings` | Authenticated profile; authorized organization settings |

## Data flow example

For an employee leave request:

1. React Router renders the employee leave page.
2. The leave API client sends an Axios request with credentials and the CSRF header.
3. Express authenticates the JWT cookie and verifies the active user and password state.
4. Role middleware allows only the `Employee` role for creation.
5. CSRF middleware compares the cookie and header tokens.
6. The leave controller validates the request and delegates persistence to the `Leave` model.
7. MongoDB stores the leave and the API returns the shared success envelope.

## Operational boundaries

- Frontend and backend dependencies are installed and run independently.
- The API and client communicate through HTTP and a configurable `VITE_API_URL`.
- Postman collections and environment files provide local API exploration.
- Node test scripts exercise server behavior; Vite build and ESLint validate the client.
