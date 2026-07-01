import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Bell, Bookmark, Compass, Hash, Home, LogOut, MessageCircle, Moon, Orbit as OrbitIcon, Search, Settings, ShieldCheck, Sparkles, Trash2, UserRound, UsersRound, ClipboardList } from 'lucide-react';
import { Avatar, Badge, Button, Card, EmptyState, Input, Modal, SkeletonPost, Tabs, Toast } from '@orbit/ui';
import { AuthPanel } from '../features/auth/AuthPanel';
import { Composer } from '../features/feed/Composer';
import { PostCard } from '../features/feed/PostCard';
import type { AuthResponse, AuthUser, Conversation, DirectMessage, FeedPost, MediaItem, NotificationItem, PostComment, PublicUser, ReportReason, SearchHashtag, SearchResponse, SecuritySession, AuditLogItem, AdminSummary, AdminReport, AdminUser } from '../lib/api';
import { adminApi, authApi, feedApi, messagesApi, moderationApi, notificationsApi, searchApi, uploadApi, usersApi } from '../lib/api';

type PageId = 'feed' | 'saved' | 'explore' | 'notifications' | 'messages' | 'admin';
type ReportTarget = { targetType: 'POST' | 'USER'; targetId: string; label: string } | null;

function Navigation({ user, onLogout, activePage, onPageChange }: { user: AuthUser; onLogout: () => void; activePage: PageId; onPageChange: (page: PageId) => void }) {
  const items = [
    ['Akış', Home, 'feed'],
    ['Kaydedilenler', Bookmark, 'saved'],
    ['Keşfet', Compass, 'explore'],
    ['Ara', Search, 'explore'],
    ['Bildirimler', Bell, 'notifications'],
    ['Mesajlar', MessageCircle, 'messages'],
    ['Profil', UserRound, 'feed'],
    ...(user.role === 'ADMIN' ? [['Admin', ShieldCheck, 'admin'] as const] : []),
  ] as const;

  return (
    <aside className="sidebar" aria-label="Ana navigasyon">
      <div className="brand"><OrbitIcon size={30} /> <span>Orbit</span></div>
      <div className="session-mini">
        <Avatar name={user.name} {...(user.avatarUrl ? { src: user.avatarUrl } : {})} status="online" />
        <div>
          <strong>{user.name}</strong>
          <span>@{user.username}</span>
        </div>
      </div>
      <nav className="nav-list">
        {items.map(([label, Icon, page]) => (
          <button type="button" className={activePage === page ? 'nav-item nav-item--active nav-item--button' : 'nav-item nav-item--button'} key={label} onClick={() => onPageChange(page as PageId)}>
            <Icon size={20} /> <span>{label}</span>
          </button>
        ))}
      </nav>
      <Button className="compose-button" fullWidth leftIcon={<Sparkles size={18} />}>Paylaş</Button>
      <Button variant="ghost" fullWidth leftIcon={<LogOut size={18} />} onClick={onLogout}>Çıkış</Button>
    </aside>
  );
}

function readStoredSession() {
  return {
    accessToken: localStorage.getItem('orbit.accessToken') ?? '',
    refreshToken: localStorage.getItem('orbit.refreshToken') ?? '',
  };
}

function storeSession(response: AuthResponse) {
  localStorage.setItem('orbit.accessToken', response.accessToken);
  localStorage.setItem('orbit.refreshToken', response.refreshToken);
}

function clearSession() {
  localStorage.removeItem('orbit.accessToken');
  localStorage.removeItem('orbit.refreshToken');
}

