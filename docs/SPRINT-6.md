# Orbit v0.7 — Keşfet, Arama, Hashtag ve Mention

Bu sürüm Orbit'in keşif katmanını gerçek backend verisine bağlar.

## Eklenenler

- Kullanıcı, gönderi ve hashtag arama API'si
- Trend hashtag endpoint'i
- Hashtag detay endpoint'i
- Gönderi oluştururken `#hashtag` çıkarımı
- Gönderi/alinti oluştururken `@mention` çıkarımı
- Mention bildirimleri
- Frontend Keşfet sayfası
- Tıklanabilir hashtag ve mention metinleri
- Sağ panel hızlı arama

## Bilinen eksikler

- Arama hâlâ temel PostgreSQL `contains` sorguları kullanıyor.
- Kullanıcı arama sonuçlarında takip durumu ilk sürümde sade tutuldu.
- İleride Meilisearch/Postgres full-text search eklenmeli.
