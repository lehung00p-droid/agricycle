export function classifyRegisterAuthError(err: {
  code?: string;
  status?: number;
  message?: string;
}): string {
  const code = (err.code || "").toLowerCase();
  const status = err.status ?? 0;
  const msg = (err.message || "").toLowerCase();

  if (status === 429 || code.includes("rate_limit")) {
    return "Bạn gửi yêu cầu đăng ký quá nhanh. Vui lòng đợi ít phút rồi thử lại.";
  }
  if (code === "user_already_exists" || code === "email_exists" || msg.includes("already registered")) {
    return "Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng chức năng quên mật khẩu.";
  }
  if (code === "weak_password" || msg.includes("password")) {
    return "Mật khẩu chưa đạt yêu cầu bảo mật. Vui lòng chọn mật khẩu mạnh hơn.";
  }
  if (status >= 500 || msg.includes("smtp") || msg.includes("error sending confirmation")) {
    return "Hệ thống gửi email xác minh đang gặp sự cố tạm thời. Vui lòng thử lại sau hoặc liên hệ quản trị viên.";
  }
  return "Không thể xác thực. Kiểm tra thông tin và thử lại.";
}