function sortPosts(posts: FeedPost[]) {
  const unique = new Map(posts.map(post => [post.id, post]));
  return [...unique.values()].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function patchPostCounts(posts: FeedPost[], postId: string, counts: Partial<FeedPost['counts']>) {
  return posts.map(item => item.id === postId ? { ...item, counts: { ...item.counts, ...counts } } : item);
}

function CommentList({ comments, onDelete }: { comments: PostComment[]; onDelete: (comment: PostComment) => void }) {
  if (comments.length === 0) {
    return <p className="muted-copy">İlk yorumu sen yaz. Orbit burada yeni dönmeye başlıyor.</p>;
  }
  return (
    <div className="comment-list">
      {comments.map(comment => (
        <div className="comment-item" key={comment.id}>
          <Avatar name={comment.author.name} {...(comment.author.avatarUrl ? { src: comment.author.avatarUrl } : {})} size="sm" />
          <div>
            <header><strong>{comment.author.name}</strong><span>@{comment.author.username}</span></header>
            <p>{comment.content}</p>
          </div>
          {comment.viewer.canDelete ? (
            <button type="button" className="icon-danger" aria-label="Yorumu sil" onClick={() => onDelete(comment)}><Trash2 size={16} /></button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function App() {
  const [page, setPage] = useState<PageId>('feed');
  const [activeFeed, setActiveFeed] = useState('for-you');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState('');
  const [booting, setBooting] = useState(true);
  const [authNotice, setAuthNotice] = useState('');
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [savedPosts, setSavedPosts] = useState<FeedPost[]>([]);
  const [savedNextCursor, setSavedNextCursor] = useState<string | null>(null);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState('');
  const [suggestedUsers, setSuggestedUsers] = useState<PublicUser[]>([]);
  const [commentPost, setCommentPost] = useState<FeedPost | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [quotePost, setQuotePost] = useState<FeedPost | null>(null);
  const [quoteDraft, setQuoteDraft] = useState('');
  const [editPost, setEditPost] = useState<FeedPost | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [messageDraft, setMessageDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResponse>({ users: [], posts: [], hashtags: [] });
  const [trendingTags, setTrendingTags] = useState<SearchHashtag[]>([]);
  const [activeHashtag, setActiveHashtag] = useState<SearchHashtag | null>(null);
  const [exploreLoading, setExploreLoading] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('SPAM');
  const [reportNote, setReportNote] = useState('');
  const [securitySessions, setSecuritySessions] = useState<SecuritySession[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [twoFactorSecret, setTwoFactorSecret] = useState('');
  const [adminSummary, setAdminSummary] = useState<AdminSummary | null>(null);
  const [adminReports, setAdminReports] = useState<AdminReport[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [adminStatus, setAdminStatus] = useState<'OPEN' | 'REVIEWING' | 'RESOLVED' | 'REJECTED' | 'ALL'>('OPEN');
  const [adminSearch, setAdminSearch] = useState('');

  const followingPosts = useMemo(() => posts.filter(post => post.author.id === user?.id), [posts, user?.id]);
  const visiblePosts = activeFeed === 'following' ? followingPosts : posts;

  useEffect(() => {
    async function restoreSession() {
      const stored = readStoredSession();
      if (!stored.accessToken && !stored.refreshToken) {
        setBooting(false);
        return;
      }
      try {
        if (stored.accessToken) {
          const response = await authApi.me(stored.accessToken);
          setAccessToken(stored.accessToken);
          setUser(response.user);
          setAuthNotice('Oturum access token ile geri yüklendi.');
          return;
        }
      } catch {
        // Access token expired; try refresh below.
      }
      try {
        if (stored.refreshToken) {
          const refreshed = await authApi.refresh(stored.refreshToken);
          storeSession(refreshed);
          setAccessToken(refreshed.accessToken);
          setUser(refreshed.user);
          setAuthNotice('Oturum refresh token ile yenilendi.');
          return;
        }
      } catch {
        clearSession();
      } finally {
        setBooting(false);
      }
    }
    restoreSession();
  }, []);

  useEffect(() => {
    if (!user || !accessToken) return;
    void loadFeed();
    void loadSuggestedUsers();
    void loadNotifications();
    void loadConversations();
    void loadTrendingTags();
    void loadSecurityData();
    if (user.role === 'ADMIN') void loadAdminData();
  }, [user?.id, accessToken]);

  useEffect(() => {
    if (page === 'saved' && accessToken) void loadBookmarks();
  }, [accessToken, page]);


  async function loadSecurityData() {
    if (!accessToken) return;
    try {
      const [sessionResponse, auditResponse] = await Promise.all([authApi.sessions(accessToken), authApi.auditLogs(accessToken)]);
      setSecuritySessions(sessionResponse.sessions);
      setAuditLogs(auditResponse.logs);
    } catch {
      // Security panel is non-critical for the rest of the app shell.
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (!accessToken || !currentPassword || !newPassword) return;
    try {
      await authApi.changePassword(accessToken, { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setAuthNotice('Şifre güncellendi. Diğer oturumlar güvenlik için sonlandırıldı.');
      await loadSecurityData();
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Şifre değiştirilemedi.');
    }
  }

  async function revokeSession(sessionId: string) {
    if (!accessToken) return;
    try {
      await authApi.revokeSession(accessToken, sessionId);
      setSecuritySessions(current => current.filter(item => item.id !== sessionId));
      setAuthNotice('Oturum sonlandırıldı.');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Oturum kapatılamadı.');
    }
  }

  async function logoutAllSessions() {
    if (!accessToken) return;
    try {
      await authApi.logoutAll(accessToken);
      clearSession();
      setUser(null);
      setAccessToken('');
      setAuthNotice('Tüm oturumlar sonlandırıldı.');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Oturumlar kapatılamadı.');
    }
  }

  async function prepareTwoFactor() {
    if (!accessToken) return;
    try {
      const response = await authApi.prepare2fa(accessToken);
      setTwoFactorSecret(response.secret);
      setAuthNotice('2FA kurulumu için geliştirme secretı oluşturuldu. Doğrulama adımı sonraki sprintte aktifleşecek.');
      await loadSecurityData();
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : '2FA hazırlığı yapılamadı.');
    }
  }


  async function loadAdminData(status = adminStatus, q = adminSearch) {
    if (!accessToken || user?.role !== 'ADMIN') return;
    try {
      const [summaryResponse, reportResponse, usersResponse] = await Promise.all([
        adminApi.summary(accessToken),
        adminApi.reports(accessToken, status),
        adminApi.users(accessToken, q.trim()),
      ]);
      setAdminSummary(summaryResponse.summary);
      setAdminReports(reportResponse.reports);
      setAdminUsers(usersResponse.users);
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Admin verileri yüklenemedi.');
    }
  }

  async function changeReportStatus(report: AdminReport, status: AdminReport['status']) {
    if (!accessToken) return;
    try {
      const response = await adminApi.updateReport(accessToken, report.id, status === 'RESOLVED' ? { status, resolution: 'Admin panelinden çözüldü.' } : { status });
      setAdminReports(current => current.map(item => item.id === report.id ? response.report : item));
      setAuthNotice('Rapor durumu güncellendi.');
      await loadAdminData();
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Rapor güncellenemedi.');
    }
  }

  async function toggleSuspension(adminUser: AdminUser) {
    if (!accessToken || !confirm(`@${adminUser.username} hesabı için durum değiştirilsin mi?`)) return;
    try {
      const response = await adminApi.suspendUser(accessToken, adminUser.id, adminUser.status !== 'SUSPENDED', 'Admin paneli hızlı aksiyon');
      setAdminUsers(current => current.map(item => item.id === adminUser.id ? { ...item, ...response.user } : item));
      setAuthNotice(response.user.status === 'SUSPENDED' ? 'Kullanıcı askıya alındı.' : 'Kullanıcı yeniden aktif edildi.');
      await loadAdminData();
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Kullanıcı durumu değiştirilemedi.');
    }
  }

  async function loadTrendingTags() {
    if (!accessToken) return;
    try {
      const response = await searchApi.trending(accessToken);
      setTrendingTags(response.hashtags);
      setSearchResults(current => ({ ...current, hashtags: current.hashtags.length ? current.hashtags : response.hashtags }));
    } catch {
      // Explore can still render without trend data.
    }
  }

  async function runSearch(query = searchQuery) {
    if (!accessToken) return;
    setExploreLoading(true);
    setFeedError('');
    try {
      const response = await searchApi.query(accessToken, query.trim());
      setSearchResults(response);
      setActiveHashtag(null);
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Arama yapılamadı.');
    } finally {
      setExploreLoading(false);
    }
  }

  async function openHashtag(tag: string) {
    if (!accessToken) return;
    setPage('explore');
    setSearchQuery(`#${tag}`);
    setExploreLoading(true);
    try {
      const response = await searchApi.hashtag(accessToken, tag);
      setActiveHashtag(response.hashtag);
      setSearchResults({ users: [], hashtags: [response.hashtag], posts: response.posts });
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Etiket açılmadı.');
    } finally {
      setExploreLoading(false);
    }
  }

  async function openMention(username: string) {
    setPage('explore');
    setSearchQuery(`@${username}`);
    await runSearch(username);
  }

  async function loadSuggestedUsers() {
    if (!accessToken) return;
    try {
      const response = await usersApi.suggested(accessToken);
      setSuggestedUsers(response.users);
    } catch {
      // Suggestions are non-critical.
    }
  }

  async function loadFeed(cursor?: string | null) {
    if (!accessToken) return;
    setFeedLoading(true);
    setFeedError('');
    try {
      const response = await feedApi.list(accessToken, cursor);
      setPosts(current => cursor ? sortPosts([...current, ...response.posts]) : response.posts);
      setNextCursor(response.nextCursor);
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Akış yüklenemedi.');
    } finally {
      setFeedLoading(false);
    }
  }

  async function loadBookmarks(cursor?: string | null) {
    if (!accessToken) return;
    setFeedLoading(true);
    setFeedError('');
    try {
      const response = await feedApi.bookmarks(accessToken, cursor);
      setSavedPosts(current => cursor ? sortPosts([...current, ...response.posts]) : response.posts);
      setSavedNextCursor(response.nextCursor);
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Kaydedilenler yüklenemedi.');
    } finally {
      setFeedLoading(false);
    }
  }

  async function handleUploadMedia(files: File[]): Promise<MediaItem[]> {
    if (!accessToken) return [];
    const response = await uploadApi.media(accessToken, files);
    return response.media;
  }

  async function handleCreatePost(content: string, mediaIds: string[] = []) {
    if (!accessToken) return;
    const response = await feedApi.create(accessToken, content, mediaIds);
    setPosts(current => sortPosts([response.post, ...current]));
    setAuthNotice('Gönderi Orbit akışına bırakıldı.');
  }

  async function handleToggleLike(post: FeedPost) {
    if (!accessToken) return;
    setPosts(current => current.map(item => item.id === post.id ? {
      ...item,
      viewer: { ...item.viewer, liked: !item.viewer.liked },
      counts: { ...item.counts, likes: item.counts.likes + (item.viewer.liked ? -1 : 1) },
    } : item));
    try {
      const response = post.viewer.liked ? await feedApi.unlike(accessToken, post.id) : await feedApi.like(accessToken, post.id);
      setPosts(current => current.map(item => item.id === post.id ? {
        ...item,
        viewer: { ...item.viewer, liked: response.liked },
        counts: { ...item.counts, likes: response.likes },
      } : item));
    } catch (error) {
      setPosts(current => current.map(item => item.id === post.id ? post : item));
      setFeedError(error instanceof Error ? error.message : 'Beğeni güncellenemedi.');
    }
  }

  async function handleToggleBookmark(post: FeedPost) {
    if (!accessToken) return;
    const optimistic = {
      ...post,
      viewer: { ...post.viewer, bookmarked: !post.viewer.bookmarked },
      counts: { ...post.counts, bookmarks: post.counts.bookmarks + (post.viewer.bookmarked ? -1 : 1) },
    };
    setPosts(current => current.map(item => item.id === post.id ? optimistic : item));
    setSavedPosts(current => post.viewer.bookmarked ? current.filter(item => item.id !== post.id) : [optimistic, ...current]);
    try {
      const response = post.viewer.bookmarked ? await feedApi.unbookmark(accessToken, post.id) : await feedApi.bookmark(accessToken, post.id);
      const patch = (item: FeedPost) => item.id === post.id ? { ...item, viewer: { ...item.viewer, bookmarked: response.bookmarked }, counts: { ...item.counts, bookmarks: response.bookmarks } } : item;
      setPosts(current => current.map(patch));
      setSavedPosts(current => current.map(patch));
      setAuthNotice(response.bookmarked ? 'Gönderi kaydedildi.' : 'Gönderi kaydedilenlerden kaldırıldı.');
    } catch (error) {
      setPosts(current => current.map(item => item.id === post.id ? post : item));
      setSavedPosts(current => current.map(item => item.id === post.id ? post : item));
      setFeedError(error instanceof Error ? error.message : 'Kaydetme güncellenemedi.');
    }
  }

  async function handleSharePost(post: FeedPost) {
    const url = `${window.location.origin}/posts/${post.id}`;
    if (navigator.share) {
      await navigator.share({ title: `Orbit · @${post.author.username}`, text: post.content, url }).catch(() => undefined);
    } else {
      await navigator.clipboard?.writeText(url);
    }
    setAuthNotice('Gönderi bağlantısı hazır.');
  }

  function openEditPost(post: FeedPost) {
    setEditPost(post);
    setEditDraft(post.content);
  }

  async function submitEditPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken || !editPost || !editDraft.trim()) return;
    try {
      const response = await feedApi.update(accessToken, editPost.id, editDraft.trim());
      setPosts(current => current.map(item => item.id === response.post.id ? response.post : item));
      setSavedPosts(current => current.map(item => item.id === response.post.id ? response.post : item));
      setEditPost(null);
      setEditDraft('');
      setAuthNotice('Gönderi güncellendi.');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Gönderi düzenlenemedi.');
    }
  }

  async function handleDeletePost(post: FeedPost) {
    if (!accessToken || !confirm('Bu gönderi silinsin mi?')) return;
    try {
      await feedApi.delete(accessToken, post.id);
      setPosts(current => current.filter(item => item.id !== post.id));
      setSavedPosts(current => current.filter(item => item.id !== post.id));
      setAuthNotice('Gönderi silindi.');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Gönderi silinemedi.');
    }
  }

  async function openComments(post: FeedPost) {
    if (!accessToken) return;
    setCommentPost(post);
    setCommentDraft('');
    setCommentLoading(true);
    try {
      const response = await feedApi.comments(accessToken, post.id);
      setComments(response.comments);
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Yorumlar yüklenemedi.');
    } finally {
      setCommentLoading(false);
    }
  }

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken || !commentPost || !commentDraft.trim()) return;
    setCommentLoading(true);
    try {
      const response = await feedApi.createComment(accessToken, commentPost.id, commentDraft.trim());
      setComments(current => [...current, response.comment]);
      setPosts(current => patchPostCounts(current, commentPost.id, { comments: response.comments }));
      setCommentPost(current => current ? { ...current, counts: { ...current.counts, comments: response.comments } } : current);
      setCommentDraft('');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Yorum gönderilemedi.');
    } finally {
      setCommentLoading(false);
    }
  }

  async function deleteComment(comment: PostComment) {
    if (!accessToken) return;
    try {
      const response = await feedApi.deleteComment(accessToken, comment.id);
      setComments(current => current.filter(item => item.id !== comment.id));
      setPosts(current => patchPostCounts(current, response.postId, { comments: response.comments }));
      setCommentPost(current => current ? { ...current, counts: { ...current.counts, comments: response.comments } } : current);
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Yorum silinemedi.');
    }
  }

  async function handleRepost(post: FeedPost) {
    if (!accessToken) return;
    try {
      const response = await feedApi.repost(accessToken, post.id);
      setPosts(current => sortPosts([response.post, ...patchPostCounts(current, response.sourcePostId, { reposts: response.reposts })]));
      setAuthNotice('Gönderi yeniden yayınlandı.');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Repost yapılamadı.');
    }
  }

  async function submitQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken || !quotePost || !quoteDraft.trim()) return;
    try {
      const response = await feedApi.quote(accessToken, quotePost.id, quoteDraft.trim());
      setPosts(current => sortPosts([response.post, ...patchPostCounts(current, response.sourcePostId, { reposts: response.reposts })]));
      setQuotePost(null);
      setQuoteDraft('');
      setAuthNotice('Alıntı Orbit akışına eklendi.');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Alıntı oluşturulamadı.');
    }
  }

  async function handleFollow(userId: string) {
    if (!accessToken || userId === user?.id) return;
    try {
      const alreadyFollowing = suggestedUsers.find(item => item.id === userId)?.viewer.following ?? false;
      const response = alreadyFollowing ? await usersApi.unfollow(accessToken, userId) : await usersApi.follow(accessToken, userId);
      setSuggestedUsers(current => current.map(item => item.id === userId ? {
        ...item,
        viewer: { following: response.following },
        ...(item.counts ? { counts: { ...item.counts, followers: response.followers } } : {}),
      } : item));
      if (response.following) await loadNotifications();
      setAuthNotice(response.following ? 'Kullanıcı takip edildi.' : 'Takip bırakıldı.');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Takip işlemi başarısız.');
    }
  }

  async function loadNotifications() {
    if (!accessToken) return;
    try {
      const response = await notificationsApi.list(accessToken);
      setNotifications(response.notifications);
      setUnreadNotifications(response.unread);
    } catch {
      // Non-critical.
    }
  }

  async function markNotificationsRead() {
    if (!accessToken) return;
    await notificationsApi.markAllRead(accessToken);
    setNotifications(current => current.map(item => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
    setUnreadNotifications(0);
  }

  async function loadConversations() {
    if (!accessToken) return;
    try {
      const response = await messagesApi.conversations(accessToken);
      setConversations(response.conversations);
    } catch {
      // Non-critical.
    }
  }

  async function startConversation(targetUserId: string) {
    if (!accessToken) return;
    const response = await messagesApi.start(accessToken, targetUserId);
    setConversations(current => [response.conversation, ...current.filter(item => item.id !== response.conversation.id)]);
    await openConversation(response.conversation);
    setPage('messages');
  }

  async function openConversation(conversation: Conversation) {
    if (!accessToken) return;
    setActiveConversation(conversation);
    const response = await messagesApi.list(accessToken, conversation.id);
    setMessages(response.messages);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken || !activeConversation || !messageDraft.trim()) return;
    const response = await messagesApi.send(accessToken, activeConversation.id, messageDraft.trim());
    setMessages(current => [...current, response.message]);
    setMessageDraft('');
    await loadConversations();
  }

  async function handleBlockUser(userId: string) {
    if (!accessToken || !confirm('Bu kullanıcı engellensin mi? Takip ilişkileri kaldırılır ve akış/DM etkileşimleri sınırlandırılır.')) return;
    try {
      await moderationApi.block(accessToken, userId);
      setPosts(current => current.filter(post => post.author.id !== userId));
      setSuggestedUsers(current => current.filter(item => item.id !== userId));
      setConversations(current => current.filter(item => item.other?.id !== userId));
      setAuthNotice('Kullanıcı engellendi ve görünür alanlardan kaldırıldı.');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Kullanıcı engellenemedi.');
    }
  }

  async function handleMuteUser(userId: string) {
    if (!accessToken) return;
    try {
      await moderationApi.mute(accessToken, userId);
      setPosts(current => current.filter(post => post.author.id !== userId));
      setSuggestedUsers(current => current.filter(item => item.id !== userId));
      setAuthNotice('Kullanıcı sessize alındı. İçerikleri akıştan gizlendi.');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Kullanıcı sessize alınamadı.');
    }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken || !reportTarget) return;
    try {
      await moderationApi.report(accessToken, { targetType: reportTarget.targetType, targetId: reportTarget.targetId, reason: reportReason, ...(reportNote.trim() ? { note: reportNote.trim() } : {}) });
      setReportTarget(null);
      setReportNote('');
      setReportReason('SPAM');
      setAuthNotice('Rapor alındı. Moderasyon kuyruğuna eklendi.');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Rapor gönderilemedi.');
    }
  }

  async function handleLogout() {
    const { refreshToken } = readStoredSession();
    clearSession();
    setAccessToken('');
    setUser(null);
    setPosts([]);
    setSavedPosts([]);
    setNotifications([]);
    setConversations([]);
    setMessages([]);
    setAuthNotice('Çıkış yapıldı.');
    if (refreshToken) await authApi.logout(refreshToken).catch(() => undefined);
  }

  function handleAuthenticated(response: AuthResponse) {
    storeSession(response);
    setAccessToken(response.accessToken);
    setUser(response.user);
    setAuthNotice(`Hoş geldin, ${response.user.name}.`);
  }

  if (booting) {
    return (
      <div className="auth-shell">
        <Card className="auth-hero" eyebrow="Orbit" title="Oturum kontrol ediliyor">
          <SkeletonPost />
        </Card>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="auth-shell">
        <section className="auth-hero">
          <div className="brand brand--hero"><OrbitIcon size={34} /> <span>Orbit</span></div>
          <h1>Özgün, güvenli ve profesyonel sosyal platform temeli.</h1>
          <p>v0.8.1 ile moderasyon temeli, raporlama ve güvenli etkileşim kontrolleri ekleniyor.</p>
          <div className="badge-row">
            <Badge tone="success">Moderasyon</Badge>
            <Badge tone="brand">Raporlama</Badge>
            <Badge tone="accent">Blok/Mute</Badge>
          </div>
        </section>
        <AuthPanel onAuthenticated={handleAuthenticated} />
      </div>
    );
  }

  return (
    <div className="shell">
      <Navigation user={user} onLogout={handleLogout} activePage={page} onPageChange={setPage} />
      <main className="main-panel">
        <header className="topbar">
          <div>
            <p className="orbit-eyebrow">v0.8.5 · UX Sprint</p>
            <h1>{page === 'feed' ? 'Orbit Ana Akış' : page === 'saved' ? 'Kaydedilenler' : page === 'explore' ? 'Keşfet & Arama' : page === 'notifications' ? `Bildirimler${unreadNotifications ? ` (${unreadNotifications})` : ''}` : page === 'admin' ? 'Admin Paneli' : 'Mesajlar'}</h1>
          </div>
          <div className="topbar-actions">
            <Button variant="secondary" leftIcon={<Moon size={17} />}>Dark</Button>
            <Button variant="ghost" aria-label="Ayarlar" onClick={() => setSettingsOpen(true)}><Settings size={19} /></Button>
          </div>
        </header>

        <div className="status-strip" role="status">
          <Toast tone={feedError ? 'danger' : 'success'} title={feedError ? 'Akış uyarısı' : 'Keşfet sistemi aktif'} message={feedError || authNotice || 'Gönderi düzenleme, kaydetme, paylaşım ve UX iyileştirmeleri aktif.'} />
        </div>

        {page === 'feed' ? <Composer user={user} onSubmit={handleCreatePost} onUploadMedia={handleUploadMedia} disabled={feedLoading} /> : null}

        {page === 'feed' ? (
          <>
        <Tabs
          ariaLabel="Akış filtreleri"
          activeId={activeFeed}
          onChange={setActiveFeed}
          tabs={[
            { id: 'for-you', label: 'Senin İçin', badge: posts.length },
            { id: 'following', label: 'Benim Gönderilerim', badge: followingPosts.length },
          ]}
        />

        {feedLoading && posts.length === 0 ? <><SkeletonPost /><SkeletonPost /></> : null}

        {visiblePosts.map(post => (
          <PostCard
            key={post.id}
            post={post}
            currentUserId={user.id}
            onToggleLike={handleToggleLike}
            onOpenComments={openComments}
            onRepost={handleRepost}
            onQuote={setQuotePost}
            onToggleBookmark={handleToggleBookmark}
            onShare={handleSharePost}
            onEdit={openEditPost}
            onDelete={handleDeletePost}
            onFollow={handleFollow}
            onHashtag={openHashtag}
            onMention={openMention}
            onReport={(post) => setReportTarget({ targetType: 'POST', targetId: post.id, label: `@${post.author.username} gönderisi` })}
            onBlock={handleBlockUser}
            onMute={handleMuteUser}
          />
        ))}

        {!feedLoading && visiblePosts.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck size={24} />}
            title="Henüz gönderi yok"
            description="İlk Orbit gönderini yazarak akışı başlat. Bu sürümde içerik artık sosyal etkileşimlerle genişliyor."
            actionLabel="Yukarıdan paylaş"
          />
        ) : null}

        {nextCursor ? (
          <div className="load-more-row">
            <Button variant="secondary" onClick={() => loadFeed(nextCursor)} disabled={feedLoading}>{feedLoading ? 'Yükleniyor' : 'Daha fazla yükle'}</Button>
          </div>
        ) : null}
          </>
        ) : null}

        {page === 'saved' ? (
          <section className="utility-panel saved-panel">
            <div className="utility-panel__header"><strong>Kaydedilen gönderiler</strong><Badge tone="brand">{savedPosts.length}</Badge></div>
            {feedLoading && savedPosts.length === 0 ? <><SkeletonPost /><SkeletonPost /></> : null}
            {savedPosts.map(post => (
              <PostCard key={post.id} post={post} currentUserId={user.id} onToggleLike={handleToggleLike} onOpenComments={openComments} onRepost={handleRepost} onQuote={setQuotePost} onToggleBookmark={handleToggleBookmark} onShare={handleSharePost} onEdit={openEditPost} onDelete={handleDeletePost} onFollow={handleFollow} onHashtag={openHashtag} onMention={openMention} onReport={(post) => setReportTarget({ targetType: 'POST', targetId: post.id, label: `@${post.author.username} gönderisi` })} onBlock={handleBlockUser} onMute={handleMuteUser} />
            ))}
            {!feedLoading && savedPosts.length === 0 ? <EmptyState icon={<Bookmark size={24} />} title="Henüz kaydedilen yok" description="Beğendiğin gönderileri kaydedip daha sonra buradan hızlıca bulabilirsin." /> : null}
            {savedNextCursor ? <div className="load-more-row"><Button variant="secondary" onClick={() => loadBookmarks(savedNextCursor)} disabled={feedLoading}>{feedLoading ? 'Yükleniyor' : 'Daha fazla yükle'}</Button></div> : null}
          </section>
        ) : null}

        {page === 'explore' ? (
          <section className="utility-panel explore-panel">
            <form className="search-box" onSubmit={event => { event.preventDefault(); void runSearch(); }}>
              <Input label="Orbit içinde ara" placeholder="Kullanıcı, gönderi, #etiket veya @mention" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} leftIcon={<Search size={17} />} />
              <Button type="submit" disabled={exploreLoading}>{exploreLoading ? 'Aranıyor' : 'Ara'}</Button>
            </form>
            <div className="explore-section">
              <div className="utility-panel__header"><strong>{activeHashtag ? `#${activeHashtag.name}` : 'Trend etiketler'}</strong><Badge tone="accent">{activeHashtag?.posts ?? trendingTags.length}</Badge></div>
              <div className="hashtag-cloud">
                {(searchResults.hashtags.length ? searchResults.hashtags : trendingTags).map(tag => (
                  <button type="button" className="hashtag-pill" key={tag.name} onClick={() => openHashtag(tag.name)}><Hash size={14} /> #{tag.name}<span>{tag.posts}</span></button>
                ))}
              </div>
            </div>
            {searchResults.users.length ? <div className="explore-section"><strong>Kullanıcılar</strong>{searchResults.users.map(item => (
              <Card className="suggestion-item" key={item.id}>
                <Avatar name={item.name} {...(item.avatarUrl ? { src: item.avatarUrl } : {})} size="sm" />
                <div><strong>{item.name}</strong><span>@{item.username}</span><p>{item.bio ?? 'Orbit kullanıcısı'}</p></div>
                <Button size="sm" variant={item.viewer.following ? 'secondary' : 'primary'} onClick={() => handleFollow(item.id)}>{item.viewer.following ? 'Bırak' : 'Takip'}</Button>
              </Card>
            ))}</div> : null}
            <div className="explore-section">
              <strong>{activeHashtag ? 'Etiket gönderileri' : 'Gönderi sonuçları'}</strong>
              {exploreLoading ? <SkeletonPost /> : null}
              {searchResults.posts.map(post => <PostCard key={post.id} post={post} currentUserId={user.id} onToggleLike={handleToggleLike} onOpenComments={openComments} onRepost={handleRepost} onQuote={setQuotePost} onToggleBookmark={handleToggleBookmark} onShare={handleSharePost} onEdit={openEditPost} onDelete={handleDeletePost} onFollow={handleFollow} onHashtag={openHashtag} onMention={openMention} onReport={(post) => setReportTarget({ targetType: 'POST', targetId: post.id, label: `@${post.author.username} gönderisi` })} onBlock={handleBlockUser} onMute={handleMuteUser} />)}
              {!exploreLoading && !searchResults.posts.length ? <EmptyState icon={<Compass size={24} />} title="Keşfetmeye hazır" description="Bir kelime, #etiket veya @kullanıcı ara. Trendler otomatik olarak burada görünür." /> : null}
            </div>
          </section>
        ) : null}



        {page === 'admin' && user.role === 'ADMIN' ? (
          <section className="utility-panel admin-panel">
            <div className="admin-grid">
              <Card eyebrow="Kullanıcı" title="Toplam hesap"><strong className="metric-value">{adminSummary?.users ?? '—'}</strong><p>{adminSummary?.suspendedUsers ?? 0} askıda hesap</p></Card>
              <Card eyebrow="İçerik" title="Gönderiler"><strong className="metric-value">{adminSummary?.posts ?? '—'}</strong><p>Moderasyon kapsamındaki toplam gönderi</p></Card>
              <Card eyebrow="Rapor" title="Açık kuyruk"><strong className="metric-value">{adminSummary?.reportsOpen ?? '—'}</strong><p>{adminSummary?.reportsReviewing ?? 0} inceleniyor</p></Card>
              <Card eyebrow="İletişim" title="Sistem hacmi"><strong className="metric-value">{adminSummary ? adminSummary.notifications + adminSummary.messages : '—'}</strong><p>Bildirim + mesaj toplamı</p></Card>
            </div>

            <Card eyebrow="Moderasyon" title="Rapor kuyruğu" actions={<Button size="sm" variant="secondary" onClick={() => loadAdminData()}>Yenile</Button>}>
              <div className="admin-toolbar">
                <label className="select-field"><span>Durum</span><select value={adminStatus} onChange={event => { const status = event.target.value as typeof adminStatus; setAdminStatus(status); void loadAdminData(status); }}><option value="OPEN">Açık</option><option value="REVIEWING">İnceleniyor</option><option value="RESOLVED">Çözüldü</option><option value="REJECTED">Reddedildi</option><option value="ALL">Tümü</option></select></label>
              </div>
              {adminReports.length === 0 ? <EmptyState icon={<ClipboardList size={24} />} title="Rapor yok" description="Seçili filtrede moderasyon raporu bulunmuyor." /> : adminReports.map(report => (
                <div className="admin-row" key={report.id}>
                  <div>
                    <strong>{report.targetType} · {report.reason}</strong>
                    <p>{report.note || 'Ek not yok.'}</p>
                    <small>Raporlayan @{report.reporter.username} · {new Date(report.createdAt).toLocaleString('tr-TR')} · hedef: {report.targetId}</small>
                  </div>
                  <div className="admin-row__actions"><Badge tone={report.status === 'OPEN' ? 'warning' : report.status === 'REVIEWING' ? 'accent' : 'success'}>{report.status}</Badge><Button size="sm" variant="secondary" onClick={() => changeReportStatus(report, 'REVIEWING')}>İncele</Button><Button size="sm" onClick={() => changeReportStatus(report, 'RESOLVED')}>Çöz</Button><Button size="sm" variant="ghost" onClick={() => changeReportStatus(report, 'REJECTED')}>Reddet</Button></div>
                </div>
              ))}
            </Card>

            <Card eyebrow="Kullanıcılar" title="Hesap yönetimi">
              <form className="admin-toolbar" onSubmit={event => { event.preventDefault(); void loadAdminData(adminStatus, adminSearch); }}><Input label="Kullanıcı ara" placeholder="ad, kullanıcı adı veya e-posta" value={adminSearch} onChange={event => setAdminSearch(event.target.value)} leftIcon={<UsersRound size={17} />} /><Button type="submit">Ara</Button></form>
              {adminUsers.map(adminUser => (
                <div className="admin-row" key={adminUser.id}>
                  <div className="admin-user"><Avatar name={adminUser.name} {...(adminUser.avatarUrl ? { src: adminUser.avatarUrl } : {})} size="sm" /><div><strong>{adminUser.name}</strong><p>@{adminUser.username} · {adminUser.email}</p><small>{adminUser.counts?.posts ?? 0} gönderi · {adminUser.counts?.comments ?? 0} yorum · {adminUser.counts?.reports ?? 0} rapor</small></div></div>
                  <div className="admin-row__actions"><Badge tone={adminUser.role === 'ADMIN' ? 'brand' : 'neutral'}>{adminUser.role}</Badge><Badge tone={adminUser.status === 'SUSPENDED' ? 'danger' : 'success'}>{adminUser.status}</Badge><Button size="sm" variant={adminUser.status === 'SUSPENDED' ? 'secondary' : 'danger'} onClick={() => toggleSuspension(adminUser)}>{adminUser.status === 'SUSPENDED' ? 'Aktifleştir' : 'Askıya al'}</Button></div>
                </div>
              ))}
            </Card>
          </section>
        ) : null}

        {page === 'notifications' ? (
          <section className="utility-panel">
            <div className="utility-panel__header"><strong>Bildirim Merkezi</strong><Button size="sm" variant="secondary" onClick={markNotificationsRead}>Tümünü okundu yap</Button></div>
            {notifications.length === 0 ? <EmptyState icon={<Bell size={24} />} title="Henüz bildirim yok" description="Beğeni, yorum, takip, repost ve mesaj bildirimleri burada görünecek." /> : notifications.map(item => (
              <Card className={item.readAt ? 'notification-row' : 'notification-row notification-row--unread'} key={item.id}>
                <Avatar name={item.actor?.name ?? 'Orbit'} {...(item.actor?.avatarUrl ? { src: item.actor.avatarUrl } : {})} size="sm" />
                <div><strong>{item.actor?.name ?? 'Orbit'}</strong><p>{item.type} bildirimi · {new Date(item.createdAt).toLocaleString('tr-TR')}</p></div>
              </Card>
            ))}
          </section>
        ) : null}

        {page === 'messages' ? (
          <section className="messages-layout">
            <div className="conversation-list">
              <strong>Sohbetler</strong>
              {conversations.length === 0 ? <p className="muted-copy">Önerilen kullanıcıdan mesaj başlatabilirsin.</p> : conversations.map(item => (
                <button type="button" className={activeConversation?.id === item.id ? 'conversation-item conversation-item--active' : 'conversation-item'} key={item.id} onClick={() => openConversation(item)}>
                  <Avatar name={item.other?.name ?? 'Kullanıcı'} {...(item.other?.avatarUrl ? { src: item.other.avatarUrl } : {})} size="sm" />
                  <span><strong>{item.other?.name ?? 'Kullanıcı'}</strong><small>{item.lastMessage?.content ?? 'Yeni sohbet'}</small></span>
                </button>
              ))}
            </div>
            <div className="message-thread">
              {activeConversation ? (
                <>
                  <div className="thread-title">{activeConversation.other?.name ?? 'Sohbet'}</div>
                  <div className="message-list">{messages.map(message => <div key={message.id} className={message.sender.id === user.id ? 'message-bubble message-bubble--mine' : 'message-bubble'}>{message.content}</div>)}</div>
                  <form className="message-form" onSubmit={sendMessage}><Input label="Mesaj" placeholder="Bir mesaj yaz" value={messageDraft} onChange={event => setMessageDraft(event.target.value)} /><Button type="submit" disabled={!messageDraft.trim()}>Gönder</Button></form>
                </>
              ) : <EmptyState icon={<MessageCircle size={24} />} title="Sohbet seç" description="Bir sohbet aç veya sağ panelden önerilen kullanıcıya mesaj gönder." />}
            </div>
          </section>
        ) : null}
      </main>
      <aside className="right-panel">
        <Card eyebrow="Oturum" title="Aktif kullanıcı">
          <div className="profile-card-inline">
            <Avatar name={user.name} {...(user.avatarUrl ? { src: user.avatarUrl } : {})} size="lg" status="online" />
            <div>
              <strong>{user.name}</strong>
              <span>@{user.username}</span>
              <small>{user.email}</small>
            </div>
          </div>
        </Card>
        <Card eyebrow="Sosyal" title="v0.8.3 kapsamı">
          <div className="badge-row">
            <Badge tone="brand">Search</Badge>
            <Badge tone="success">Hashtag</Badge>
            <Badge tone="accent">Mention</Badge>
          </div>
          <p>Bu sürümde dashboard, rapor kuyruğu, kullanıcı arama ve askıya alma aksiyonları admin rolüyle çalışır.</p>
        </Card>
        <Card eyebrow="Öneriler" title="Takip edilecekler">
          <div className="suggestion-list">
            {suggestedUsers.length === 0 ? <p>Yeni kullanıcı önerileri, kayıtlar arttıkça burada görünür.</p> : suggestedUsers.map(item => (
              <div className="suggestion-item" key={item.id}>
                <Avatar name={item.name} {...(item.avatarUrl ? { src: item.avatarUrl } : {})} size="sm" />
                <div><strong>{item.name}</strong><span>@{item.username}</span></div>
                <div className="suggestion-actions"><Button size="sm" variant={item.viewer.following ? 'secondary' : 'primary'} onClick={() => handleFollow(item.id)}>{item.viewer.following ? 'Bırak' : 'Takip'}</Button><Button size="sm" variant="ghost" onClick={() => startConversation(item.id)}>DM</Button><Button size="sm" variant="ghost" onClick={() => setReportTarget({ targetType: 'USER', targetId: item.id, label: `@${item.username}` })}>Raporla</Button></div>
              </div>
            ))}
          </div>
        </Card>
        <Card eyebrow="Arama" title="Hızlı filtre">
          <Input label="Ara" placeholder="Kullanıcı, etiket veya gönderi" leftIcon={<Search size={17} />} value={searchQuery} onChange={event => setSearchQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { setPage('explore'); void runSearch(); } }} hint="Enter ile gerçek arama API’sini çalıştır." />
        </Card>
      </aside>

      <Modal
        open={Boolean(commentPost)}
        onClose={() => setCommentPost(null)}
        title="Gönderi yorumları"
        {...(commentPost ? { description: `@${commentPost.author.username} gönderisine yanıtlar` } : {})}
      >
        <div className="modal-stack">
          {commentPost ? <PostCard post={commentPost} currentUserId={user.id} onToggleLike={handleToggleLike} onOpenComments={() => undefined} onRepost={handleRepost} onQuote={setQuotePost} onToggleBookmark={handleToggleBookmark} onShare={handleSharePost} onEdit={openEditPost} onDelete={handleDeletePost} onFollow={handleFollow} onReport={(post) => setReportTarget({ targetType: 'POST', targetId: post.id, label: `@${post.author.username} gönderisi` })} onBlock={handleBlockUser} onMute={handleMuteUser} /> : null}
          {commentLoading ? <SkeletonPost /> : <CommentList comments={comments} onDelete={deleteComment} />}
          <form className="comment-form" onSubmit={submitComment}>
            <Input label="Yorum" placeholder="Yanıtını yaz" value={commentDraft} onChange={event => setCommentDraft(event.target.value)} />
            <Button type="submit" disabled={commentLoading || !commentDraft.trim()}>Yorum yap</Button>
          </form>
        </div>
      </Modal>

      <Modal
        open={Boolean(quotePost)}
        onClose={() => setQuotePost(null)}
        title="Alıntı paylaş"
        {...(quotePost ? { description: `@${quotePost.author.username} gönderisini kendi yorumunla paylaş.` } : {})}
      >
        <form className="modal-stack" onSubmit={submitQuote}>
          {quotePost ? <div className="embedded-post embedded-post--modal"><strong>{quotePost.author.name}</strong><p>{quotePost.content}</p></div> : null}
          <Input label="Alıntı metni" placeholder="Bu gönderiye ne eklemek istersin?" value={quoteDraft} onChange={event => setQuoteDraft(event.target.value)} />
          <Button type="submit" disabled={!quoteDraft.trim()}>Alıntıla</Button>
        </form>
      </Modal>

      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title="Rapor oluştur"
        {...(reportTarget ? { description: `${reportTarget.label} için moderasyon raporu` } : {})}
      >
        <form className="modal-stack" onSubmit={submitReport}>
          <label className="select-field">
            <span>Rapor nedeni</span>
            <select value={reportReason} onChange={event => setReportReason(event.target.value as ReportReason)}>
              <option value="SPAM">Spam</option>
              <option value="HARASSMENT">Taciz / zorbalık</option>
              <option value="HATE">Nefret söylemi</option>
              <option value="NUDITY">Uygunsuz görsel içerik</option>
              <option value="VIOLENCE">Şiddet</option>
              <option value="MISINFORMATION">Yanlış bilgi</option>
              <option value="OTHER">Diğer</option>
            </select>
          </label>
          <Input label="Ek not" placeholder="Kısa açıklama yazabilirsin" value={reportNote} onChange={event => setReportNote(event.target.value)} />
          <Button type="submit">Raporu gönder</Button>
        </form>
      </Modal>

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Güvenlik ayarları"
        description="Aktif oturumlar, şifre değişimi, 2FA hazırlığı ve audit log özeti."
        action={<Button onClick={() => setSettingsOpen(false)}>Kapat</Button>}
      >
        <div className="settings-preview security-panel">
          <form className="security-form" onSubmit={changePassword}>
            <strong>Şifre değiştir</strong>
            <Input label="Mevcut şifre" type="password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} />
            <Input label="Yeni şifre" type="password" value={newPassword} onChange={event => setNewPassword(event.target.value)} hint="En az 8 karakter." />
            <Button type="submit" disabled={!currentPassword || !newPassword}>Şifreyi güncelle</Button>
          </form>

          <div className="security-section">
            <div className="utility-panel__header"><strong>Aktif oturumlar</strong><Button size="sm" variant="secondary" onClick={logoutAllSessions}>Tümünü kapat</Button></div>
            {securitySessions.length === 0 ? <p className="muted-copy">Aktif oturum bilgisi henüz yüklenmedi.</p> : securitySessions.map(session => (
              <div className="session-row" key={session.id}>
                <div>
                  <strong>{session.current ? 'Bu cihaz' : 'Oturum'}</strong>
                  <span>{session.userAgent ?? 'Bilinmeyen cihaz'}</span>
                  <small>{session.ipAddress ?? 'IP yok'} · {new Date(session.lastSeenAt).toLocaleString('tr-TR')}</small>
                </div>
                {!session.current ? <Button size="sm" variant="ghost" onClick={() => revokeSession(session.id)}>Kapat</Button> : null}
              </div>
            ))}
          </div>

          <div className="security-section">
            <div className="utility-panel__header"><strong>2FA hazırlığı</strong><Button size="sm" variant="secondary" onClick={prepareTwoFactor}>Secret oluştur</Button></div>
            <p className="muted-copy">TOTP doğrulama akışı sonraki güvenlik sprintinde tamamlanacak. Bu sürüm backend secret hazırlığını kurar.</p>
            {twoFactorSecret ? <code className="secret-box">{twoFactorSecret}</code> : null}
          </div>

          <div className="security-section">
            <strong>Son güvenlik kayıtları</strong>
            {auditLogs.length === 0 ? <p className="muted-copy">Audit log kaydı yok.</p> : auditLogs.slice(0, 8).map(log => (
              <div className="audit-row" key={log.id}>
                <span>{log.action}</span>
                <small>{new Date(log.createdAt).toLocaleString('tr-TR')} · {log.ipAddress ?? 'IP yok'}</small>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
