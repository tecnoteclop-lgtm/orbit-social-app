# Sprint 2 — Authentication

## Sürüm

v0.3

## Kapsam

Bu sprintte Orbit'in gerçek kimlik doğrulama temeli eklendi.

## Eklenenler

- Register endpoint'i
- Login endpoint'i
- `/auth/me` session endpoint'i
- `/auth/refresh` refresh token rotasyonu
- `/auth/logout` refresh token iptali
- bcrypt ile şifre hashleme
- JWT access token
- Veritabanında hashlenmiş refresh token modeli
- Frontend auth paneli
- localStorage tabanlı oturum saklama
- Uygulama açılışında session restore
- README güncellemesi

## Güvenlik Notları

- Access token kısa ömürlüdür.
- Refresh token düz metin saklanmaz; bcrypt hash olarak tutulur.
- Refresh token yenilenirken eski token iptal edilir.
- Production ortamında secret değerleri güçlü ve ortam değişkeni olarak verilmelidir.

## Bilinen Eksikler

- E-posta doğrulama yok.
- Şifre sıfırlama yok.
- Rate limiting yok.
- 2FA yok.
- HTTP-only cookie stratejisi ileride değerlendirilecek.
