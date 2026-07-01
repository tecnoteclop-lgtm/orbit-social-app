import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { Image, Sparkles, X } from 'lucide-react';
import { Avatar, Button, Card } from '@orbit/ui';
import type { AuthUser, MediaItem } from '../../lib/api';

const MAX_POST_LENGTH = 500;

export function Composer({
  user,
  onSubmit,
  onUploadMedia,
  disabled = false,
}: {
  user: AuthUser;
  onSubmit: (content: string, mediaIds: string[]) => Promise<void>;
  onUploadMedia: (files: File[]) => Promise<MediaItem[]>;
  disabled?: boolean;
}) {
  const [content, setContent] = useState('');
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const remaining = MAX_POST_LENGTH - content.length;
  const canSubmit = (content.trim().length > 0 || media.length > 0) && remaining >= 0 && !submitting && !uploading && !disabled;

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).slice(0, 4 - media.length);
    if (!files.length) return;
    setUploading(true);
    try {
      const uploaded = await onUploadMedia(files);
      setMedia(current => [...current, ...uploaded].slice(0, 4));
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await onSubmit(content.trim(), media.map(item => item.id));
      setContent('');
      setMedia([]);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="composer" aria-label="Yeni gönderi oluştur">
      <Avatar name={user.name} {...(user.avatarUrl ? { src: user.avatarUrl } : {})} status="online" />
      <form className="composer-body" onSubmit={handleSubmit}>
        <textarea
          placeholder="Yörüngeye ne bırakmak istersin?"
          rows={3}
          value={content}
          maxLength={MAX_POST_LENGTH + 20}
          onChange={event => setContent(event.target.value)}
        />
        {media.length ? (
          <div className="media-preview-grid">
            {media.map(item => (
              <div className="media-preview" key={item.id}>
                {item.type === 'video' ? <video src={item.url} muted /> : <img src={item.url} alt={item.alt ?? 'Yüklü medya'} />}
                <button type="button" onClick={() => setMedia(current => current.filter(mediaItem => mediaItem.id !== item.id))} aria-label="Medyayı kaldır"><X size={15} /></button>
              </div>
            ))}
          </div>
        ) : null}
        <div className="composer-actions">
          <input ref={fileRef} hidden type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" multiple onChange={handleFiles} />
          <button type="button" aria-label="Medya ekle" disabled={uploading || media.length >= 4} onClick={() => fileRef.current?.click()}><Image size={18} /> {uploading ? 'Yükleniyor' : 'Medya'}</button>
          <div className="composer-submit">
            <span className={remaining < 0 ? 'char-count char-count--danger' : 'char-count'}>{remaining}</span>
            <Button type="submit" leftIcon={<Sparkles size={18} />} disabled={!canSubmit}>{submitting ? 'Yayınlanıyor' : 'Yayınla'}</Button>
          </div>
        </div>
      </form>
    </Card>
  );
}
