# Orbit Architecture

Orbit, özgün bir mikroblog platformu olarak monorepo yapısında geliştirilecektir.

## Klasörler

- `apps/web`: React + Vite web istemcisi.
- `apps/api`: Express + Socket.IO API sunucusu.
- `packages/ui`: Ortak tasarım sistemi ve tokenlar.
- `packages/types`: Ortak TypeScript tipleri.
- `packages/config`: Uygulama limitleri ve paylaşılan konfigürasyon.
- `docker`: Üretim Docker dosyaları.
- `docs`: Mimari ve sprint notları.

## İlkeler

1. Kopya UI yok; Orbit özgün tasarım dili kullanır.
2. Her büyük özellik ayrı sprint ve sürüm notu ile gelir.
3. Backend, modül bazlı büyür.
4. API doğrulaması Zod ile yapılır.
5. Veritabanı Prisma migration ile yönetilir.
6. Gerçek zamanlı özellikler Socket.IO üzerinden tasarlanır.
