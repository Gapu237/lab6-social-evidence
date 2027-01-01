import { useEffect, useState } from 'react';
import { consecutiveLosingStreak, secondFromBottomDelta, type MatchResult, type Standing } from './manDan';

const matchResults: readonly MatchResult[] = ['loss', 'loss', 'loss'];
const standings: readonly Standing[] = [
  { club: 'Northbridge', points: 54 }, { club: 'Redford', points: 48 }, { club: 'Port Vale City', points: 43 },
  { club: 'Eastmoor', points: 39 }, { club: 'Kingswell', points: 37 }, { club: 'Riverside', points: 35 },
  { club: 'Westhaven', points: 33 }, { club: 'Hillford', points: 31 }, { club: 'Lakeside', points: 30 },
  { club: 'Southborough', points: 29 }, { club: 'Oldcastle', points: 28 }, { club: 'Milltown', points: 27 },
  { club: 'Cedar Athletic', points: 26 }, { club: 'Union Park', points: 25 }, { club: 'Harbour FC', points: 24 },
  { club: 'Ashford', points: 23 }, { club: 'Stonebridge', points: 22 }, { club: 'Kingsport', points: 19 },
  { club: 'Man Dan FC', points: 18 }, { club: 'Newmarket', points: 15 },
];

export function ManDanDashboard() {
  const [refreshCount, setRefreshCount] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setRefreshCount((count) => count + 1), 12_000);
    return () => window.clearInterval(timer);
  }, []);
  const streak = consecutiveLosingStreak(matchResults);
  const delta = secondFromBottomDelta(standings, 'Man Dan FC');
  return <main className="page man-dan-page">
    <header className="topbar"><div className="title-block"><p className="overline">MAN DAN FC</p><h1>Matchday dashboard</h1></div><span className="demo-banner" role="status">SIMULATED FOOTBALL DATA · NOT A LIVE LEAGUE FEED</span></header>
    <section aria-labelledby="form-title" className="man-dan-grid">
      <article className="post-card"><h2 id="form-title">Current form</h2><p className="streak-count" data-testid="losing-streak">{streak}</p><p>consecutive losses</p><p>Last three simulated results: L · L · L</p></article>
      <article className="post-card"><h2>Relegation picture</h2><p>Man Dan FC: {delta?.position ?? '—'}th · {delta?.points ?? '—'} points</p><p>Second from bottom. {Math.abs(delta?.gapToSafe ?? 0)} points from safety.</p><p aria-live="polite">Simulated standings refreshes: {refreshCount}</p></article>
      <section className="post-card" aria-labelledby="reaction-title"><h2 id="reaction-title">Post-match Stories</h2><p>Fan reactions after the simulated 0–2 away defeat</p><ul><li>“We go again next week.” — Sam, simulated fan</li><li>“The young players showed effort.” — Lee, simulated fan</li><li>“Three defeats in a row is a tough run.” — Alex, simulated fan</li></ul></section>
    </section>
    <section className="post-card" aria-labelledby="table-title"><h2 id="table-title">Simulated standings</h2><ol>{[...standings].sort((a, b) => b.points - a.points || a.club.localeCompare(b.club)).map((entry) => <li key={entry.club} aria-current={entry.club === 'Man Dan FC' ? 'true' : undefined}>{entry.club}: {entry.points} points</li>)}</ol></section>
  </main>;
}
