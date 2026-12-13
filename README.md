# Chat App VDT

Ứng dụng chat nhóm thời gian thực (real-time) chạy trên web, gồm hai phần tách biệt:

- **Backend** (`backend/`) — REST API + Socket.IO server, xác thực bằng JWT.
- **Frontend** (`frontend/`) — giao diện React (SPA) kết nối tới backend qua HTTP và WebSocket.

Người dùng có thể đăng ký/đăng nhập, tạo nhóm chat, tham gia nhóm, gửi tin nhắn văn bản hoặc đính kèm tệp, và thấy tin nhắn/trạng thái online của nhóm được cập nhật ngay lập tức.

## Tính năng chính

- Đăng ký, đăng nhập bằng username/mật khẩu; mật khẩu được hash bằng bcrypt, phiên làm việc dùng JWT (gửi qua header `Authorization` hoặc cookie).
- Quản lý nhóm chat: tạo nhóm, đổi tên/avatar, thêm – xoá thành viên, phân quyền `host` / `member`, xoá nhóm.
- Gửi và tải tin nhắn theo nhóm (có phân trang).
- Upload và quản lý tệp: avatar người dùng, avatar nhóm và tệp đính kèm trong tin nhắn (multer).
- Cập nhật thời gian thực qua Socket.IO: tin nhắn mới, thành viên mới, nhóm mới, nhóm bị xoá, trạng thái online/offline của nhóm.
- Thông báo (toast) và xử lý lỗi API phía client; quản lý state bằng Zustand, data fetching bằng TanStack Query.

## Công nghệ sử dụng

| Thành phần | Công nghệ |
| --- | --- |
| Backend | Node.js, TypeScript, Express 5, Socket.IO, MySQL (`mysql2`), JWT, bcrypt, multer, zod |
| Frontend | React 19, TypeScript, Vite, React Router 7, TanStack Query, React Hook Form + zod, Zustand, Socket.IO Client |
| Cơ sở dữ liệu | MySQL |

## Cấu trúc thư mục

```
chat-app-vdt/
├── backend/
│   └── src/
│       ├── app.ts, server.ts, socket.ts   # khởi tạo Express, HTTP server và Socket.IO
│       ├── configs/                        # cấu hình kết nối MySQL (pool)
│       ├── lib/                            # tiện ích dùng chung: jwt, hash, sql, file
│       ├── modules/                        # các module nghiệp vụ
│       │   ├── auth/                       # đăng ký, đăng nhập, middleware xác thực
│       │   ├── user/                       # thông tin người dùng
│       │   ├── group/                      # nhóm chat + socket rooms
│       │   ├── message/                    # tin nhắn
│       │   ├── file/                       # upload / quản lý tệp
│       │   └── socket/                     # quản lý socket theo userId
│       └── shared/                         # kiểu dữ liệu và định nghĩa chung
└── frontend/
    └── src/
        ├── pages/                          # Login, Register, Chat
        ├── features/                       # auth, chat, file, user, socket (api, hooks, components)
        ├── stores/                         # Zustand stores (auth, chat, user, toast)
        ├── shared/                         # component dùng chung (Loader, Toast), types, constants
        ├── lib/                            # wrapper fetch, helper form
        └── utils/                          # helper file, thời gian
```

Mỗi module backend được tổ chức theo luồng **routes → controller → service → repository**, trong đó repository làm việc trực tiếp với MySQL và trả về kiểu `RepoResult` (thành công kèm `data` hoặc thất bại kèm `code`) để lớp service/controller ánh xạ sang HTTP response.

## Yêu cầu môi trường

- Node.js 20+ (khuyến nghị bản LTS mới)
- MySQL 8+
- npm

## Cài đặt và chạy

### 1. Backend

```bash
cd backend
npm install
```

Tạo file `backend/.env` với các biến sau:

```env
PORT=3000
HOST=0.0.0.0
FRONTEND_ORIGIN=http://localhost:5000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_DATABASE=chat_app

JWT_ACCESS_SECRET=your_secret
```

Cần chuẩn bị database MySQL với các bảng chính: `user`, `chat_group`, `user_in_group`, `message`, `file` (tên cột theo snake_case, ví dụ `password_hash`, `avatar_file_id`, `last_message_id`, `sent_at`, ...).

Chạy server ở chế độ development (tự reload):

```bash
npm run dev
```

Server mặc định lắng nghe tại `http://localhost:3000`.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Ứng dụng chạy tại `http://localhost:5000` (cấu hình trong `vite.config.ts`). Frontend gọi API tới `http://localhost:3000` và kết nối Socket.IO cùng địa chỉ này, nên backend cần bật CORS cho origin `http://localhost:5000`.

### Các script khác

| Thư mục | Lệnh | Mô tả |
| --- | --- | --- |
| backend | `npm run dev` | Chạy server với `tsx watch` |
| backend | `npm run test-repo` | Chạy script thử nghiệm lớp repository |
| backend | `npm run test-service` | Chạy script thử nghiệm lớp service |
| frontend | `npm run dev` | Chạy Vite dev server |
| frontend | `npm run build` | Type-check và build production |
| frontend | `npm run preview` | Xem thử bản build |
| frontend | `npm run lint` | Chạy ESLint |

## Luồng hoạt động tổng quan

1. Người dùng đăng ký/đăng nhập qua REST API. Backend trả về JWT; frontend lưu token và đính kèm vào các request sau.
2. Sau khi đăng nhập, frontend mở kết nối Socket.IO (xác thực bằng token trong cookie/header/auth payload).
3. Khi kết nối, server tự động đưa socket vào các "room" tương ứng với những nhóm mà người dùng là thành viên.
4. Tin nhắn mới được lưu vào MySQL qua REST API, sau đó server phát sự kiện tới room của nhóm để các thành viên nhận ngay.
5. Các sự kiện realtime chính gồm: `message:new`, `group:new`, `group:new-member`, `group:delete-member`, `group:delete`, `group:online`, `group:offline`, `init:error`.

## Ghi chú

- Repo chưa bao gồm file migration/schema SQL cho database; cần tạo schema thủ công trước khi chạy backend.
- Backend lưu tệp upload vào thư mục `backend/storage` (giới hạn 10 MB/tệp), nên cần tạo thư mục này trước khi upload.
- `backend/README.md` và `frontend/README.md` hiện chỉ là nội dung mẫu của Vite/React, có thể bỏ qua.
