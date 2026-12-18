import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import Pusher from 'pusher-js';
import { z } from 'zod';
import { authenticate, credentialsSchema, isFirebaseConfigured, observeAuth, type AuthUser } from './auth';
import { prependUnique } from './socialFeed';
import './style.css';

type Post = { _id: string; author: string; time: string; body: string; kind: 'story' | 'evidence'; likes: number; verified: boolean; synthetic: boolean; image?: string };
const demoPosts: Post[] = [
  { _id: 'demo-story-01', author: 'Community archive', time: 'Demo entry', body: 'This clearly labeled sample illustrates how a community update could appear. It contains no real-world allegation or evidence.', kind: 'story', likes: 12, verified: false, synthetic: true },
  { _id: 'demo-evidence-01', author: 'Sample contributor', time: 'Demo entry', body: 'Synthetic placeholder only. No document, image, or claim is presented as genuine evidence.', kind: 'evidence', likes: 4, verified: false, synthetic: true },
  { _id: 'demo-story-02', author: 'Community archive', time: 'Demo entry', body: 'A real deployment should show sourced material with provenance and review status. Moderator verification is performed separately.', kind: 'story', likes: 7, verified: false, synthetic: true },
];
type SessionUser = AuthUser | { email: string; uid: 'local-demo' };

function usePusherDelta(initial: Post[]) {
  const [posts, setPosts] = useState<Post[]>(initial);
  const applyDelta = useCallback((incoming: Post) => setPosts((current) => prependUnique(current, incoming)), []);
  useEffect(() => {
    const key = import.meta.env.VITE_PUSHER_KEY; const cluster = import.meta.env.VITE_PUSHER_CLUSTER;
    if (!key || !cluster) return;
    const client = new Pusher(key, { cluster }); const channel = client.subscribe(import.meta.env.VITE_PUSHER_CHANNEL || 'social-evidence');
    const receive = (value: unknown) => {
      const result = serverPostSchema.safeParse(value);
      if (result.success) applyDelta({ _id: result.data._id, author: 'Community member', time: new Date(result.data.createdAt).toLocaleString(), body: result.data.caption, kind: 'evidence', likes: 0, verified: false, synthetic: false, image: result.data.mediaUrl });
    };
    channel.bind('post-created', receive);
    return () => { channel.unbind('post-created', receive); client.unsubscribe(import.meta.env.VITE_PUSHER_CHANNEL || 'social-evidence'); client.disconnect(); };
  }, [applyDelta]);
  return { posts, applyDelta };
}

