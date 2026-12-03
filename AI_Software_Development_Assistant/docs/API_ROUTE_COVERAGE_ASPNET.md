# API route compatibility — Java → ASP.NET Core

Source-based comparison of HTTP verb and URL template (not behavioral equivalence).

| HTTP | Route |
|---|---|
| `POST` | `/api/admin/manage/projects` |
| `DELETE` | `/api/admin/manage/projects/{id}` |
| `PUT` | `/api/admin/manage/projects/{id}` |
| `GET` | `/api/admin/manage/projects/{id}/team` |
| `POST` | `/api/admin/manage/projects/{id}/team` |
| `DELETE` | `/api/admin/manage/projects/{id}/team/{userId}` |
| `POST` | `/api/admin/manage/users` |
| `DELETE` | `/api/admin/manage/users/{id}` |
| `PUT` | `/api/admin/manage/users/{id}` |
| `GET` | `/api/admin/overview` |
| `GET` | `/api/admin/projects` |
| `GET` | `/api/admin/users` |
| `GET` | `/api/admin/users/{id}/projects` |
| `PUT` | `/api/admin/users/{id}/role` |
| `GET` | `/api/ai/status` |
| `POST` | `/api/auth/login` |
| `POST` | `/api/auth/register` |
| `POST` | `/api/auth/resend-otp` |
| `POST` | `/api/auth/verify-email` |
| `GET` | `/api/health` |
| `GET` | `/api/me` |
| `GET` | `/api/projects` |
| `POST` | `/api/projects` |
| `GET` | `/api/projects/{id}` |
| `PUT` | `/api/projects/{id}` |
| `GET` | `/api/projects/{id}/members` |
| `POST` | `/api/projects/{id}/members` |
| `DELETE` | `/api/projects/{id}/members/{userId}` |
| `PUT` | `/api/projects/{id}/members/{userId}/role` |
| `POST` | `/api/projects/{projectId}/chat` |
| `GET` | `/api/projects/{projectId}/criteria` |
| `PUT` | `/api/projects/{projectId}/criteria/{id}/verification` |
| `GET` | `/api/projects/{projectId}/documents` |
| `POST` | `/api/projects/{projectId}/documents` |
| `DELETE` | `/api/projects/{projectId}/documents/{id}` |
| `POST` | `/api/projects/{projectId}/official-sources/discover` |
| `POST` | `/api/projects/{projectId}/official-sources/import` |
| `POST` | `/api/projects/{projectId}/official-sources/import-url` |
| `POST` | `/api/projects/{projectId}/official-sources/search` |
| `GET` | `/api/projects/{projectId}/requirements` |
| `POST` | `/api/projects/{projectId}/requirements` |
| `GET` | `/api/projects/{projectId}/requirements/conflicts` |
| `PUT` | `/api/projects/{projectId}/requirements/conflicts/{id}` |
| `POST` | `/api/projects/{projectId}/requirements/scan-conflicts` |
| `DELETE` | `/api/projects/{projectId}/requirements/{id}` |
| `PUT` | `/api/projects/{projectId}/requirements/{id}` |
| `POST` | `/api/projects/{projectId}/requirements/{id}/analyze` |
| `POST` | `/api/projects/{projectId}/requirements/{id}/apply-change/{reportId}` |
| `POST` | `/api/projects/{projectId}/requirements/{id}/generate-stories` |
| `GET` | `/api/projects/{projectId}/requirements/{id}/impact-reports` |
| `POST` | `/api/projects/{projectId}/requirements/{id}/simulate-change` |
| `GET` | `/api/projects/{projectId}/requirements/{id}/versions` |
| `GET` | `/api/projects/{projectId}/sprints` |
| `POST` | `/api/projects/{projectId}/sprints` |
| `DELETE` | `/api/projects/{projectId}/sprints/{id}` |
| `PUT` | `/api/projects/{projectId}/sprints/{id}` |
| `GET` | `/api/projects/{projectId}/stories` |
| `POST` | `/api/projects/{projectId}/stories` |
| `DELETE` | `/api/projects/{projectId}/stories/{id}` |
| `POST` | `/api/projects/{projectId}/stories/{id}/generate-criteria` |
| `GET` | `/api/projects/{projectId}/tasks` |
| `POST` | `/api/projects/{projectId}/tasks` |
| `DELETE` | `/api/projects/{projectId}/tasks/{id}` |
| `PUT` | `/api/projects/{projectId}/tasks/{id}` |
| `GET` | `/api/projects/{projectId}/traceability` |

**65 route definitions matched.**

Static lexical and punctuation checks passed for 17 C# files.

**Important:** No .NET SDK is installed in this environment. `dotnet build`, integration tests, runtime validation, and production hosting have NOT been completed. Run the publish/test scripts on Windows first.
