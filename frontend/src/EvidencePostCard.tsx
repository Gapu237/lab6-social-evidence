import { useState } from 'react';

export type Post = {
  _id: string;
  username: string;
  createdAt: string;
  mediaUrl?: string;
  caption: string;
  verified: boolean;
};

export type PostCardProps = { post: Post; onLike?: (id: string) => void };

export function EvidencePostCard({ post, onLike }: PostCardProps) {
  const [verified, setVerified] = useState(post.verified);
  const [liked, setLiked] = useState(false);
  const share = async () => { try { await navigator.clipboard.writeText(`${location.origin}/#${post._id}`); } catch { /* Clipboard may be unavailable in local contexts. */ } };
  const createdAt = new Date(post.createdAt);
  const dateLabel = Number.isNaN(createdAt.valueOf()) ? 'Time unavailable' : createdAt.toLocaleString();
  return <article className="post-card" aria-labelledby={`post-${post._id}`}>
    <header className="post-head">
      <div className="avatar" aria-hidden="true">{post.username.slice(0, 1)}</div>
      <div><strong>{post.username}</strong><p><time dateTime={post.createdAt}>{dateLabel}</time></p></div>
      {verified && <span className="kind-tag">Moderator review state shown</span>}
    </header>
    <h3 id={`post-${post._id}`} className="sr-only">Post by {post.username}</h3>
    {post.mediaUrl && <img className="post-image" src={post.mediaUrl} alt={post.caption} loading="lazy" />}
    <p className="post-body">{post.caption}</p>
    <p className="review-note">Verification control is a local interface demonstration and is not independent factual verification.</p>
    <div className="post-actions">
      <button type="button" aria-label={`${liked ? 'Unlike' : 'Like'} post by ${post.username}`} aria-pressed={liked} onClick={() => { setLiked((value) => !value); onLike?.(post._id); }}>♡ <span>{liked ? 'Liked' : 'Like'}</span></button>
      <button type="button" aria-label={verified ? 'Evidence Verified' : 'Verify Evidence'} aria-pressed={verified} onClick={() => setVerified((value) => !value)}>{verified ? 'Evidence Verified' : 'Verify Evidence'}</button>
      <button type="button" aria-label={`Share post by ${post.username}`} onClick={() => void share()}>Share</button>
    </div>
  </article>;
}