const serverPostSchema = z.object({ _id: z.string().min(1), mediaUrl: z.string().url(), caption: z.string(), contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']), mediaSize: z.number().int().positive().max(5 * 1024 * 1024), createdAt: z.string().datetime() });

function AuthDialog({ mode, onClose, onAuth }: { mode: 'login' | 'register'; onClose: () => void; onAuth: (user: SessionUser) => void }) {
  const titleId = useId(); const emailId = useId(); const passwordId = useId(); const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  useEffect(() => { const current = dialog.current; if (!current) return; current.showModal(); return () => { if (current.open) current.close(); }; }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const parsed = credentialsSchema.safeParse(values);
    if (!parsed.success) { setError('Enter a valid email and a password with at least 8 characters.'); return; }
    try { const result = await authenticate(mode, values); onAuth(result); onClose(); }
    catch (cause) {
      if (!isFirebaseConfigured) { onAuth({ email: parsed.data.email, uid: 'local-demo' }); onClose(); return; }
      const message = cause instanceof Error ? cause.message : 'Authentication failed.';
      setError(message.includes('Firebase is not configured') ? 'Enter a valid email and a password with at least 8 characters.' : 'Authentication failed. Check your details or Firebase configuration.');
    }
  };
  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
    <form className="auth-form" onSubmit={submit}>
      <button className="dialog-close" type="button" aria-label="Close dialog" onClick={onClose}>×</button>
      <p className="overline">COMMUNITY ACCOUNT</p><h2 id={titleId}>{mode === 'login' ? 'Welcome back' : 'Create account'}</h2>
      <label htmlFor={emailId}>Email address</label><input id={emailId} name="email" type="email" autoComplete="email" required />
      <label htmlFor={passwordId}>Password</label><input id={passwordId} name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required />
      {error && <p role="alert" className="error">{error}</p>}<button className="primary" type="submit">{mode === 'login' ? 'Log in' : 'Register'}</button>
      <p className="subtle">{isFirebaseConfigured ? 'Sign-in is handled by the configured Firebase project.' : 'Local demo sign-in only. Configure Firebase to enable real authentication.'}</p>
    </form>
  </dialog>;
}

function StoriesStrip() { return <section className="stories" aria-label="Community stories"><h2>Stories</h2><div className="story-list">{['Community', 'Updates', 'Resources', 'About'].map((label, i) => <button className="story" key={label} type="button" aria-label={`${label}, synthetic demo story`}><span className={`story-icon color-${i}`}>{label[0]}</span><span>{label}</span><small>DEMO</small></button>)}</div></section>; }

function EvidenceUploadForm({ onDemoPost }: { onDemoPost: (caption: string, file?: File) => void }) {
  const labelId = useId(); const fileId = useId(); const [text, setText] = useState(''); const [file, setFile] = useState<File | null>(null); const [preview, setPreview] = useState(''); const [error, setError] = useState(''); const [info, setInfo] = useState(''); const previewRef = useRef('');
  useEffect(() => () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current); }, []);
  const clearPreview = () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current); previewRef.current = ''; setPreview(''); };
  const chooseFile = (candidate: File | undefined) => {
    setError(''); setInfo(''); setFile(null); clearPreview();
    if (!candidate) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(candidate.type)) { setError('Choose a JPEG, PNG, or WebP image.'); return; }
    if (candidate.size < 1 || candidate.size > 5 * 1024 * 1024) { setError('Images must be 5 MB or smaller.'); return; }
    const url = URL.createObjectURL(candidate); previewRef.current = url; setPreview(url); setFile(candidate);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(''); setInfo('');
    const form = event.currentTarget;
    const values = new FormData(form); const caption = String(values.get('body') ?? '').trim(); if (!caption) return;
    onDemoPost(caption, file ?? undefined);
    setText(''); setFile(null); clearPreview(); form.reset();
    setInfo('Synthetic demo post added in this session. It has not been uploaded or verified.');
  };
  return <form className="composer" onSubmit={(event) => void submit(event)}><div className="avatar">Y</div><div className="composer-content"><label className="sr-only" htmlFor={labelId}>Share a community update</label><textarea id={labelId} name="body" value={text} onChange={(event) => setText(event.target.value)} placeholder="Share a sourced, respectful update…" maxLength={1000} required /><div className="composer-actions"><label className="upload-label" htmlFor={fileId}>＋ Add image</label><input id={fileId} name="file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { chooseFile(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} /><button className="primary" type="submit" disabled={!text.trim()}>Post demo</button></div>
    {preview && <div className="upload-preview"><img src={preview} alt="Selected image preview" /><button type="button" className="quiet" onClick={() => { setFile(null); clearPreview(); setError(''); }}>Remove image</button></div>}
    {error && <p className="error" role="alert">{error}</p>}{info && <p className="notice" role="status">{info}</p>}
    <p className="subtle">Demo mode: entries stay in this browser session and are labeled synthetic.</p></div></form>;
}

