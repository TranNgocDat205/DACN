# DevPilot: Chuyển Backend Java Spring Boot sang ASP.NET Core

## Bản thực hiện hiện tại

Đã tạo **ASP.NET Core Web API .NET 10** trong `backend-aspnet/DevPilot.Api` và giữ thư mục `backend/` Spring Boot để so sánh/rollback. Giao diện React, URL API `/api`, SQL Server và FastAPI AI giữ nguyên.

### Các API được viết lại trong C#

- Auth: `POST /api/auth/register`, `verify-email`, `resend-otp`, `login`; `GET /api/me`, `/api/health`.
- JWT: chữ ký HMAC theo chiều dài key giống JJWT (HS256/HS384/HS512), issuer `devpilot`, hạn 24h; **vai trò ADMIN lấy lại từ SQL Server cho mỗi request**.
- Project: danh sách, tạo/sửa, phân quyền OWNER/MEMBER/VIEWER, mời/xóa thành viên.
- Requirement, Story, Criteria, Sprint, Task: các API CRUD và các luồng AI tạo story/criteria, phân tích Requirement.
- Documents/RAG: upload, xóa, tìm nguồn chính thống, import URL, AI Chat, AI status.
- Engineering Intelligence: conflict detector, change impact simulation, versioning, traceability, xác minh acceptance criteria.
- Admin: quản lý users, roles, projects, team; dashboard overview (thống kê, hoạt động theo ngày/tháng).

### Giới hạn: PHẢI KIỂM THỬ trước khi thay thế Java

- **Chưa chạy được `dotnet restore/build/test` trong môi trường tạo gói**, vì không có .NET SDK và không tải được NuGet. Đây là mã nguồn migration để **chạy thử**, KHÔNG PHẢI bản đã xác nhận tương đương toàn bộ hoặc sẵn sàng production.
- Dù các endpoint đã được port, **cần chạy regression test thực tế** để kiểm tra tương thích response, phân quyền và hoạt động ngoài luồng chuẩn.
- Cần kiểm tra EF Core mapping so với schema SQL thực tế do Hibernate tạo (tên cột, kiểu dữ liệu, indexes), đặc biệt với database đã có dữ liệu. Đối với database mới hoàn toàn, `Database__Initialize=true` sẽ dùng EF `EnsureCreated` tạo bảng. **Không bật với database chính**.
- FastAPI Python **không thể chạy trên RunASP.NET**; vẫn cần triển khai AI Service riêng (VPS/dịch vụ Python) qua HTTPS; `Ai__BaseUrl` trỏ tới đó và `Ai__InternalKey` phải trùng. AI API keys chỉ đặt trong service Python.
- SMTP OTP có thể bị hosting hạn chế cổng outbound. Phải test với SMTP provider thật.
- Dùng test database, tài khoản test và rotate lại các khóa đã từng công khai. Không upload `.env` hoặc `local.settings.ps1`.

## Chạy local (Windows, Visual Studio 2022 cập nhật hoặc .NET 10 SDK)

1. Tạo **database thử nghiệm riêng** trong SQL Server. Với một database trống hoàn toàn, đặt `Database__Initialize=true` chỉ cho lượt chạy đầu rồi đổi thành `false`.
2. `Copy-Item .\backend-aspnet\local.settings.example.ps1 .\backend-aspnet\local.settings.ps1`.
3. Điền `ConnectionStrings__DefaultConnection`, `Jwt__Secret`, `Mail__*`, `Ai__*` trong `local.settings.ps1`. Không commit file này.
4. Dừng Backend Java đang sử dụng cổng 8080.
5. Chạy `powershell -ExecutionPolicy Bypass -File .\scripts\Start-ASPNet-Backend.ps1`.
6. Kiểm tra `Invoke-RestMethod http://127.0.0.1:8080/api/health` → `{status:ok,service:backend}`.
7. Mở Frontend bằng `cd frontend; npm ci; npm run dev`; Vite proxy `/api` sang 8080 theo `vite.config.js`.
8. Test: đăng ký OTP → verify → đăng nhập lấy JWT → `GET /api/me` → tạo Project → phân quyền VIEWER/MEMBER → CRUD Task → AI Chat/RAG → Admin.

## Đăng RunASP.NET trên một website

MonsterASP.NET hỗ trợ React SPA + ASP.NET Core + MSSQL trên cùng website, theo tài liệu: https://help.monsterasp.net/websites/frameworks/react-aspnet-core

1. Trong RunASP.NET Control Panel, tạo database MSSQL thử nghiệm, xem connection string chính xác từ nhà cung cấp.
2. Trong website `devpilotai.runasp.net`, mở **Scripting**, chọn ASP.NET Core **.NET 10**, `InProcess`. Kiểm tra app pool bitness theo hướng dẫn hosting.
3. Đặt các biến `ConnectionStrings__DefaultConnection`, `Jwt__Secret`, `Jwt__Issuer`, `Mail__Host`, `Mail__Port`, `Mail__Username`, `Mail__Password`, `Mail__From`, `Ai__BaseUrl`, `Ai__InternalKey`. Không nhập password trong appsettings.json hoặc source.
4. Chạy `powershell -ExecutionPolicy Bypass -File .\scripts\Publish-RunAspNet-ASPNetCore.ps1` trên máy Windows có .NET SDK + Node.js. Script build React (API mặc định `/api`), copy `dist` vào `wwwroot`, `dotnet publish`, rồi ZIP toàn bộ publish output.
5. **Sao lưu website hiện tại trước**. Upload nội dung `DevPilot-ASPNetCore-RunAspNet-Publish.zip` vào `/wwwroot` website, trong đó có DLL, `web.config`, `wwwroot/index.html` và assets. **Không chỉ upload `frontend/dist` như trước.**
6. Truy cập `https://devpilotai.runasp.net/api/health` để kiểm tra API, rồi đăng nhập React trên cùng website. Nếu 500, xem hosting error logs/ASP.NET stdout log và đặt .NET runtime phù hợp.
7. AI cần một hostname HTTPS bên ngoài (không trỏ localhost ở server RunASP.NET), kiểm tra khả năng kết nối và cơ chế xác thực riêng.

## Checklist trước khi cut-over

- `dotnet restore`, `dotnet build -c Release` không lỗi.
- So sánh JSON response từ Java và ASP.NET trên **hai DB thử nghiệm tương đương**.
- Test endpoint `/auth/register` trước OTP không tạo `app_users`.
- Test 5 lần OTP sai, resend 60 giây, mail tới nhiều email.
- JWT 401 thiếu token; 403 khi USER gọi admin; VIEWER không thể ghi; role bị hạ có hiệu lực trên JWT cũ.
- Test toàn bộ chức năng AI/RAG và tài liệu; check SSE/timeout nếu dùng.
- Kiểm tra responsive và SPA refresh `/dashboard` không trả 404.
- Kiểm tra SQL Server trên RunASP có đủ bộ nhớ/dung lượng và kết nối SQL.

## Rollback

Giữ `backend/` Java và bản ZIP publish React cũ cho tới khi ASP.NET được test kỹ. Nếu lỗi, khôi phục release đã backup thay vì xóa database.
