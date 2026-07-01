# Orbit v0.8.5 — Kullanıcı Deneyimi

## Kapsam

- Gönderi düzenleme
- Gönderi silme
- Bookmark / kaydedilenler
- Paylaşım bağlantısı
- Görüntülenme sayısı altyapısı
- API ve web entegrasyonu

## Backend

Yeni Prisma modelleri:

- `Bookmark`
- `PostView`

Yeni endpointler:

- `PATCH /feed/posts/:postId`
- `DELETE /feed/posts/:postId`
- `POST /feed/posts/:postId/bookmark`
- `DELETE /feed/posts/:postId/bookmark`
- `GET /feed/bookmarks`

## Frontend

- `Kaydedilenler` sayfası
- Gönderi kartında kaydet/paylaş/düzenle/sil aksiyonları
- Düzenleme modalı
- Görüntülenme sayısı gösterimi

## Test

- `npm run build` geçti.
