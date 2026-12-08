import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 p-4">
      <div className="max-w-md w-full p-8 bg-white rounded-xl shadow-xl text-center">
        <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6 text-3xl">
          🌱
        </div>
        <h1 className="text-4xl font-extrabold text-green-700 mb-2">AgriCycle</h1>
        <p className="text-gray-500 mb-8">
          Nền tảng kết nối Nông dân và Người mua nông sản sạch, minh bạch và hiệu quả.
        </p>
        <div className="flex flex-col gap-4">
          <Link href="/login" className="w-full">
            <Button className="w-full h-12 text-lg bg-green-600 hover:bg-green-700 text-white">
              Đăng nhập
            </Button>
          </Link>
          <Link href="/register" className="w-full">
            <Button variant="outline" className="w-full h-12 text-lg border-green-600 text-green-600 hover:bg-green-50">
              Tạo tài khoản mới
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}