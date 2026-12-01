# AEVN · Tổng quan và bản dùng thử

Trang Tổng quan Firebase đọc các số tổng theo lần chốt gần nhất. Bảng xếp hạng lấy trực tiếp ID game, tên trong game và điểm thành viên khi tải trang. Hai tab dùng thử sử dụng dữ liệu mô phỏng trong trình duyệt.


[Mở ứng dụng quản lý V1](https://aitueduvn-dot.github.io/aevn-demo/v1/). V1 lưu dữ liệu theo trình duyệt và nhập hồ sơ bằng JSON. Các trường quản lý và ảnh người dùng được xử lý trong trang V1.

V1 tự nạp danh sách công khai Firebase khi mở lần đầu. Có thể nạp lại trong Cài đặt. Điểm Firebase được lưu để đối chiếu với điểm V1. Các chỉnh sửa V1 chỉ lưu trên thiết bị.

Trong V1, vào Sự kiện để tạo lịch, đăng ký thành viên, quản lý số chỗ và đóng đăng ký. Dữ liệu sự kiện lưu trong trình duyệt và có trong bản sao lưu JSON.

Mục Sự kiện chung cho phép thành viên nhập ID từ thiết bị của mình. Ban tổ chức công bố link và xem danh sách chung sau khi đăng nhập. Sự kiện trên thiết bị vẫn có thể dùng riêng.

V1 có hai lối vào. Thành viên sử dụng ID game để xem hồ sơ công khai và mở lịch sự kiện. Admin dùng tài khoản riêng để quản lý sự kiện và quỹ trên Firebase.

Hồ sơ thành viên có xem chi tiết và cập nhật từ ảnh. Dữ liệu cá nhân do thành viên nhập được lưu theo ID trong trình duyệt, sau khi đối chiếu và chốt.

Trang V1 tự đọc khi chọn ảnh. Bộ OCR được phục vụ từ cùng địa chỉ GitHub Pages. Kết quả hiện theo từng ảnh và chỉ được lưu sau khi thành viên chốt cập nhật.
