import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import Pusher from 'pusher-js';
import { z } from 'zod';
import { authenticate, credentialsSchema, getFirebaseIdToken, isFirebaseConfigured, observeAuth, type AuthUser } from './auth';
import { prependUnique } from './socialFeed';
import { uploadBinary } from './upload';
import { initializeObservability } from './observability';
import { EvidencePostCard } from './EvidencePostCard';
import { ManDanDashboard } from './ManDanDashboard';
import './style.css';

initializeObservability();

type Post = { _id: string; author: string; time: string; createdAt: string; body: string; kind: 'story' | 'evidence'; likes: number; verified: boolean; synthetic: boolean; pending?: boolean; image?: string };
const demoPosts: Post[] = [
  { _id: 'demo-story-01', author: 'Community archive', time: 'Synthetic sample', createdAt: '2026-12-18T08:00:00.000Z', body: 'This clearly labeled sample illustrates how a community update could appear. It contains no real-world allegation or evidence.', kind: 'story', likes: 12, verified: false, synthetic: true },
  { _id: 'demo-evidence-01', author: 'Sample contributor', time: 'Synthetic sample', createdAt: '2026-12-18T07:00:00.000Z', body: 'Synthetic placeholder only. No document, image, or claim is presented as genuine evidence.', kind: 'evidence', likes: 4, verified: false, synthetic: true },
  { _id: 'demo-story-02', author: 'Community archive', time: 'Synthetic sample', createdAt: '2026-12-18T06:00:00.000Z', body: 'A real deployment should show sourced material with provenance and review status. Moderator verification is performed separately.', kind: 'story', likes: 7, verified: false, synthetic: true },
];
type SessionUser = AuthUser | { email: string; uid: 'local-demo' };

function usePusherDelta(initial: Post[]) {
  const [posts, setPosts] = useState<Post[]>(initial);
  const applyDelta = useCallback((incoming: Post) => setPosts((current) => prependUnique(current, incoming)), []);
  const removePost = useCallback((id: string) => setPosts((current) => current.filter((post) => post._id !== id)), []);
  useEffect(() => {
    const key = import.meta.env.VITE_PUSHER_KEY; const cluster = import.meta.env.VITE_PUSHER_CLUSTER;
    if (!key || !cluster) return;
    const client = new Pusher(key, { cluster }); const channel = client.subscribe(import.meta.env.VITE_PUSHER_CHANNEL || 'social-evidence');
    const receive = (value: unknown) => {
      const result = serverPostSchema.safeParse(value);
      if (result.success) applyDelta({ _id: result.data._id, author: 'Community member', time: new Date(result.data.createdAt).toLocaleString(), createdAt: result.data.createdAt, body: result.data.caption, kind: 'evidence', likes: 0, verified: false, synthetic: false, image: result.data.mediaUrl });
    };
    channel.bind('post-created', receive);
    return () => { channel.unbind('post-created', receive); client.unsubscribe(import.meta.env.VITE_PUSHER_CHANNEL || 'social-evidence'); client.disconnect(); };
  }, [applyDelta]);
  const replacePosts = useCallback((incoming: Post[]) => setPosts((current) => incoming.reduce<Post[]>((next, post) => prependUnique(next, post), current.filter((post) => post.synthetic))), []);
  return { posts, applyDelta, removePost, replacePosts };
}

