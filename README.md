# Side Chat

`quangthai.side-chat` · plugin cho Pi Roam **1.11.0**. Hỏi tiếp trong panel riêng, không gửi lượt hỏi vào chat chính. Mỗi câu hỏi gọi model của conversation và có thể tốn phí. Không cấp tool cho chat phụ.

## Chạy thử riêng trên Windows

Cần Git và Node 26.15.1 trở lên. Các lệnh dưới đây dùng `node` trong `PATH`; kiểm tra bằng `node --version`. Mở terminal trong thư mục project. Nếu checkout mới, chạy `npm ci` trước.

```sh
npm run lab -- start
# Khi dùng xong:
npm run lab -- stop
```

Lệnh start in link đăng nhập cá nhân. Không chia sẻ link. Đây là Pi riêng ở `.lab/pi`, cổng 18465, không dùng cấu hình, tài khoản hay model của Pi mặc định. Thiết lập provider thử nghiệm trong Pi riêng và bắt đầu một chat chính trước. `npm run lab -- apply` chép lại toàn bộ plugin vào lab (xóa bản chép cũ) rồi áp dụng; sửa patch thì dừng lab và tạo lại `.lab/release` trước. Không commit `.lab`.

**Quan trọng:** Pi Roam 1.11.0 chưa cung cấp hook công khai để giữ lệnh trước `submit`. Lab kiểm tra phiên bản và SHA-256 rồi vá **bản sao** Composer và quote chip, không sửa bản đang chạy. Nếu chỉ cài plugin trên Pi gốc, mở panel bằng mục **Side chat** trong menu **+** hoặc phím **Ctrl+;**. Trên Pi gốc, gõ `/` không gợi ý `btw` và `side`. Khi không thấy gợi ý, **không gõ `/btw` hay `/side`**: Pi gốc sẽ gửi nội dung như tin nhắn thường. Cần kiểm tra lại bản vá khi nâng cấp Pi. Script lab không thay đổi Pi mặc định. Trên máy phát triển, bản cài default đã được vá riêng và kiểm tra sau restart. Xem `docs/verification/default.md`.

## Thao tác

- Trong session đã có composer, gõ `/btw câu hỏi` hoặc `/side câu hỏi` trên bản đã vá. Chọn gợi ý chỉ điền lệnh. Lệnh trống mở panel. Nếu tab đang bận hoặc còn nháp, câu hỏi mới mở tab khác.
- Bôi đen đoạn trả lời chính → **Ask in side chat**. Trong panel, **+** thêm văn bản, chọn **Excerpt** để xem trước, × gỡ trích đoạn. 
- Chuyển sang chat chính: nút ↩ dưới câu trả lời (**Send to main chat**) gửi riêng câu đó; **Hand off** ở ô nhập gửi yêu cầu kèm toàn bộ side chat cho Main Agent. Cả hai luôn mở hộp xem trước, sửa được, và chỉ gửi khi bấm **Send**. Khi Main Agent đang chạy, chọn **Queue** (chờ chạy xong) hoặc **Send now** (nhận ở bước kế tiếp).
- Kéo vạch chia, dùng phím mũi tên khi focus vạch, hoặc bấm nút mở rộng, thu nhỏ hoặc trở về chia đôi trên thanh tiêu đề. Enter gửi, Shift+Enter xuống dòng. Stop dừng riêng nhánh. Câu trả lời bị ngắt giữa chừng được giữ lại; **Continue** hỏi tiếp phần còn thiếu. Đóng tab không xóa; mở lại qua nút **Other side chats** hoặc Ctrl+; sau khi đóng tab cuối.
- Chỉ giữ lịch sử trong bộ nhớ của composer. Reload hoặc rời session có thể mất lịch sử. Pi thay cây giao diện khi qua ngưỡng mobile: chuyển dữ liệu tạm giữa hai lần mount cùng người/session/conversation trong 1,5 giây; hủy request cũ khi unmount. Không tự gửi lại.

## Giới hạn và riêng tư

- Chốt ngữ cảnh lúc tạo tab: tối đa 100 tin nhắn gần nhất, 64.000 ký tự, lời người dùng hiện tại và câu trả lời hoàn tất. Đọc lùi qua các tool entry, tối đa 1.000 entry. Bỏ tool, reasoning và tệp mở rộng. Giá trị giống mật khẩu hoặc khóa được thay bằng `[redacted]`, phần còn lại của tin nhắn vẫn gửi. Bộ lọc không đảm bảo loại mọi bí mật. Mỗi lượt gửi lại snapshot và lịch sử nhánh có giới hạn cho provider; chính sách lưu của provider vẫn áp dụng. Mở tab mới để lấy context mới.
- Giới hạn payload 128.000 ký tự, 64 messages, 8.192 token đầu ra hoặc thấp hơn theo model, 180 giây, 4 tác vụ cùng lúc/worker. Durable có metadata tác vụ và usage; không ghi lời hỏi/đáp vào task input/output. Nội dung gửi sang chat chính là tin nhắn thật của bạn: được lưu trong session và Main Agent có thể dùng tool để làm theo. Hand off giữ tối đa 60.000 ký tự thảo luận gần nhất.
- Chưa có thư mục/ảnh, mic, menu plugin hay danh mục slash command bên trong panel như Claude Desktop. Không cam kết tương thích các bản Pi khác. Layout dựa vào `[data-transcript]` và dock hiện tại, không scrape DOM để lấy ngữ cảnh model.

## Cấu trúc thư mục

```text
plugin.json  plugin.ts      manifest và tên plugin
server.ts  web.tsx  worker.ts   ba điểm vào mà Pi nạp
contract.ts                 giao thức giữa trang và worker, được `exports`
panel/                      giao diện: khung, tab, menu, tin nhắn, ô nhập, trích đoạn
conversation/               trạng thái các tab, ngữ cảnh từ chat chính, lọc bí mật, gọi worker
host/                       phần gắn vào Pi: lệnh `/`, menu +, phím tắt, cột hội thoại, đoạn bôi đen
backend/                    gọi model trong worker
patches/  scripts/          bản vá Composer, lab và công cụ kiểm tra
tests/  docs/               kiểm thử; tài liệu và ảnh kiểm tra cục bộ
```

Pi chỉ tìm các file điểm vào, `plugin.ts` và `plugin.json` ở thư mục gốc. Thêm thư mục mã mới thì thêm tên vào `scripts/lab.mjs`. CSS của mỗi phần nằm cạnh component; các rule cùng tác động lên một phần tử phải ở chung file vì thứ tự giữa các file không được đảm bảo.

## Kiểm tra

```sh
npm run check     # TypeScript, Biome và pi-roam plugin check
npm test
npm run format    # Biome sửa định dạng
```

`plugin check` có một cảnh báo về dấu gạch trong tên `side-chat`; đó là kết quả đã biết.

`DESIGN.md` mô tả giao diện, `CHANGELOG.md` ghi thay đổi. `docs/references/pi-roam-btw.html` là tài liệu gốc cục bộ (không đưa vào Git). `docs/verification/` (cũng cục bộ) lưu ảnh chạy thật trong Chromium với provider giả lập chỉ dùng dữ liệu mẫu. Kiểm thử trực tiếp: câu hỏi màu → `/btw` → bảng → follow-up, đổi kích thước màn hình, Stop, đóng/mở lại, chuyển trích đoạn, `/side` trong lúc main đang trả lời. Đã thử một câu hỏi trên model thật ở Pi default. Chưa kiểm thử SSH, nhiều người đồng thời hoặc mọi cấu hình theme.

## Giấy phép

[MIT](LICENSE).
