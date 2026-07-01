# Orbit v0.5 — Sprint 4: Sosyal Etkileşimler

Bu sprint, v0.4 feed temelinin üzerine gerçek sosyal etkileşimleri ekler.

## Kapsam

- Kullanıcı takip etme / takibi bırakma
- Önerilen kullanıcılar API'si
- Gönderi detay yorumları
- Yorum oluşturma
- Kullanıcının kendi yorumunu silmesi
- Repost
- Alıntı paylaşım
- Akışta alıntılanan / yeniden yayınlanan gönderi kartları
- Frontend yorum ve alıntı modal akışları

## API

- `GET /users/suggested`
- `POST /users/:userId/follow`
- `DELETE /users/:userId/follow`
- `GET /feed/posts/:postId`
- `GET /feed/posts/:postId/comments`
- `POST /feed/posts/:postId/comments`
- `DELETE /feed/comments/:commentId`
- `POST /feed/posts/:postId/repost`
- `POST /feed/posts/:postId/quote`

## Notlar

Bu sürüm hâlâ MVP seviyesindedir. Bildirim, medya ve profil detayları sonraki sprintlerde üretim kalitesine taşınacaktır.