const serverPostSchema = z.object({ _id: z.string().min(1), mediaUrl: z.string().url(), caption: z.string(), contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']), mediaSize: z.number().int().positive().max(5 * 1024 * 1024), createdAt: z.string().datetime() });
const serverPostsSchema = z.object({ items: z.array(serverPostSchema) });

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

function StoriesStrip() { return <section className="stories" aria-label="Community stories"><h2>Stories</h2><div className="story-list">{['Community', 'Updates', 'Resources', 'About'].map((label, i) => <button className="story" key={label} type="button"><span className={`story-icon color-${i}`} aria-hidden="true">{label[0]}</span><span>{label}</span><small>DEMO</small></button>)}</div></section>; }

function ImageUpload({ apiUrl, user, onDemoPost, onRemotePost, onOptimisticPost, onRollback }: { apiUrl: string; user: SessionUser | null; onDemoPost: (caption: string, file?: File) => void; onRemotePost: (post: Post, optimisticId: string) => void; onOptimisticPost: (caption: string, file: File) => string; onRollback: (id: string) => void }) {
  const labelId = useId(); const fileId = useId(); const [text, setText] = useState(''); const [file, setFile] = useState<File | null>(null); const [preview, setPreview] = useState(''); const [progress, setProgress] = useState(0); const [uploading, setUploading] = useState(false); const [error, setError] = useState(''); const [info, setInfo] = useState(''); const xhrRef = useRef<XMLHttpRequest | null>(null); const previewRef = useRef('');
  useEffect(() => () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current); }, []);
  const clearPreview = () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current); previewRef.current = ''; setPreview(''); };
  const chooseFile = (candidate: File | undefined) => {
    setError(''); setInfo(''); setFile(null); clearPreview();
    if (!candidate) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(candidate.type)) { setError('Choose a JPEG, PNG, or WebP image.'); return; }
    if (candidate.size < 1 || candidate.size > 5 * 1024 * 1024) { setError('Images must be 5 MB or smaller.'); return; }
    const url = URL.createObjectURL(candidate); previewRef.current = url; setPreview(url); setFile(candidate);
  };
  const uploadFile = (url: string, headers: Record<string, string>, binary: File) => new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest(); xhrRef.current = xhr;
    uploadBinary(url, headers, binary, setProgress, () => xhr).then(resolve, reject);
  });
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(''); setInfo('');
    const form = event.currentTarget;
    const values = new FormData(form); const caption = String(values.get('body') ?? '').trim(); if (!caption) return;
    if (!isFirebaseConfigured) { onDemoPost(caption, file ?? undefined); setText(''); setFile(null); clearPreview(); form.reset(); setInfo('Synthetic demo post added in this session. It has not been uploaded or verified.'); return; }
    if (!user || user.uid === 'local-demo' || !file) { setError(!user || user.uid === 'local-demo' ? 'Sign in with Firebase before uploading a post.' : 'Select an image before publishing.'); return; }
    setUploading(true); setProgress(0);
    const optimisticId = onOptimisticPost(caption, file);
    try {
      const token = await getFirebaseIdToken(); if (!token) throw new Error('Your session expired. Sign in again.');
      const signResponse = await fetch(`${apiUrl}/api/v2/media/sign`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ contentType: file.type, size: file.size }) });
      const signData = await signResponse.json() as { error?: string; uploadUrl?: string; objectKey?: string; requiredHeaders?: Record<string, string> };
      if (!signResponse.ok || !signData.uploadUrl || !signData.objectKey || !signData.requiredHeaders) throw new Error(signData.error ?? 'Could not prepare the image upload.');
      await uploadFile(signData.uploadUrl, signData.requiredHeaders, file);
      const postResponse = await fetch(`${apiUrl}/api/v2/posts`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ objectKey: signData.objectKey, caption }) });
      const postData = await postResponse.json() as { error?: string; post?: { _id: string; mediaUrl: string; caption: string; contentType: 'image/jpeg' | 'image/png' | 'image/webp'; mediaSize: number; createdAt: string } };
      if (!postResponse.ok || !postData.post) throw new Error(postData.error ?? 'Post could not be saved.');
      const published = postData.post; onRemotePost({ _id: published._id, author: 'You', time: new Date(published.createdAt).toLocaleString(), createdAt: published.createdAt, body: published.caption, kind: 'evidence', likes: 0, verified: false, synthetic: false, image: published.mediaUrl }, optimisticId);
      setText(''); setFile(null); clearPreview(); form.reset(); setInfo('Image uploaded and post saved. Moderator review is pending.');
    } catch (cause) { onRollback(optimisticId); setError(cause instanceof Error ? cause.message : 'Upload failed. Please try again.'); }
    finally { xhrRef.current = null; setUploading(false); }
  };
  return <form className="composer" onSubmit={(event) => void submit(event)}><div className="avatar">Y</div><div className="composer-content"><label className="sr-only" htmlFor={labelId}>Share a community update</label><textarea id={labelId} name="body" value={text} onChange={(event) => setText(event.target.value)} placeholder="Share a sourced, respectful update…" maxLength={1000} required /><div className="composer-actions"><label className="upload-label" htmlFor={fileId}>＋ Add image</label><input id={fileId} name="file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { chooseFile(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} /><button className="primary" type="submit" disabled={!text.trim() || uploading}>{isFirebaseConfigured ? 'Publish post' : 'Post demo'}</button></div>
    {preview && <div className="upload-preview"><img src={preview} alt="Selected image preview" /><button type="button" className="quiet" onClick={() => { xhrRef.current?.abort(); setFile(null); clearPreview(); setProgress(0); setError(''); }} disabled={uploading}>Remove image</button></div>}
    {uploading && <div className="upload-progress"><label htmlFor="upload-progress">Uploading image</label><progress id="upload-progress" aria-label="Image upload progress" max="100" value={progress} /><span>{progress}%</span><button type="button" className="quiet" onClick={() => xhrRef.current?.abort()}>Cancel upload</button></div>}
    {error && <p className="error" role="alert">{error}</p>}{info && <p className="notice" role="status">{info}</p>}
    <p className="subtle">{isFirebaseConfigured ? 'Images are limited to JPEG, PNG, or WebP up to 5 MB. Uploads require a signed-in account.' : 'Demo mode: entries stay in this browser session and are labeled synthetic.'}</p></div></form>;
}

