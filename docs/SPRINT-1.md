# Sprint 1 — Design System

Orbit v0.2, ürün arayüzünün rastgele ekranlardan değil ortak bir tasarım sisteminden büyümesi için hazırlandı.

## Eklenenler

- `@orbit/ui` component library başlangıcı
- Ortak tasarım tokenları
- Button varyantları: primary, secondary, ghost, danger
- Card, Avatar, Badge, Input, Modal, Tabs, Toast, EmptyState, Skeleton bileşenleri
- Web uygulamasının bu ortak bileşenlere geçirilmesi
- Daha premium ana akış kabuğu
- Modal ve toast önizlemeleri
- Responsive navigasyon iyileştirmeleri
- Erişilebilirlik için focus ring, aria etiketleri ve semantic yapılar

## Bilinen eksikler

- UI paketi henüz ayrı build çıktısı üretmiyor; kaynak TypeScript olarak workspace içinde kullanılıyor.
- Storybook yok.
- Otomatik görsel regresyon testleri yok.
- Theme switch şu an görsel placeholder; gerçek tema state'i Sprint 2 veya Settings sprintinde bağlanacak.

## Test

- `npm install --ignore-scripts`
- `npm run build`

Prisma postinstall bu ortamda internet erişimi nedeniyle çalıştırılmadı. Lokal geliştirmede normal `npm install` ve `npx prisma generate` çalıştırılmalı.
