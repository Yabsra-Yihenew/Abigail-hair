import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const guide = read('../client/src/pages/Guide.jsx');
const layout = read('../client/src/components/Layout.jsx');
const contact = read('../client/src/pages/Contact.jsx');
const guideCss = read('../client/src/styles/guide-redesign.css');

test('Guide details use TikTok actions without YouTube and keep green icons', () => {
  assert.doesNotMatch(guide, /youtube/i);
  assert.match(guide, /guide-detail-actions/);
  assert.match(guideCss, /\.guide-modal \.guide-detail-actions \.guide-tiktok svg\s*\{[^}]*fill: currentColor/s);
});

test('FAQ is removed from the navbar while the footer link remains', () => {
  const footerIndex = layout.indexOf('export function Footer');
  const header = layout.slice(0, footerIndex);
  assert.doesNotMatch(header, /FAQs|guide-faq-title/);
  assert.match(layout.slice(footerIndex), /FAQs/);
});

test('Contact form omits the Telegram username field and draft value', () => {
  assert.doesNotMatch(contact, /contact-tg|Your Telegram username|Telegram username:/);
});
