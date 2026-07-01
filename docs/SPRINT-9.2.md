# Orbit v0.9.2 — Kuyruk Sistemi

Bu sprint, Orbit’in senkron isteklerden bağımsız çalışacak arka plan iş altyapısını ekler.

## Eklenenler

- BullMQ + Redis kuyruk altyapısı
- `notifications`, `email`, `media` queue’ları
- Worker başlatma sistemi
- Bildirim oluşturmayı queue’ya taşıma
- Welcome / password reset e-posta job altyapısı
- Medya işleme job hook’u
- Admin queue health endpoint’i: `GET /jobs/health`
- Retry / exponential backoff / completed-failed retention ayarları

## Queue’lar

| Queue | Amaç |
| --- | --- |
| `orbit:notifications` | Bildirim oluşturma işlerini arka plana alma |
| `orbit:email` | E-posta sağlayıcısı bağlanana kadar job altyapısı |
| `orbit:media` | Thumbnail, transcoding, optimizasyon hook’u |

## Ortam değişkenleri

```env
REDIS_URL=redis://localhost:6379
ORBIT_WORKERS=true
```

`ORBIT_WORKERS=false` verilirse API process’i worker başlatmaz. Production’da API ve worker ayrı process/container olarak çalıştırılabilir.

## Sonraki adım

v0.9.3: Test altyapısı — API unit/integration testleri ve Playwright E2E başlangıcı.