function PostCard({ post, onLike }: { post: Post; onLike: (id: string) => void }) {
  const [liked, setLiked] = useState(false); const share = async () => { try { await navigator.clipboard.writeText(`${location.origin}/#${post._id}`); } catch { /* Clipboard may be unavailable in local contexts. */ } };
  return <article className="post-card" aria-labelledby={`post-${post._id}`}><div className="post-head"><div className="avatar">{post.author[0]}</div><div><strong>{post.author}</strong><p>{post.time} · <span className="synthetic-tag">{post.synthetic ? 'SYNTHETIC DEMO' : 'COMMUNITY POST'}</span></p></div><span className="kind-tag">{post.kind === 'evidence' ? 'Evidence submission' : 'Community story'}</span></div><h3 id={`post-${post._id}`} className="sr-only">Post by {post.author}</h3><p className="post-body">{post.body}</p>{post.image && <img className="post-image" src={post.image} alt={post.synthetic ? 'User-selected image in local synthetic demo' : 'Image attached to a community post'} />}<div className="review-note">Moderator review: <strong>Not reviewed</strong></div><div className="post-actions"><button type="button" aria-label={`${liked ? 'Unlike' : 'Like'} post by ${post.author}`} aria-pressed={liked} onClick={() => { setLiked((value) => !value); onLike(post._id); }}>♡ <span>{liked ? 'Liked' : 'Like'}</span></button><button type="button" aria-label={`Verify post by ${post.author} requires moderator access`} aria-pressed={post.verified} disabled title="Moderator verification is separate from community actions">✓ <span>Verify</span></button><button type="button" aria-label={`Share post by ${post.author}`} onClick={() => void share()}>↗ <span>Share</span></button></div></article>;
}

function PostStream({ posts, onLike }: { posts: Post[]; onLike: (id: string) => void }) {
  return <section className="post-stream" aria-label="Community feed"><div className="stream-heading"><h2>Community feed</h2><span>{posts.length} posts</span></div>{posts.map((post) => <PostCard key={post._id} post={post} onLike={onLike} />)}</section>;
}

function App() {
  const { posts, applyDelta } = usePusherDelta(demoPosts); const [dialog, setDialog] = useState<'login' | 'register' | null>(null); const [user, setUser] = useState<SessionUser | null>(null);
  const dialogTrigger = useRef<HTMLButtonElement>(null);
  const closeDialog = () => { setDialog(null); requestAnimationFrame(() => dialogTrigger.current?.focus()); };
  useEffect(() => observeAuth((nextUser) => setUser(nextUser)), []);
  useEffect(() => { document.title = 'Social Evidence Feed · #JusticeForHimassTanVuu'; }, []);
  const addDemoPost = (body: string, file?: File) => { const post: Post = { _id: `local-${crypto.randomUUID()}`, author: user?.email ?? 'Guest contributor', time: 'Just now', body, kind: file ? 'evidence' : 'story', likes: 0, verified: false, synthetic: true, ...(file ? { image: URL.createObjectURL(file) } : {}) }; applyDelta(post); };
  return <main className="page"><header className="topbar"><a href="#home" className="wordmark" aria-label="Justice for Himass Tan Vuu home">J<span>·</span>H</a><div className="title-block"><p className="overline">SOCIAL EVIDENCE FEED</p><h1 id="home">#JusticeForHimassTanVuu</h1></div><nav aria-label="Account actions" className="account-actions">{user ? <span className="signed-in">{user.email}</span> : <><button type="button" className="quiet" onClick={(event) => { dialogTrigger.current = event.currentTarget; setDialog('login'); }}>Log in</button><button type="button" className="primary" onClick={(event) => { dialogTrigger.current = event.currentTarget; setDialog('register'); }}>Join community</button></>}</nav></header>
    <div className="demo-banner" role="status">LOCAL DEMO MODE · All sample content is synthetic. No real-world allegation or evidence is shown.</div>
    <div className="layout"><aside className="sidebar"><div className="campaign"><span className="campaign-mark">#</span><h2>Justice begins with care.</h2><p>A community space for sourced updates and respectful discussion.</p><span className="support-count">LOCAL DEMO · NO VERIFIED CLAIMS</span></div><StoriesStrip /><div className="sidebar-note"><strong>Verification policy</strong><p>Only designated moderators can verify a submission. Likes and shares never change review status.</p></div></aside>
      <section className="stream" aria-label="Post stream"><EvidenceUploadForm onDemoPost={addDemoPost} /><PostStream posts={posts} onLike={() => undefined} /></section>
    </div><footer>Respect privacy · Check sources · Synthetic demo content only</footer>{dialog && <AuthDialog mode={dialog} onClose={closeDialog} onAuth={setUser} />}</main>;
}

createRoot(document.getElementById('root')!).render(<App />);
