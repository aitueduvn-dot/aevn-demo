# AEVN · Tổng quan và bản dùng thử

Trang Tổng quan Firebase đọc các số tổng theo lần chốt gần nhất. Bảng xếp hạng lấy trực tiếp ID game, tên trong game và điểm thành viên khi tải trang. Hai tab dùng thử sử dụng dữ liệu mô phỏng trong trình duyệt.


[Mở ứng dụng quản lý V1](https://aitueduvn-dot.github.io/aevn-demo/v1/)

## AEVN V1 trên GitHub Pages

Admin và Thành viên dùng cùng hồ sơ và lịch sự kiện trên Firebase của AEVN. Ai biết ID game của hồ sơ đang hoạt động đều có thể xem và cập nhật số liệu trong game. Chọn **Chốt cập nhật → OK** để lưu trực tiếp vào Firebase.

Admin quản lý trạng thái hồ sơ ở mục **Thành viên** và quản lý công bố, sửa hoặc đóng đăng ký ở mục **Sự kiện**. Các sự kiện lưu trữ và danh sách đăng ký đầy đủ dành cho Admin. Trình duyệt lưu xác nhận đăng ký sau khi Firebase trả kết quả thành công.

Firestore là nguồn dữ liệu chung của AEVN. Hồ sơ nhập từ Realtime Database dùng điểm Firebase đã lưu để xếp hạng trong khi còn thiếu chi tiết V1. Hệ thống hiển thị cả bốn tổng lỗ gốc và dùng số lỗ từng món khi nhóm đã có đủ chi tiết. Hồ sơ đầy đủ được tính theo công thức V1 trên Firestore. Báo cáo dùng chung và sổ quỹ có trong tệp sao lưu tải từ **Cài đặt** của Admin.

Ảnh chụp được xử lý trong trình duyệt. Firestore nhận các giá trị đã đối chiếu. Quyền quản trị, quỹ và danh sách đăng ký đầy đủ được kiểm tra tại Firebase.
