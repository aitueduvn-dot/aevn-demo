# AEVN · Tổng quan và bản dùng thử

Trang Tổng quan Firebase đọc các số tổng theo lần chốt gần nhất. Bảng xếp hạng lấy trực tiếp ID game, tên trong game và điểm thành viên khi tải trang. Hai tab dùng thử sử dụng dữ liệu mô phỏng trong trình duyệt.


[Mở ứng dụng quản lý V1](https://aitueduvn-dot.github.io/aevn-demo/v1/)

## AEVN V1 trên GitHub Pages

Admin và Thành viên dùng cùng hồ sơ và lịch sự kiện trên Firebase của AEVN. Thành viên mở trang bằng ID game. Để xem chi tiết và lưu chỉ số, nhập mã cập nhật riêng do Admin cấp trong hồ sơ thành viên. Mã dùng cho phiên đăng nhập hiện tại. Kết quả nhập tay hoặc đọc ảnh được lưu ngay sau khi bấm **Chốt cập nhật**.

Admin dùng mục **Thành viên** để cấp hoặc đổi mã, và mục **Sự kiện** để tạo nháp, công bố, sửa hoặc đóng đăng ký. Các sự kiện lưu trữ và danh sách đăng ký đầy đủ dành cho Admin. Thành viên đã nhập mã có thể kiểm tra biên nhận đăng ký trên trình duyệt đã lưu mã biên nhận.

Firestore là nguồn dữ liệu chung của AEVN. Hồ sơ nhập từ Realtime Database dùng điểm Firebase đã lưu để xếp hạng trong khi còn thiếu chi tiết V1. Hệ thống hiển thị cả bốn tổng lỗ gốc và dùng số lỗ từng món khi nhóm đã có đủ chi tiết. Hồ sơ đầy đủ được tính theo công thức V1 trên Firestore. Báo cáo dùng chung và sổ quỹ có trong tệp sao lưu tải từ **Cài đặt** của Admin.

Ảnh chụp được xử lý trong trình duyệt. Firestore nhận các giá trị đã đối chiếu. Chỉ tài khoản xác thực đúng hồ sơ được ghi chỉ số. Quyền quản trị và quỹ được kiểm tra tại Firebase.
