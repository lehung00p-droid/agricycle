/**
 * Thông tin liên hệ của đơn vị vận hành, đọc từ biến môi trường công khai.
 * Chưa đặt biến nào thì hiển thị "Đang cập nhật" (không bịa thông tin).
 */
const clean = (v: string | undefined) => (v ?? "").trim();

export const SITE = {
  name: "AgriCycle",
  operator: clean(process.env.NEXT_PUBLIC_OPERATOR_NAME),
  email: clean(process.env.NEXT_PUBLIC_CONTACT_EMAIL),
  phone: clean(process.env.NEXT_PUBLIC_CONTACT_PHONE),
  address: clean(process.env.NEXT_PUBLIC_CONTACT_ADDRESS),
};

export const LEGAL_UPDATED_AT = "11/12/2026";

export const PENDING = "Đang cập nhật";
