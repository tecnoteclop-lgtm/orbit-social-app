# Orbit v0.8.2 — Güvenlik Katmanı

Bu sprint, Orbit'in hesap güvenliği ve operasyonel denetim temelini güçlendirir.

## Eklenenler

- Refresh token family + session tabanlı rotasyon
- Aktif oturum listesi
- Tek oturum kapatma
- Tüm oturumları kapatma
- Şifre değiştirme
- Şifre sıfırlama altyapısı
- Audit log modeli ve API'si
- Rate limiting middleware
- Helmet/CORS güvenlik başlıkları
- 2FA/TOTP hazırlık endpoint'i
- Web tarafında güvenlik ayarları paneli

## Bilinen sınırlar

- E-posta gönderimi henüz bağlı değil; şifre sıfırlama tokenı geliştirme ortamında API yanıtında döner.
- 2FA için doğrulama ve enable/disable akışı sonraki güvenlik sprintine bırakıldı.
- Rate limiter bellek içi çalışır; üretimde Redis tabanlı limiter'a taşınmalı.
