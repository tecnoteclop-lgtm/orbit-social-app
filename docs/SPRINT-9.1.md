# Orbit v0.9.1 — Performans ve Cache Temeli

Bu sprint Orbit'in production foundation fazını başlatır. Amaç pahalı okuma endpointlerini cache katmanına almak ve mutasyonlardan sonra güvenli invalidation yapmaktır.

## Eklenenler

- API genelinde paylaşılan cache store
- Feed cache: `GET /feed`
- Bookmark cache: `GET /feed/bookmarks`
- Suggested users cache: `GET /users/suggested`
- Profile cache: `GET /users/:username`
- Trending hashtag cache: `GET /search/hashtags/trending`
- Sosyal mutasyonlardan sonra cache invalidation
- `/health` ve `/health/ready` üzerinde cache istatistikleri

## Not

Bu sürümde cache adapter bilinçli olarak dependency-free memory driver ile geldi. Docker Compose içinde Redis zaten hazır; sonraki production sprintinde aynı adapter arayüzü Redis driver'a taşınabilir.
