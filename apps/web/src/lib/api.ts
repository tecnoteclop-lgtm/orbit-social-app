const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export type AuthUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  bio?: string | null;
  avatarUrl?: string | null;
  createdAt?: string;
  role?: 'USER' | 'ADMIN';
  status?: 'ACTIVE' | 'SUSPENDED';
};

export type PublicUser = Pick<AuthUser, 'id' | 'name' | 'username' | 'avatarUrl' | 'bio'> & {
  counts?: { posts: number; followers: number; following: number };
  viewer: { following: boolean };
};

export type AuthResponse = {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
};

export type SecuritySession = {
  id: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  lastSeenAt: string;
  createdAt: string;
  current?: boolean;
};

export type AuditLogItem = {
  id: string;
  action: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: string;
};

export type MediaItem = { id: string; url: string; type: 'image' | 'video' | string; alt?: string | null };

export type EmbeddedPost = {
  id: string;
  content: string;
  kind: 'ORIGINAL' | 'REPOST' | 'QUOTE';
  createdAt: string;
  author: Pick<AuthUser, 'id' | 'name' | 'username' | 'avatarUrl'>;
};

export type FeedPost = EmbeddedPost & {
  updatedAt: string;
  parent: EmbeddedPost | null;
  quoteOf: EmbeddedPost | null;
  media: MediaItem[];
  counts: { likes: number; comments: number; reposts: number; bookmarks: number; views: number };
  viewer: { liked: boolean; bookmarked: boolean; canEdit: boolean };
  hashtags?: string[];
};

export type PostComment = {
  id: string;
  content: string;
  createdAt: string;
  author: Pick<AuthUser, 'id' | 'name' | 'username' | 'avatarUrl'>;
  viewer: { canDelete: boolean };
};

export type FeedResponse = {
  posts: FeedPost[];
  nextCursor: string | null;
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  const hasBody = response.status !== 204;
  const payload = hasBody ? await response.json().catch(() => null) : null;
  if (!response.ok) {
    throw new ApiError(response.status, payload?.message ?? 'Beklenmeyen API hatası.');
  }
  return payload as T;
}

function authHeaders(accessToken: string) {
  return { Authorization: `Bearer ${accessToken}` };
}

