-- Public storage bucket for optional session payment QR codes (GCash, Maya, QRPh).
-- Only the server (service role, after requireAdminUser) writes here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('session-qr', 'session-qr', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
