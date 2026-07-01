import { Ban, Bookmark, Copy, Edit3, Eye, Flag, Heart, MessageCircle, Repeat2, Share2, Trash2, UserPlus, VolumeX } from 'lucide-react';
import { Avatar, Badge, Card } from '@orbit/ui';
import type { EmbeddedPost, FeedPost } from '../../lib/api';

const formatter = new Intl.RelativeTimeFormat('tr', { numeric: 'auto' });

function relativeTime(date: string) {
  const diffSeconds = Math.round((new Date(date).getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  if (abs < 60) return formatter.format(diffSeconds, 'second');
  if (abs < 3600) return formatter.format(Math.round(diffSeconds / 60), 'minute');
  if (abs < 86400) return formatter.format(Math.round(diffSeconds / 3600), 'hour');
  return formatter.format(Math.round(diffSeconds / 86400), 'day');
}

function RichText({ content, onHashtag, onMention }: { content: string; onHashtag?: (tag: string) => void; onMention?: (username: string) => void }) {
  const parts = content.split(/([#@][\p{L}\p{N}_]+)/gu);
  return (
    <p>
      {parts.map((part, index) => {
        if (part.startsWith('#')) {
          const tag = part.slice(1);
          return <button className="inline-token" type="button" key={`${part}-${index}`} onClick={() => onHashtag?.(tag)}>{part}</button>;
        }
        if (part.startsWith('@')) {
          const username = part.slice(1);
          return <button className="inline-token inline-token--mention" type="button" key={`${part}-${index}`} onClick={() => onMention?.(username)}>{part}</button>;
        }
        return part;
      })}
    </p>
  );
}

function EmbeddedPostCard({ post }: { post: EmbeddedPost }) {
  return (
    <div className="embedded-post">
      <div className="embedded-post__header">
        <Avatar name={post.author.name} {...(post.author.avatarUrl ? { src: post.author.avatarUrl } : {})} size="sm" />
        <strong>{post.author.name}</strong>
        <span>@{post.author.username}</span>
      </div>
      <p>{post.content || 'Yeniden yayınlanan gönderi'}</p>
    </div>
  );
}

export function PostCard({
  post,
  currentUserId,
  onToggleLike,
  onOpenComments,
  onRepost,
  onQuote,
  onToggleBookmark,
  onShare,
  onEdit,
  onDelete,
  onFollow,
  onHashtag,
  onMention,
  onReport,
  onBlock,
  onMute,
}: {
  post: FeedPost;
  currentUserId: string;
  onToggleLike: (post: FeedPost) => void;
  onOpenComments: (post: FeedPost) => void;
  onRepost: (post: FeedPost) => void;
  onQuote: (post: FeedPost) => void;
  onToggleBookmark?: (post: FeedPost) => void;
  onShare?: (post: FeedPost) => void;
  onEdit?: (post: FeedPost) => void;
  onDelete?: (post: FeedPost) => void;
  onFollow: (userId: string) => void;
  onHashtag?: (tag: string) => void;
  onMention?: (username: string) => void;
  onReport?: (post: FeedPost) => void;
  onBlock?: (userId: string) => void;
  onMute?: (userId: string) => void;
}) {
  const firstTag = post.hashtags?.[0] ?? post.content.match(/#([\p{L}\p{N}_]+)/u)?.[1] ?? (post.kind === 'REPOST' ? 'repost' : 'orbit');
  const source = post.kind === 'REPOST' ? post.parent : post.quoteOf;

  return (
    <Card className="post-card">
      <Avatar name={post.author.name} {...(post.author.avatarUrl ? { src: post.author.avatarUrl } : {})} />
      <div className="post-content">
        <header>
          <strong>{post.author.name}</strong>
          <span>@{post.author.username}</span>
          <span>· {relativeTime(post.createdAt)}</span>
          {post.kind !== 'ORIGINAL' ? <Badge tone="accent">{post.kind === 'QUOTE' ? 'Alıntı' : 'Repost'}</Badge> : null}
          {post.author.id !== currentUserId ? (
            <button className="follow-chip" type="button" onClick={() => onFollow(post.author.id)}>
              <UserPlus size={14} /> Takip
            </button>
          ) : null}
        </header>
        {post.content ? <RichText content={post.content} {...(onHashtag ? { onHashtag } : {})} {...(onMention ? { onMention } : {})} /> : <p className="muted-copy">Bu gönderi yeniden yayınlandı.</p>}
        {post.media?.length ? (
          <div className="post-media-grid">
            {post.media.map(item => item.type === 'video' ? <video key={item.id} controls src={item.url} /> : <img key={item.id} src={item.url} alt={item.alt ?? 'Gönderi medyası'} />)}
          </div>
        ) : null}
        {source ? <EmbeddedPostCard post={source} /> : null}
        <Badge tone={post.viewer.liked ? 'brand' : 'accent'}>#{firstTag}</Badge>
        <footer>
          <button type="button" onClick={() => onOpenComments(post)}><MessageCircle size={18} /> {post.counts.comments}</button>
          <button type="button" onClick={() => onRepost(post)}><Repeat2 size={18} /> {post.counts.reposts}</button>
          <button type="button" className={post.viewer.liked ? 'is-liked' : ''} onClick={() => onToggleLike(post)}>
            <Heart size={18} fill={post.viewer.liked ? 'currentColor' : 'none'} /> {post.counts.likes}
          </button>
          <button type="button" aria-label="Alıntıla" onClick={() => onQuote(post)}><Share2 size={18} /></button>
          <button type="button" className={post.viewer.bookmarked ? 'is-bookmarked' : ''} aria-label="Kaydet" onClick={() => onToggleBookmark?.(post)}><Bookmark size={18} fill={post.viewer.bookmarked ? 'currentColor' : 'none'} /> {post.counts.bookmarks}</button>
          <button type="button" aria-label="Bağlantıyı kopyala" onClick={() => onShare?.(post)}><Copy size={18} /></button>
          <span className="post-stat" title="Görüntülenme"><Eye size={17} /> {post.counts.views}</span>
          {post.viewer.canEdit ? <button type="button" aria-label="Düzenle" onClick={() => onEdit?.(post)}><Edit3 size={18} /></button> : null}
          {post.viewer.canEdit ? <button type="button" aria-label="Sil" className="danger-action" onClick={() => onDelete?.(post)}><Trash2 size={18} /></button> : null}
          <button type="button" aria-label="Raporla" onClick={() => onReport?.(post)}><Flag size={18} /></button>
          {post.author.id !== currentUserId ? <button type="button" aria-label="Sessize al" onClick={() => onMute?.(post.author.id)}><VolumeX size={18} /></button> : null}
          {post.author.id !== currentUserId ? <button type="button" aria-label="Engelle" className="danger-action" onClick={() => onBlock?.(post.author.id)}><Ban size={18} /></button> : null}
        </footer>
      </div>
    </Card>
  );
}
