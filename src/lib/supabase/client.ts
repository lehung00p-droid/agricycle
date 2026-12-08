import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  // Dùng .trim() để tự động xóa mọi khoảng trắng thừa ở đầu và cuối
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || 'https://placeholder.supabase.co'
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || 'placeholder-key'
  
  return createBrowserClient(supabaseUrl, supabaseKey)
}