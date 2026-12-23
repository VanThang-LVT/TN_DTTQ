/* ==========================================================================
   Cấu hình kết nối Supabase cho thiệp mời & lưu bút
   Lấy 2 thông tin này tại: Supabase Dashboard -> Project Settings -> API
   (Chỉ dùng Anon / Publishable key — TUYỆT ĐỐI KHÔNG dán service_role key!)
   ========================================================================== */

window.SUPABASE_CONFIG = {
  // Project URL (không kèm /rest/v1/)
  url: 'https://dkfzxkbmsradrfxnzyey.supabase.co',
  // Publishable / Anon key
  anonKey: 'sb_publishable_LmXsAKKqY261CYJmdjy52w_zfqJrjhj'
};
