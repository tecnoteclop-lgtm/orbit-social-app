export type UserSummary = {
  id: string;
  name: string;
  username: string;
  avatarUrl?: string | null;
};

export type PostSummary = {
  id: string;
  content: string;
  author: UserSummary;
  createdAt: string;
  counts: {
    likes: number;
    comments: number;
    reposts: number;
  };
};