function PostStream({ posts, onLike }: { posts: Post[]; onLike: (id: string) => void }) {
  return <section className="post-stream" aria-label="Community feed"><div className="stream-heading"><h2>Community feed</h2><span>{posts.length} posts</span></div>{posts.map((post) => <div key={post._id}><EvidencePostCard post={{ _id: post._id, username: post.author, createdAt: post.createdAt, ...(post.image ? { mediaUrl: post.image } : {}), caption: post.body, verified: post.verified }} onLike={onLike} /><p className="synthetic-tag">{post.pending ? 'UPLOAD PENDING' : post.synthetic ? 'SYNTHETIC DEMO' : 'COMMUNITY POST'} &#183; {post.kind === 'evidence' ? 'Evidence submission' : 'Community story'}</p></div>)}</section>;
}

function App() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:4000';
  const { posts, applyDelta, removePost, replacePosts } = usePusherDelta(demoPosts); const optimisticObjectUrls = useRef(new Map<string, string>()); const [dialog, setDialog] = useState<'login' | 'register' | null>(null); const [user, setUser] = useState<SessionUser | null>(null);
  const dialogTrigger = useRef<HTMLButtonElement>(null);
  const closeDialog = () => { setDialog(null); requestAnimationFrame(() => dialogTrigger.current?.focus()); };
  useEffect(() => observeAuth((nextUser) => setUser(nextUser)), []);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const health = await fetch(`${apiUrl}/api/health`, { signal: controller.signal });
        if (!health.ok || (await health.json() as { features?: { socialPosts?: boolean } }).features?.socialPosts !== true) return;
        const response = await fetch(`${apiUrl}/api/v2/posts`, { signal: controller.signal });
        if (!response.ok) return;
        const parsed = serverPostsSchema.safeParse(await response.json()); if (!parsed.success) return;
        replacePosts(parsed.data.items.map((post) => ({ _id: post._id, author: 'Community member', time: new Date(post.createdAt).toLocaleString(), createdAt: post.createdAt, body: post.caption, kind: 'evidence', likes: 0, verified: false, synthetic: false, image: post.mediaUrl })));
      } catch { /* The local synthetic feed remains usable when the API is offline. */ }
    })();
    return () => controller.abort();
  }, [apiUrl, replacePosts]);
  useEffect(() => { document.title = 'Social Evidence Feed · #JusticeForHimassTanVuu'; }, []);
  const addDemoPost = (body: string, file?: File) => { const post: Post = { _id: `local-${crypto.randomUUID()}`, author: user?.email ?? 'Guest contributor', time: 'Just now', createdAt: new Date().toISOString(), body, kind: file ? 'evidence' : 'story', likes: 0, verified: false, synthetic: true, ...(file ? { image: URL.createObjectURL(file) } : {}) }; applyDelta(post); };
  const rollbackPost = (id: string) => { const objectUrl = optimisticObjectUrls.current.get(id); if (objectUrl) URL.revokeObjectURL(objectUrl); optimisticObjectUrls.current.delete(id); removePost(id); };
  const addOptimisticPost = (body: string, file: File) => { const id = `pending-${crypto.randomUUID()}`; const mediaUrl = URL.createObjectURL(file); optimisticObjectUrls.current.set(id, mediaUrl); applyDelta({ _id: id, author: user?.email ?? 'You', time: 'Uploading', createdAt: new Date().toISOString(), body, kind: 'evidence', likes: 0, verified: false, synthetic: false, pending: true, image: mediaUrl }); return id; };
  const addRemotePost = (post: Post, optimisticId: string) => { rollbackPost(optimisticId); applyDelta(post); };
  return <main className="page"><header className="topbar"><a href="#home" className="wordmark" aria-label="J·H">J<span>·</span>H</a><div className="title-block"><p className="overline">SOCIAL EVIDENCE FEED</p><h1 id="home">#JusticeForHimassTanVuu</h1></div><nav aria-label="Account actions" className="account-actions">{user ? <span className="signed-in">{user.email}</span> : <><button type="button" className="quiet" onClick={(event) => { dialogTrigger.current = event.currentTarget; setDialog('login'); }}>Log in</button><button type="button" className="primary" onClick={(event) => { dialogTrigger.current = event.currentTarget; setDialog('register'); }}>Join community</button></>}</nav></header>
    <div className="demo-banner" role="status">{isFirebaseConfigured ? 'COMMUNITY MODE · Sample cards remain synthetic and unverified.' : 'LOCAL DEMO MODE · All sample content is synthetic. No real-world allegation or evidence is shown.'}</div>
    <div className="layout"><aside className="sidebar"><div className="campaign"><span className="campaign-mark">#</span><h2>Justice begins with care.</h2><p>A community space for sourced updates and respectful discussion.</p><span className="support-count">LOCAL DEMO · NO VERIFIED CLAIMS</span></div><StoriesStrip /><div className="sidebar-note"><strong>Verification policy</strong><p>Only designated moderators can verify a submission. Likes and shares never change review status.</p></div></aside>
      <section className="stream" aria-label="Post stream"><ImageUpload apiUrl={apiUrl} user={user} onDemoPost={addDemoPost} onRemotePost={addRemotePost} onOptimisticPost={addOptimisticPost} onRollback={rollbackPost} /><PostStream posts={posts} onLike={() => undefined} /></section>
    </div><footer>Respect privacy · Check sources · Synthetic demo content only</footer>{dialog && <AuthDialog mode={dialog} onClose={closeDialog} onAuth={setUser} />}</main>;
}

createRoot(document.getElementById('root')!).render(location.pathname === '/man-dan' ? <ManDanDashboard /> : <App />);