export const authApi = {
  register(input: { name: string; username: string; email: string; password: string }) {
    return request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(input) });
  },
  login(input: { emailOrUsername: string; password: string }) {
    return request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(input) });
  },
  me(accessToken: string) {
    return request<{ user: AuthUser }>('/auth/me', { headers: authHeaders(accessToken) });
  },
  refresh(refreshToken: string) {
    return request<AuthResponse>('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) });
  },
  logout(refreshToken: string) {
    return request<void>('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) });
  },
  logoutAll(accessToken: string) {
    return request<void>('/auth/logout-all', { method: 'POST', headers: authHeaders(accessToken) });
  },
  sessions(accessToken: string) {
    return request<{ sessions: SecuritySession[] }>('/auth/sessions', { headers: authHeaders(accessToken) });
  },
  revokeSession(accessToken: string, sessionId: string) {
    return request<void>(`/auth/sessions/${sessionId}`, { method: 'DELETE', headers: authHeaders(accessToken) });
  },
  changePassword(accessToken: string, input: { currentPassword: string; newPassword: string }) {
    return request<{ ok: true }>('/auth/change-password', { method: 'POST', headers: authHeaders(accessToken), body: JSON.stringify(input) });
  },
  forgotPassword(email: string) {
    return request<{ ok: true; devResetToken?: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
  },
  resetPassword(input: { token: string; password: string }) {
    return request<{ ok: true }>('/auth/reset-password', { method: 'POST', body: JSON.stringify(input) });
  },
  auditLogs(accessToken: string) {
    return request<{ logs: AuditLogItem[] }>('/auth/audit-logs', { headers: authHeaders(accessToken) });
  },
  prepare2fa(accessToken: string) {
    return request<{ secret: string; otpauthUrl: string }>('/auth/2fa/prepare', { method: 'POST', headers: authHeaders(accessToken) });
  },
};

export const feedApi = {
  list(accessToken: string, cursor?: string | null) {
    const params = new URLSearchParams({ limit: '20' });
    if (cursor) params.set('cursor', cursor);
    return request<FeedResponse>(`/feed?${params.toString()}`, { headers: authHeaders(accessToken) });
  },
  create(accessToken: string, content: string, mediaIds: string[] = []) {
    return request<{ post: FeedPost }>('/feed/posts', {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: JSON.stringify({ content, mediaIds }),
    });
  },
  getPost(accessToken: string, postId: string) {
    return request<{ post: FeedPost }>(`/feed/posts/${postId}`, { headers: authHeaders(accessToken) });
  },
  like(accessToken: string, postId: string) {
    return request<{ postId: string; liked: true; likes: number }>(`/feed/posts/${postId}/like`, {
      method: 'POST',
      headers: authHeaders(accessToken),
    });
  },
  unlike(accessToken: string, postId: string) {
    return request<{ postId: string; liked: false; likes: number }>(`/feed/posts/${postId}/like`, {
      method: 'DELETE',
      headers: authHeaders(accessToken),
    });
  },
  comments(accessToken: string, postId: string) {
    return request<{ comments: PostComment[] }>(`/feed/posts/${postId}/comments`, { headers: authHeaders(accessToken) });
  },
  createComment(accessToken: string, postId: string, content: string) {
    return request<{ comment: PostComment; comments: number }>(`/feed/posts/${postId}/comments`, {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: JSON.stringify({ content }),
    });
  },
  deleteComment(accessToken: string, commentId: string) {
    return request<{ commentId: string; postId: string; comments: number }>(`/feed/comments/${commentId}`, {
      method: 'DELETE',
      headers: authHeaders(accessToken),
    });
  },
  repost(accessToken: string, postId: string) {
    return request<{ post: FeedPost; sourcePostId: string; reposts: number }>(`/feed/posts/${postId}/repost`, {
      method: 'POST',
      headers: authHeaders(accessToken),
    });
  },
  update(accessToken: string, postId: string, content: string) {
    return request<{ post: FeedPost }>(`/feed/posts/${postId}`, {
      method: 'PATCH',
      headers: authHeaders(accessToken),
      body: JSON.stringify({ content }),
    });
  },
  delete(accessToken: string, postId: string) {
    return request<{ postId: string; deleted: true }>(`/feed/posts/${postId}`, { method: 'DELETE', headers: authHeaders(accessToken) });
  },
  bookmark(accessToken: string, postId: string) {
    return request<{ postId: string; bookmarked: true; bookmarks: number }>(`/feed/posts/${postId}/bookmark`, { method: 'POST', headers: authHeaders(accessToken) });
  },
  unbookmark(accessToken: string, postId: string) {
    return request<{ postId: string; bookmarked: false; bookmarks: number }>(`/feed/posts/${postId}/bookmark`, { method: 'DELETE', headers: authHeaders(accessToken) });
  },
  bookmarks(accessToken: string, cursor?: string | null) {
    const params = new URLSearchParams({ limit: '20' });
    if (cursor) params.set('cursor', cursor);
    return request<FeedResponse>(`/feed/bookmarks?${params.toString()}`, { headers: authHeaders(accessToken) });
  },
  quote(accessToken: string, postId: string, content: string) {
    return request<{ post: FeedPost; sourcePostId: string; reposts: number }>(`/feed/posts/${postId}/quote`, {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: JSON.stringify({ content }),
    });
  },
};

export const usersApi = {
  suggested(accessToken: string) {
    return request<{ users: PublicUser[] }>('/users/suggested', { headers: authHeaders(accessToken) });
  },
  follow(accessToken: string, userId: string) {
    return request<{ userId: string; following: true; followers: number }>(`/users/${userId}/follow`, {
      method: 'POST',
      headers: authHeaders(accessToken),
    });
  },
  unfollow(accessToken: string, userId: string) {
    return request<{ userId: string; following: false; followers: number }>(`/users/${userId}/follow`, {
      method: 'DELETE',
      headers: authHeaders(accessToken),
    });
  },
};


export type NotificationItem = {
  id: string;
  type: 'LIKE' | 'COMMENT' | 'FOLLOW' | 'REPOST' | 'MENTION' | 'MESSAGE';
  postId?: string | null;
  readAt: string | null;
  createdAt: string;
  actor: Pick<AuthUser, 'id' | 'name' | 'username' | 'avatarUrl'> | null;
};

export type Conversation = {
  id: string;
  updatedAt: string;
  other: Pick<AuthUser, 'id' | 'name' | 'username' | 'avatarUrl'> | null;
  lastMessage: DirectMessage | null;
};

export type DirectMessage = {
  id: string;
  content: string;
  createdAt: string;
  sender: Pick<AuthUser, 'id' | 'name' | 'username' | 'avatarUrl'>;
};

export const uploadApi = {
  media(accessToken: string, files: File[]) {
    const form = new FormData();
    files.forEach(file => form.append('media', file));
    return fetch(`${API_URL}/upload/media`, {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: form,
    }).then(async response => {
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ApiError(response.status, payload?.message ?? 'Medya yüklenemedi.');
      return payload as { media: MediaItem[] };
    });
  },
};

export const notificationsApi = {
  list(accessToken: string) {
    return request<{ notifications: NotificationItem[]; unread: number }>('/notifications', { headers: authHeaders(accessToken) });
  },
  markAllRead(accessToken: string) {
    return request<{ ok: true; unread: number }>('/notifications/read-all', { method: 'POST', headers: authHeaders(accessToken) });
  },
};

export const messagesApi = {
  conversations(accessToken: string) {
    return request<{ conversations: Conversation[] }>('/messages/conversations', { headers: authHeaders(accessToken) });
  },
  start(accessToken: string, userId: string) {
    return request<{ conversation: Conversation }>('/messages/conversations', { method: 'POST', headers: authHeaders(accessToken), body: JSON.stringify({ userId }) });
  },
  list(accessToken: string, conversationId: string) {
    return request<{ messages: DirectMessage[] }>(`/messages/conversations/${conversationId}/messages`, { headers: authHeaders(accessToken) });
  },
  send(accessToken: string, conversationId: string, content: string) {
    return request<{ message: DirectMessage }>(`/messages/conversations/${conversationId}/messages`, { method: 'POST', headers: authHeaders(accessToken), body: JSON.stringify({ content }) });
  },
};


export type SearchHashtag = { name: string; posts: number };
export type SearchResponse = { users: PublicUser[]; posts: FeedPost[]; hashtags: SearchHashtag[] };

export const searchApi = {
  query(accessToken: string, q: string) {
    const params = new URLSearchParams({ q });
    return request<SearchResponse>(`/search?${params.toString()}`, { headers: authHeaders(accessToken) });
  },
  trending(accessToken: string) {
    return request<{ hashtags: SearchHashtag[] }>('/search/hashtags/trending', { headers: authHeaders(accessToken) });
  },
  hashtag(accessToken: string, tag: string) {
    return request<{ hashtag: SearchHashtag; posts: FeedPost[] }>(`/search/hashtags/${encodeURIComponent(tag.replace(/^#/, ''))}`, { headers: authHeaders(accessToken) });
  },
};

export type ReportReason = 'SPAM' | 'HARASSMENT' | 'HATE' | 'NUDITY' | 'VIOLENCE' | 'MISINFORMATION' | 'OTHER';
export type ReportTargetType = 'USER' | 'POST' | 'COMMENT' | 'MESSAGE';

export const moderationApi = {
  block(accessToken: string, userId: string) {
    return request<{ userId: string; blocked: true }>(`/moderation/blocks/${userId}`, { method: 'POST', headers: authHeaders(accessToken) });
  },
  unblock(accessToken: string, userId: string) {
    return request<{ userId: string; blocked: false }>(`/moderation/blocks/${userId}`, { method: 'DELETE', headers: authHeaders(accessToken) });
  },
  mute(accessToken: string, userId: string) {
    return request<{ userId: string; muted: true }>(`/moderation/mutes/${userId}`, { method: 'POST', headers: authHeaders(accessToken) });
  },
  unmute(accessToken: string, userId: string) {
    return request<{ userId: string; muted: false }>(`/moderation/mutes/${userId}`, { method: 'DELETE', headers: authHeaders(accessToken) });
  },
  report(accessToken: string, input: { targetType: ReportTargetType; targetId: string; reason: ReportReason; note?: string }) {
    return request<{ report: { id: string; status: string; targetType: ReportTargetType; reason: ReportReason; createdAt: string } }>('/moderation/reports', { method: 'POST', headers: authHeaders(accessToken), body: JSON.stringify(input) });
  },
  me(accessToken: string) {
    return request<{ blocks: Pick<AuthUser, 'id' | 'name' | 'username' | 'avatarUrl'>[]; mutes: Pick<AuthUser, 'id' | 'name' | 'username' | 'avatarUrl'>[] }>('/moderation/me', { headers: authHeaders(accessToken) });
  },
};

export type AdminSummary = {
  users: number;
  suspendedUsers: number;
  posts: number;
  reportsOpen: number;
  reportsReviewing: number;
  reportsResolved: number;
  notifications: number;
  messages: number;
};

export type AdminReport = {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  note?: string | null;
  status: 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'REJECTED';
  resolution?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  reporter: Pick<AuthUser, 'id' | 'name' | 'username' | 'avatarUrl'>;
};

export type AdminUser = Pick<AuthUser, 'id' | 'name' | 'username' | 'email' | 'avatarUrl'> & {
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  counts?: { posts: number; comments: number; reports: number };
};

export const adminApi = {
  summary(accessToken: string) {
    return request<{ summary: AdminSummary }>('/admin/summary', { headers: authHeaders(accessToken) });
  },
  reports(accessToken: string, status = 'OPEN') {
    const params = new URLSearchParams({ status });
    return request<{ reports: AdminReport[] }>(`/admin/reports?${params.toString()}`, { headers: authHeaders(accessToken) });
  },
  updateReport(accessToken: string, reportId: string, input: { status: AdminReport['status']; resolution?: string }) {
    return request<{ report: AdminReport }>(`/admin/reports/${reportId}`, { method: 'PATCH', headers: authHeaders(accessToken), body: JSON.stringify(input) });
  },
  users(accessToken: string, q = '') {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    return request<{ users: AdminUser[] }>(`/admin/users${params.toString() ? `?${params.toString()}` : ''}`, { headers: authHeaders(accessToken) });
  },
  suspendUser(accessToken: string, userId: string, suspended: boolean, reason?: string) {
    return request<{ user: AdminUser }>(`/admin/users/${userId}/suspension`, { method: 'PATCH', headers: authHeaders(accessToken), body: JSON.stringify({ suspended, reason }) });
  },
  deletePost(accessToken: string, postId: string) {
    return request<void>(`/admin/posts/${postId}`, { method: 'DELETE', headers: authHeaders(accessToken) });
  },
};
