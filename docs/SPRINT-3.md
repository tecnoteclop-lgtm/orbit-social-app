# Sprint 3 — Feed + Gönderi Sistemi

Orbit v0.4, auth sonrası ilk gerçek sosyal özellik katmanını ekler.

## Kapsam

- `GET /feed` ile sayfalı ana akış
- `POST /feed/posts` ile gönderi oluşturma
- `POST /feed/posts/:postId/like` ile beğeni
- `DELETE /feed/posts/:postId/like` ile beğeniyi kaldırma
- 500 karakterlik gönderi limiti
- Frontend composer formu
- API kaynaklı feed listeleme
- Boş, yükleniyor ve hata durumları
- İyimser beğeni güncellemesi

## Bilerek kapsam dışı bırakılanlar

- Yorumlar
- Repost / quote post
- Medya yükleme
- Algoritmik feed
- Takip edilenler feed’i

Bu özellikler sonraki sürümlerde ayrı sprint olarak ele alınacak.
