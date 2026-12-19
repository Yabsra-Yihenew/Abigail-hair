export function Icon({ name, ...props }) {
  if (name === 'arrow') return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d="M5 12h14M13 6l6 6-6 6"/></svg>;
  if (name === 'shop') return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d="M4 10v10h16V10"/><path d="M3 10l2-6h14l2 6"/><path d="M3 10c0 2 3 2 3 0 0 2 3 2 3 0 0 2 3 2 3 0 0 2 3 2 3 0 0 2 3 2 3 0"/><path d="M9 20v-6h6v6"/></svg>;
  if (name === 'bag') return <svg viewBox="0 0 24 24" aria-hidden="true" {...props}><path d="M5 8h14l1 13H4L5 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></svg>;
  if (name === 'book') return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true" {...props}><path d="M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Zm0 0v15"/></svg>;
  if (name === 'chat') return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true" {...props}><path d="M21 11a9 9 0 0 1-9 9H4l-3 2 2-6a9 9 0 1 1 18-5Z"/><path d="M7 11h10M7 7h7M7 15h6"/></svg>;
  if (name === 'telegram') return <svg viewBox="0 0 24 24" aria-hidden="true" {...props}><path d="M21.8 3.2 18.7 20c-.2 1.1-.9 1.4-1.8.9l-5-3.7-2.4 2.3c-.3.3-.6.6-1.2.6l.4-5.1 9.3-8.4c.4-.4-.1-.6-.6-.2L6 13.6 1.1 12c-1.1-.3-1.1-1.1.2-1.6L20.4 3c.9-.3 1.7.2 1.4.2Z"/></svg>;
  if (name === 'tiktok') return <svg viewBox="0 0 24 24" aria-hidden="true" {...props}><path d="M16.2 3h3.1c.3 2.1 1.4 3.4 3.4 3.8v3.1a8 8 0 0 1-3.4-1v6.2c0 3.7-2.8 6-6.2 6A5.9 5.9 0 0 1 7 15.2c0-3.7 3.4-6.2 7.2-5.3v3.4c-1.8-.6-3.5.5-3.5 1.9 0 1 .8 1.8 1.8 1.8 1.3 0 2-.9 2-2.4V3h1.7Z"/></svg>;
  return null;
}
